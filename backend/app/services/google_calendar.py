"""Google Calendar OAuth and interview event synchronization."""

import asyncio
import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import Flow
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI
from app.database import AsyncSessionLocal
from app.models import JobApplication, User

logger = logging.getLogger(__name__)
CALENDAR_SCOPES = ["https://www.googleapis.com/auth/calendar.events"]
TOKEN_URI = "https://oauth2.googleapis.com/token"


def _client_config() -> dict[str, Any]:
    return {"web": {
        "client_id": GOOGLE_CLIENT_ID,
        "client_secret": GOOGLE_CLIENT_SECRET,
        "auth_uri": "https://accounts.google.com/o/oauth2/auth",
        "token_uri": TOKEN_URI,
        "redirect_uris": [GOOGLE_REDIRECT_URI],
    }}


def create_oauth_flow(state: str | None = None) -> Flow:
    # Confidential server-side web client uses client_secret + signed state JWT;
    # disable auto-generated in-memory PKCE code_verifier so stateless /auth-url -> /callback succeeds.
    flow = Flow.from_client_config(
        _client_config(),
        scopes=CALENDAR_SCOPES,
        state=state,
        autogenerate_code_verifier=False,
    )
    flow.redirect_uri = GOOGLE_REDIRECT_URI
    return flow


def credentials_for_refresh_token(refresh_token: str) -> Credentials:
    return Credentials(
        token=None,
        refresh_token=refresh_token,
        token_uri=TOKEN_URI,
        client_id=GOOGLE_CLIENT_ID,
        client_secret=GOOGLE_CLIENT_SECRET,
        scopes=CALENDAR_SCOPES,
    )


def _sync_event(refresh_token: str, job: JobApplication) -> str | None:
    credentials = credentials_for_refresh_token(refresh_token)
    if not credentials.valid:
        credentials.refresh(Request())
    calendar = build("calendar", "v3", credentials=credentials, cache_discovery=False)

    if job.interview_date is None:
        if job.google_event_id:
            try:
                calendar.events().delete(calendarId="primary", eventId=job.google_event_id).execute()
            except Exception as exc:
                # A missing event is already in the desired state.
                if getattr(exc, "resp", None) is None or exc.resp.status != 404:
                    raise
        return None

    start = job.interview_date
    if start.tzinfo is None:
        start = start.replace(tzinfo=timezone.utc)
    end = start + timedelta(hours=1)
    body = {
        "summary": f"Interview: {job.position_title} at {job.company_name}",
        "description": f"Interview tracked in Smart Job Tracker.\n{job.job_url or ''}".strip(),
        "start": {"dateTime": start.isoformat()},
        "end": {"dateTime": end.isoformat()},
    }
    if job.google_event_id:
        try:
            result = calendar.events().update(
                calendarId="primary", eventId=job.google_event_id, body=body
            ).execute()
        except HttpError as exc:
            if exc.resp.status != 404:
                raise
            result = calendar.events().insert(calendarId="primary", body=body).execute()
    else:
        result = calendar.events().insert(calendarId="primary", body=body).execute()
    return result.get("id")


def _delete_event(refresh_token: str, event_id: str) -> None:
    credentials = credentials_for_refresh_token(refresh_token)
    if not credentials.valid:
        credentials.refresh(Request())
    calendar = build("calendar", "v3", credentials=credentials, cache_discovery=False)
    try:
        calendar.events().delete(calendarId="primary", eventId=event_id).execute()
    except Exception as exc:
        if getattr(exc, "resp", None) is None or exc.resp.status != 404:
            raise


async def sync_job_interview(db: AsyncSession, user: User, job: JobApplication) -> None:
    if not user.google_refresh_token:
        return
    try:
        event_id = await asyncio.to_thread(_sync_event, user.google_refresh_token, job)
        job.google_event_id = event_id
        await db.commit()
        await db.refresh(job)
    except Exception:
        logger.exception("Google Calendar sync failed for job %s", job.id)


async def delete_job_event(user: User, job: JobApplication) -> None:
    if not (user.google_refresh_token and job.google_event_id):
        return
    try:
        await asyncio.to_thread(_delete_event, user.google_refresh_token, job.google_event_id)
    except Exception:
        logger.exception("Could not remove Google Calendar event for job %s", job.id)


async def sync_existing_interviews(user_id: uuid.UUID) -> None:
    async with AsyncSessionLocal() as db:
        user = await db.get(User, user_id)
        if not user or not user.google_refresh_token:
            return
        jobs = list((await db.scalars(select(JobApplication).where(
            JobApplication.user_id == user_id,
            JobApplication.interview_date.is_not(None),
        ))).all())
        for job in jobs:
            await sync_job_interview(db, user, job)


async def revoke_refresh_token(refresh_token: str) -> None:
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.post(
                "https://oauth2.googleapis.com/revoke",
                data={"token": refresh_token},
            )
        if response.status_code >= 400:
            logger.warning("Google token revocation returned HTTP %s", response.status_code)
    except Exception:
        logger.exception("Google Calendar token revocation failed")


def _pull_calendar_updates(
    refresh_token: str, linked_jobs: list[tuple[int, str]]
) -> dict[int, tuple[str, datetime | None]]:
    """Fetch current Google Calendar state for linked jobs: 'updated' | 'deleted'."""
    credentials = credentials_for_refresh_token(refresh_token)
    if not credentials.valid:
        credentials.refresh(Request())
    calendar = build("calendar", "v3", credentials=credentials, cache_discovery=False)
    changes: dict[int, tuple[str, datetime | None]] = {}
    for job_id, event_id in linked_jobs:
        try:
            event = calendar.events().get(calendarId="primary", eventId=event_id).execute()
            if event.get("status") == "cancelled":
                changes[job_id] = ("deleted", None)
                continue
            start_raw = (event.get("start") or {}).get("dateTime")
            if start_raw:
                parsed = datetime.fromisoformat(start_raw.replace("Z", "+00:00"))
                changes[job_id] = ("updated", parsed)
        except HttpError as exc:
            if exc.resp.status in (404, 410):
                changes[job_id] = ("deleted", None)
            else:
                logger.warning("Failed to pull Google event %s: %s", event_id, exc)
    return changes


async def sync_two_way(db: AsyncSession, user: User) -> dict[str, int]:
    """Pull changes from Google Calendar and push any unsynced local interviews."""
    if not user.google_refresh_token:
        return {"pulled": 0, "pushed": 0, "removed": 0}
    jobs = list((await db.scalars(
        select(JobApplication).where(JobApplication.user_id == user.id)
    )).all())
    linked = [(job.id, job.google_event_id) for job in jobs if job.google_event_id]
    pulled = 0
    removed = 0
    if linked:
        try:
            updates = await asyncio.to_thread(_pull_calendar_updates, user.google_refresh_token, linked)
            jobs_by_id = {job.id: job for job in jobs}
            for job_id, (action, new_start) in updates.items():
                job = jobs_by_id.get(job_id)
                if not job:
                    continue
                if action == "deleted":
                    job.google_event_id = None
                    job.interview_date = None
                    removed += 1
                elif action == "updated" and new_start is not None:
                    current_dt = job.interview_date
                    if current_dt and current_dt.tzinfo is None:
                        current_dt = current_dt.replace(tzinfo=timezone.utc)
                    if current_dt != new_start:
                        job.interview_date = new_start
                        pulled += 1
            if pulled or removed:
                await db.commit()
        except Exception:
            logger.exception("Google Calendar pull sync failed for user %s", user.id)

    pushed = 0
    for job in jobs:
        if job.interview_date is not None and not job.google_event_id:
            await sync_job_interview(db, user, job)
            if job.google_event_id:
                pushed += 1
    return {"pulled": pulled, "pushed": pushed, "removed": removed}
