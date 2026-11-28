"""Lazy shared Redis client used by link codes and reminder deduplication."""

from redis.asyncio import Redis, from_url

from app.core.config import REDIS_URL

_client: Redis | None = None


def get_redis_client() -> Redis:
    global _client
    if _client is None:
        _client = from_url(REDIS_URL, decode_responses=True)
    return _client


async def close_redis_client() -> None:
    global _client
    if _client is not None:
        await _client.aclose()
        _client = None
