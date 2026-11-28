"""Dedicated Telegram Bot webhook router (command handling lives in notifications)."""

from fastapi import APIRouter

from app.routers.notifications import telegram_webhook

router = APIRouter(prefix="/api/v1/telegram", tags=["Telegram Bot"])
router.add_api_route("/webhook", telegram_webhook, methods=["POST"], include_in_schema=False)
