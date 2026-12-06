"""Redis Pub/Sub helpers for delivering events across API workers."""

import json
import logging
from typing import Any

from redis.exceptions import RedisError

from app.core.redis_client import get_redis_client

logger = logging.getLogger(__name__)


class WebSocketManager:
    @staticmethod
    def channel_for_user(user_id: str) -> str:
        return f"realtime:user:{user_id}"

    async def publish(self, user_id: str, event: dict[str, Any]) -> None:
        try:
            await get_redis_client().publish(self.channel_for_user(user_id), json.dumps(event, default=str))
        except RedisError:
            logger.exception("Could not publish realtime event for user %s", user_id)


ws_manager = WebSocketManager()
