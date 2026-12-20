"""Small Telegram Bot API client and interview reminder worker."""

import asyncio
import logging
from datetime import datetime, timedelta, timezone

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import TELEGRAM_BOT_TOKEN, TELEGRAM_REMINDER_POLL_SECONDS
from app.core.redis_client import get_redis_client
from app.database import AsyncSessionLocal
from app.models import JobApplication, User

logger = logging.getLogger(__name__)


async def send_telegram_message(chat_id: str, text: str) -> None:
    if not TELEGRAM_BOT_TOKEN:
        raise RuntimeError("Telegram bot token is not configured")
    url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage"
    async with httpx.AsyncClient(timeout=10) as client:
        response = await client.post(url, json={"chat_id": chat_id, "text": text})
        response.raise_for_status()
        if not response.json().get("ok"):
            raise RuntimeError("Telegram rejected the message")


async def _scan_reminders(db: AsyncSession, now: datetime) -> None:
    poll_seconds = max(TELEGRAM_REMINDER_POLL_SECONDS, 60)
    window = timedelta(seconds=poll_seconds)
    upper = now + timedelta(hours=24)
    rows = (await db.execute(
        select(JobApplication, User)
        .join(User, User.id == JobApplication.user_id)
        .where(
            JobApplication.interview_date >= now,
            JobApplication.interview_date <= upper,
            User.telegram_chat_id.is_not(None),
            User.telegram_notifications_enabled.is_(True),
        )
    )).all()
    redis = get_redis_client()
    for job, user in rows:
        if not job.interview_date:
            continue
        interview_at = job.interview_date
        if interview_at.tzinfo is None:
            interview_at = interview_at.replace(tzinfo=timezone.utc)
        seconds_left = (interview_at - now).total_seconds()
        stage = None
        if 24 * 3600 - window.total_seconds() < seconds_left <= 24 * 3600:
            stage = "24h"
        elif 3600 - window.total_seconds() < seconds_left <= 3600:
            stage = "1h"
        if not stage:
            continue
        claimed = await redis.set(f"telegram:reminder:{job.id}:{stage}", "1", ex=48 * 3600, nx=True)
        if not claimed:
            continue
        utc_time = interview_at.astimezone(timezone.utc).strftime("%d/%m/%Y %H:%M UTC")
        message = (
            f"Nhắc lịch phỏng vấn ({stage} nữa): {job.position_title} tại {job.company_name}. "
            f"Thời gian: {utc_time}."
        )
        try:
            await send_telegram_message(user.telegram_chat_id, message)
        except Exception:
            # Let a later poll retry if Telegram is temporarily unavailable.
            await redis.delete(f"telegram:reminder:{job.id}:{stage}")
            logger.exception("Failed to send interview reminder for job %s", job.id)


async def run_interview_reminder_scheduler(stop_event: asyncio.Event) -> None:
    """Poll interview dates and send 24h/1h reminders, with Redis deduplication."""
    poll_seconds = max(TELEGRAM_REMINDER_POLL_SECONDS, 60)
    while not stop_event.is_set():
        try:
            redis = get_redis_client()
            # Only one API worker scans each polling interval.
            interval_key = f"telegram:scheduler:lock:{int(datetime.now(timezone.utc).timestamp()) // poll_seconds}"
            if await redis.set(interval_key, "1", ex=poll_seconds, nx=True):
                async with AsyncSessionLocal() as db:
                    await _scan_reminders(db, datetime.now(timezone.utc))
        except Exception:
            logger.exception("Telegram reminder scheduler iteration failed")
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=poll_seconds)
        except asyncio.TimeoutError:
            pass


async def run_telegram_bot_poller(stop_event: asyncio.Event) -> None:
    """Long-poll Telegram getUpdates so local development works without an HTTPS webhook."""
    if not TELEGRAM_BOT_TOKEN:
        return
    from app.routers.notifications import process_telegram_update

    base_url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}"
    offset = 0
    async with httpx.AsyncClient(timeout=30) as client:
        try:
            await client.post(f"{base_url}/deleteWebhook", json={"drop_pending_updates": False})
        except Exception:
            logger.warning("Could not clear Telegram webhook before starting poller")

        while not stop_event.is_set():
            try:
                response = await client.get(
                    f"{base_url}/getUpdates",
                    params={
                        "offset": offset,
                        "timeout": 15,
                        "allowed_updates": '["message","edited_message"]',
                    },
                )
                response.raise_for_status()
                data = response.json()
                if not data.get("ok"):
                    raise RuntimeError(f"Telegram getUpdates returned ok=False: {data}")
                for update_item in data.get("result", []):
                    offset = max(offset, int(update_item["update_id"]) + 1)
                    async with AsyncSessionLocal() as db:
                        await process_telegram_update(update_item, db)
            except asyncio.CancelledError:
                break
            except Exception:
                logger.exception("Telegram bot poller iteration failed")
                try:
                    await asyncio.wait_for(stop_event.wait(), timeout=3)
                except asyncio.TimeoutError:
                    pass
