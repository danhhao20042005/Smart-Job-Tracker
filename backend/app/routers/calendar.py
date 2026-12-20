"""Candidate Google Calendar connection and event synchronization APIs."""

import asyncio
import logging
import uuid
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from fastapi.responses import RedirectResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import FRONTEND_URL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
from app.core.security import ALGORITHM, SECRET_KEY, get_current_user
from app.database import get_db
from app.models import User, UserRole
from app.schemas import GoogleCalendarStatusOut
from app.services.google_calendar import (
    create_oauth_flow,
    revoke_refresh_token,
    sync_existing_interviews,
    sync_two_way,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/calendar/google", tags=["Google Calendar"])


def _require_candidate(user: User) -> None:
    if user.role != UserRole.CANDIDATE:
        raise HTTPException(status_code=403, detail="Google Calendar is available to candidate accounts.")


@router.get("/status", response_model=GoogleCalendarStatusOut)
async def calendar_status(current_user: User = Depends(get_current_user)):
    _require_candidate(current_user)
    connected = bool(current_user.google_refresh_token)
    return GoogleCalendarStatusOut(connected=connected, sync_enabled=connected)


@router.get("/auth-url")
async def google_auth_url(current_user: User = Depends(get_current_user)):
    _require_candidate(current_user)
    if not GOOGLE_CLIENT_ID or not GOOGLE_CLIENT_SECRET:
        raise HTTPException(
            status_code=503,
            detail=(
                "Chưa cấu hình Google Calendar OAuth "
                "(thiếu GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET trong backend/.env)."
            ),
        )
    state = jwt.encode(
        {
            "sub": str(current_user.id),
            "purpose": "google-calendar",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=10),
        },
        SECRET_KEY,
        algorithm=ALGORITHM,
    )
    flow = create_oauth_flow(state=state)
    authorization_url, _ = flow.authorization_url(
        access_type="offline",
        include_granted_scopes="true",
        prompt="consent",
    )
    return {"url": authorization_url}


@router.get("/callback")
async def google_callback(
    background_tasks: BackgroundTasks,
    code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    error: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    if error or not code or not state:
        return RedirectResponse(f"{FRONTEND_URL}/dashboard/settings/integrations?google=error")
    try:
        claims = jwt.decode(state, SECRET_KEY, algorithms=[ALGORITHM])
        if claims.get("purpose") != "google-calendar":
            raise ValueError("invalid OAuth state")
        user_id = uuid.UUID(claims["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise HTTPException(status_code=400, detail="Invalid or expired OAuth state.")

    user = await db.get(User, user_id)
    if not user or user.role != UserRole.CANDIDATE or not user.is_active:
        raise HTTPException(status_code=403, detail="Candidate account not available.")
    try:
        flow = create_oauth_flow(state=state)
        await asyncio.to_thread(flow.fetch_token, code=code)
        refresh_token = flow.credentials.refresh_token or user.google_refresh_token
        if not refresh_token:
            raise HTTPException(
                status_code=400,
                detail="Google did not return a refresh token. Reconnect and grant calendar access.",
            )
        user.google_refresh_token = refresh_token
        await db.commit()
    except HTTPException:
        raise
    except Exception:
        logger.exception("Google Calendar OAuth callback failed for user %s", user_id)
        await db.rollback()
        return RedirectResponse(f"{FRONTEND_URL}/dashboard/settings/integrations?google=error")
    background_tasks.add_task(sync_existing_interviews, user.id)
    return RedirectResponse(f"{FRONTEND_URL}/dashboard/settings/integrations?google=connected")


@router.post("/sync")
async def trigger_two_way_sync(
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)
):
    _require_candidate(current_user)
    if not current_user.google_refresh_token:
        raise HTTPException(status_code=400, detail="Google Calendar is not connected.")
    stats = await sync_two_way(db, current_user)
    return {"status": "ok", **stats}


@router.delete("/connection", status_code=204)
async def disconnect_google_calendar(
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)
):
    _require_candidate(current_user)
    refresh_token = current_user.google_refresh_token
    current_user.google_refresh_token = None
    await db.commit()
    if refresh_token:
        await revoke_refresh_token(refresh_token)
