"""In-app conversations and Redis-backed realtime delivery."""

import asyncio
import math
import uuid

import jwt
from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.redis_client import get_redis_client
from app.core.security import ALGORITHM, SECRET_KEY, get_current_user
from app.database import get_db
from app.models import ContactUnlock, Conversation, JobApplication, Message, Notification, User, UserRole
from app.schemas import (
    ConversationListOut,
    ConversationOut,
    MessageCreate,
    MessageOut,
    MessagePageOut,
    NotificationOut,
)
from app.services.ws_manager import ws_manager

router = APIRouter(tags=["Chat"])


async def _conversation_for_user(db: AsyncSession, conversation_id: uuid.UUID, user: User) -> Conversation:
    conversation = await db.scalar(
        select(Conversation).where(
            Conversation.id == conversation_id,
            (Conversation.recruiter_id == user.id) | (Conversation.candidate_id == user.id),
        )
    )
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return conversation


@router.get("/api/v1/chat/conversations", response_model=ConversationListOut)
async def list_conversations(
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)
):
    if current_user.role not in (UserRole.RECRUITER, UserRole.CANDIDATE):
        raise HTTPException(status_code=403, detail="Chat is available to candidates and recruiters.")
    participant_filter = (
        Conversation.recruiter_id == current_user.id
        if current_user.role == UserRole.RECRUITER
        else Conversation.candidate_id == current_user.id
    )
    conversations = list((await db.scalars(
        select(Conversation).where(participant_filter).order_by(Conversation.created_at.desc())
    )).all())
    items = []
    for conversation in conversations:
        job = await db.get(JobApplication, conversation.job_id)
        other_id = (
            conversation.candidate_id
            if current_user.id == conversation.recruiter_id
            else conversation.recruiter_id
        )
        other_user = await db.get(User, other_id)
        if not job or not other_user:
            continue
        is_unlocked = False
        if current_user.role == UserRole.RECRUITER:
            is_unlocked = bool(await db.scalar(select(ContactUnlock.id).where(
                ContactUnlock.recruiter_id == current_user.id,
                ContactUnlock.candidate_id == other_user.id,
            )))
        latest = await db.scalar(
            select(Message).where(Message.conversation_id == conversation.id)
            .order_by(Message.created_at.desc()).limit(1)
        )
        unread = await db.scalar(
            select(func.count(Message.id)).where(
                Message.conversation_id == conversation.id,
                Message.sender_id != current_user.id,
                Message.is_read.is_(False),
            )
        ) or 0
        items.append(ConversationOut(
            id=conversation.id,
            recruiter_id=conversation.recruiter_id,
            candidate_id=conversation.candidate_id,
            job_id=conversation.job_id,
            participant_name=(
                other_user.full_name
                if current_user.role != UserRole.RECRUITER or is_unlocked
                else f"Candidate • {str(other_user.id)[:8]}"
            ),
            company_name=job.company_name,
            position_title=job.position_title,
            last_message=latest.content if latest else None,
            last_message_at=latest.created_at if latest else conversation.created_at,
            unread_count=unread,
        ))
    return ConversationListOut(items=items, total=len(items))


@router.get("/api/v1/chat/conversations/{conversation_id}/messages", response_model=MessagePageOut)
async def list_messages(
    conversation_id: uuid.UUID,
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conversation = await _conversation_for_user(db, conversation_id, current_user)
    count = await db.scalar(
        select(func.count(Message.id)).where(Message.conversation_id == conversation.id)
    ) or 0
    result = await db.scalars(
        select(Message).where(Message.conversation_id == conversation.id)
        .order_by(Message.created_at.desc()).offset((page - 1) * limit).limit(limit)
    )
    messages = list(result.all())
    await db.execute(
        update(Message).where(
            Message.conversation_id == conversation.id,
            Message.sender_id != current_user.id,
            Message.is_read.is_(False),
        ).values(is_read=True)
    )
    await db.commit()
    return MessagePageOut(
        items=[MessageOut.model_validate(message) for message in reversed(messages)],
        total=count,
        page=page,
        limit=limit,
        total_pages=max(1, math.ceil(count / limit)),
    )


@router.post(
    "/api/v1/chat/conversations/{conversation_id}/messages",
    response_model=MessageOut,
    status_code=201,
)
async def send_message(
    conversation_id: uuid.UUID,
    body: MessageCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conversation = await _conversation_for_user(db, conversation_id, current_user)
    recipient_id = (
        conversation.candidate_id
        if current_user.id == conversation.recruiter_id
        else conversation.recruiter_id
    )
    content = body.content.strip()
    if not content:
        raise HTTPException(status_code=422, detail="Message cannot be empty.")
    message = Message(
        conversation_id=conversation.id,
        sender_id=current_user.id,
        content=content,
    )
    notification = Notification(
        user_id=recipient_id,
        title=f"Tin nhắn mới từ {current_user.full_name}",
        message=content[:240],
        type="MESSAGE",
    )
    db.add_all([message, notification])
    await db.commit()
    await db.refresh(message)
    await db.refresh(notification)
    await ws_manager.publish(str(recipient_id), {
        "type": "message.created",
        "message": MessageOut.model_validate(message).model_dump(mode="json"),
        "notification": NotificationOut.model_validate(notification).model_dump(mode="json"),
    })
    await ws_manager.publish(str(current_user.id), {
        "type": "message.created",
        "message": MessageOut.model_validate(message).model_dump(mode="json"),
    })
    return message


@router.websocket("/api/v1/ws/{token}")
async def realtime_socket(websocket: WebSocket, token: str, db: AsyncSession = Depends(get_db)):
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = uuid.UUID(payload["sub"])
        user = await db.scalar(select(User).where(User.id == user_id, User.is_active.is_(True)))
        if not user:
            raise ValueError("inactive user")
    except (jwt.PyJWTError, KeyError, ValueError):
        await websocket.close(code=4401)
        return

    await websocket.accept()
    redis = get_redis_client()
    pubsub = redis.pubsub()
    channel = ws_manager.channel_for_user(str(user.id))
    pump_task = None
    try:
        await pubsub.subscribe(channel)

        async def pump_events():
            async for event in pubsub.listen():
                if event.get("type") == "message":
                    raw = event["data"]
                    text = raw.decode("utf-8") if isinstance(raw, bytes) else raw
                    await websocket.send_text(text)

        pump_task = asyncio.create_task(pump_events())
        while True:
            incoming = await websocket.receive_text()
            if incoming == "ping":
                await websocket.send_text('{"type":"pong"}')
    except WebSocketDisconnect:
        pass
    finally:
        if pump_task:
            pump_task.cancel()
            try:
                await pump_task
            except asyncio.CancelledError:
                pass
        await pubsub.unsubscribe(channel)
        await pubsub.aclose()
