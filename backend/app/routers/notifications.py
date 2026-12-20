"""Telegram account linking and candidate notification preferences."""

import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import TELEGRAM_BOT_USERNAME, TELEGRAM_WEBHOOK_SECRET
from app.core.redis_client import get_redis_client
from app.core.security import get_current_user
from app.database import get_db
from app.models import JobApplication, JobStatus, Notification, User, UserRole
from app.schemas import (
    CandidateSettingsUpdate,
    NotificationListOut,
    NotificationOut,
    TelegramLinkCodeOut,
    UserOut,
)
from app.services.telegram_service import send_telegram_message

router = APIRouter(prefix="/api/v1/notifications", tags=["Notifications"])


@router.get("", response_model=NotificationListOut)
async def list_notifications(
    limit: int = Query(default=20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = await db.scalars(
        select(Notification).where(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc()).limit(limit)
    )
    unread_count = await db.scalar(
        select(func.count(Notification.id)).where(
            Notification.user_id == current_user.id, Notification.is_read.is_(False)
        )
    ) or 0
    return NotificationListOut(
        items=[NotificationOut.model_validate(item) for item in rows.all()], unread_count=unread_count
    )


@router.patch("/{notification_id}/read", response_model=NotificationOut)
async def mark_notification_read(
    notification_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    notification = await db.scalar(select(Notification).where(
        Notification.id == notification_id, Notification.user_id == current_user.id
    ))
    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found.")
    notification.is_read = True
    await db.commit()
    await db.refresh(notification)
    return notification


@router.patch("/read-all", status_code=204)
async def mark_all_notifications_read(
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)
):
    await db.execute(update(Notification).where(
        Notification.user_id == current_user.id, Notification.is_read.is_(False)
    ).values(is_read=True))
    await db.commit()


@router.post("/telegram/link-code", response_model=TelegramLinkCodeOut)
async def create_telegram_link_code(current_user: User = Depends(get_current_user)):
    redis = get_redis_client()
    for _ in range(3):
        code = f"{secrets.randbelow(1_000_000):06d}"
        stored = await redis.set(f"telegram:link:{code}", str(current_user.id), ex=300, nx=True)
        if stored:
            return TelegramLinkCodeOut(code=code, bot_username=TELEGRAM_BOT_USERNAME or None)
    raise HTTPException(status_code=503, detail="Unable to create a link code. Please try again.")


@router.patch("/settings", response_model=UserOut)
async def update_notification_settings(
    body: CandidateSettingsUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    changes = body.model_dump(exclude_unset=True)
    if ({"is_open_to_work", "phone_number"} & changes.keys()) and current_user.role != UserRole.CANDIDATE:
        raise HTTPException(status_code=403, detail="Only candidate accounts can change candidate profile settings.")
    for name, value in changes.items():
        setattr(current_user, name, value)
    await db.commit()
    await db.refresh(current_user)
    return current_user


async def process_telegram_update(payload: dict[str, Any], db: AsyncSession) -> None:
    message = payload.get("message") or payload.get("edited_message") or {}
    chat = message.get("chat") or {}
    chat_id = str(chat.get("id", ""))
    text = (message.get("text") or "").strip()
    if not chat_id or not text:
        return

    parts = text.split()
    command = parts[0].split("@", 1)[0].lower()
    if command == "/start" and len(parts) > 1:
        code = parts[1]
        redis = get_redis_client()
        user_id = await redis.get(f"telegram:link:{code}")
        if not user_id:
            await send_telegram_message(
                chat_id,
                "Mã liên kết không hợp lệ hoặc đã hết hạn. Hãy tạo mã mới trong phần Cài đặt.",
            )
            return
        await redis.delete(f"telegram:link:{code}")
        user = await db.get(User, uuid.UUID(user_id))
        if not user:
            await send_telegram_message(chat_id, "Không tìm thấy tài khoản Smart Job Tracker.")
            return
        user.telegram_chat_id = chat_id
        user.telegram_notifications_enabled = True
        await db.commit()
        await send_telegram_message(
            chat_id,
            "Đã liên kết thành công. Dùng /upcoming để xem lịch hoặc /stats để xem báo cáo.",
        )
        return

    user = await db.scalar(select(User).where(User.telegram_chat_id == chat_id))
    if not user:
        await send_telegram_message(
            chat_id,
            "Chưa liên kết tài khoản. Hãy tạo mã trong Cài đặt thông báo rồi gửi /start <mã>.",
        )
        return

    if command == "/upcoming":
        now = datetime.now(timezone.utc)
        jobs = await db.scalars(
            select(JobApplication)
            .where(
                JobApplication.user_id == user.id,
                JobApplication.interview_date >= now,
                JobApplication.interview_date <= now + timedelta(days=7),
            )
            .order_by(JobApplication.interview_date.asc())
        )
        upcoming = list(jobs)
        if not upcoming:
            response = "Bạn chưa có lịch phỏng vấn trong 7 ngày tới."
        else:
            lines = ["Lịch phỏng vấn 7 ngày tới:"]
            for job in upcoming:
                date = job.interview_date
                if date and date.tzinfo is None:
                    date = date.replace(tzinfo=timezone.utc)
                formatted_date = date.astimezone(timezone.utc).strftime("%d/%m %H:%M UTC")
                lines.append(f"• {formatted_date} — {job.position_title} tại {job.company_name}")
            response = "\n".join(lines)
    elif command == "/stats":
        total = await db.scalar(
            select(func.count(JobApplication.id)).where(JobApplication.user_id == user.id)
        ) or 0
        counts = await db.execute(
            select(JobApplication.status, func.count(JobApplication.id))
            .where(JobApplication.user_id == user.id)
            .group_by(JobApplication.status)
        )
        status_counts = {status.value: count for status, count in counts.all()}
        response = (
            f"Báo cáo ứng tuyển: {total} đơn\n"
            f"Đang phỏng vấn: {status_counts.get(JobStatus.INTERVIEWING, 0)}\n"
            f"Đã nhận offer: {status_counts.get(JobStatus.OFFERED, 0)}"
        )
    else:
        response = "Lệnh hỗ trợ: /upcoming — lịch 7 ngày; /stats — thống kê ứng tuyển."
    await send_telegram_message(chat_id, response)


@router.post("/telegram/webhook", include_in_schema=False)
async def telegram_webhook(
    request: Request,
    db: AsyncSession = Depends(get_db),
    secret_header: str | None = Header(default=None, alias="X-Telegram-Bot-Api-Secret-Token"),
):
    if TELEGRAM_WEBHOOK_SECRET and secret_header != TELEGRAM_WEBHOOK_SECRET:
        raise HTTPException(status_code=403, detail="Invalid Telegram webhook secret.")
    payload: dict[str, Any] = await request.json()
    await process_telegram_update(payload, db)
    return {"ok": True}
