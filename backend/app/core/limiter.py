from slowapi import Limiter
from slowapi.util import get_remote_address

from app.core.config import REDIS_URL

# Shared Redis-backed rate limiter for endpoints and app state
limiter = Limiter(key_func=get_remote_address, storage_uri=REDIS_URL)
