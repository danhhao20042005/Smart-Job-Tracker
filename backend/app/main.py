import os
import asyncio
from contextlib import asynccontextmanager
from pathlib import Path

import sentry_sdk
from fastapi import Depends, FastAPI, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from prometheus_fastapi_instrumentator import Instrumentator
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import (
    ALLOWED_ORIGINS,
    SENTRY_DSN,
    TELEGRAM_BOT_TOKEN,
    TELEGRAM_USE_POLLING,
    UPLOAD_DIR,
)
from app.core.limiter import limiter
from app.database import engine, Base, get_db
from app.routers import auth, jobs, analytics, attachments, payment, mock_interview
from app.routers import ai as ai_router
from app.routers import notifications, recruiter, telegram_bot
from app.routers import admin, calendar, chat
from app.core.redis_client import close_redis_client, get_redis_client
from app.services.telegram_service import (
    run_interview_reminder_scheduler,
    run_telegram_bot_poller,
)

# ── Sentry Initialisation ─────────────────────────────────────────────────────
if SENTRY_DSN:
    sentry_sdk.init(
        dsn=SENTRY_DSN,
        traces_sample_rate=0.2,   # 20 % of requests traced for performance
        profiles_sample_rate=0.1,
        send_default_pii=False,
    )


# ── Lifespan: run DB migrations / ensure upload dirs ─────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure upload directory exists
    Path(UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    if os.getenv("TESTING", "").lower() in ("1", "true"):
        yield
        return
    # Auto-create tables (Alembic handles migrations in prod; this is a safety net)
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
    except Exception:
        pass
    stop_event = asyncio.Event()
    scheduler_task = None
    poller_task = None
    if TELEGRAM_BOT_TOKEN:
        scheduler_task = asyncio.create_task(run_interview_reminder_scheduler(stop_event))
        if TELEGRAM_USE_POLLING:
            poller_task = asyncio.create_task(run_telegram_bot_poller(stop_event))
    try:
        yield
    finally:
        stop_event.set()
        if poller_task:
            poller_task.cancel()
            try:
                await poller_task
            except asyncio.CancelledError:
                pass
        if scheduler_task:
            await scheduler_task
        await close_redis_client()


# ── Application ───────────────────────────────────────────────────────────────
app = FastAPI(
    title="Smart Job Tracker API",
    description=(
        "Backend API for Smart Job Tracker – "
        "job applications, CV uploads, interview reminders, and AI insights."
    ),
    version="2.0.0",
    lifespan=lifespan,
)

# Rate-limit exception handler
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# ── CORS ──────────────────────────────────────────────────────────────────────
_IS_PRODUCTION = os.getenv("ENVIRONMENT", "development").lower() == "production"
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_origin_regex=None if _IS_PRODUCTION else r"^https?://(localhost|127\.0\.0\.1)(:[0-9]+)?$",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Requested-With"],
)

# ── Static files: serve uploaded CV/docs ──────────────────────────────────────
Path(UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

# ── Routers ───────────────────────────────────────────────────────────────────
app.include_router(auth.router)
app.include_router(jobs.router)
app.include_router(analytics.router)
app.include_router(attachments.router)
app.include_router(ai_router.router)
app.include_router(payment.router)
app.include_router(mock_interview.router)
app.include_router(notifications.router)
app.include_router(recruiter.router)
app.include_router(telegram_bot.router)
app.include_router(chat.router)
app.include_router(calendar.router)
app.include_router(admin.router)

# ── Prometheus Metrics (/metrics) ─────────────────────────────────────────────
Instrumentator(
    should_group_status_codes=True,
    should_ignore_untemplated=True,
    should_respect_env_var=True,
    env_var_name="ENABLE_METRICS",
    excluded_handlers=["^/metrics$", "^/$"],
).instrument(app).expose(app, endpoint="/metrics", include_in_schema=False)


@app.get("/", tags=["Health"])
def health_check():
    return {"status": "ok", "message": "Smart Job Tracker API is running", "version": "2.0.0"}


@app.get("/api/v1/health", tags=["Health"])
async def deep_health_check(db: AsyncSession = Depends(get_db)):
    """Deep health check verifying live PostgreSQL (SELECT 1) and Redis (PING) connectivity."""
    checks = {"database": "ok", "redis": "ok"}
    is_healthy = True

    try:
        await db.execute(text("SELECT 1"))
    except Exception as exc:
        is_healthy = False
        checks["database"] = f"error: {type(exc).__name__}"

    try:
        redis_client = get_redis_client()
        pong = await redis_client.ping()
        if not pong:
            is_healthy = False
            checks["redis"] = "error: ping returned falsy"
    except Exception as exc:
        is_healthy = False
        checks["redis"] = f"error: {type(exc).__name__}"

    payload = {
        "status": "ok" if is_healthy else "degraded",
        "version": "2.0.0",
        "checks": checks,
    }
    status_code = status.HTTP_200_OK if is_healthy else status.HTTP_503_SERVICE_UNAVAILABLE
    return JSONResponse(status_code=status_code, content=payload)
