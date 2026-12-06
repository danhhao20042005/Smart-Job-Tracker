import os
import asyncio
from contextlib import asynccontextmanager
from pathlib import Path

import sentry_sdk
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from prometheus_fastapi_instrumentator import Instrumentator
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.core.config import ALLOWED_ORIGINS, UPLOAD_DIR, SENTRY_DSN, TELEGRAM_BOT_TOKEN
from app.core.limiter import limiter
from app.database import engine, Base
from app.routers import auth, jobs, analytics, attachments, payment, mock_interview
from app.routers import ai as ai_router
from app.routers import notifications, recruiter, telegram_bot
from app.routers import admin, calendar, chat
from app.core.redis_client import close_redis_client
from app.services.telegram_service import run_interview_reminder_scheduler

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
    if TELEGRAM_BOT_TOKEN:
        scheduler_task = asyncio.create_task(run_interview_reminder_scheduler(stop_event))
    try:
        yield
    finally:
        if scheduler_task:
            stop_event.set()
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
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:[0-9]+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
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
    excluded_handlers=["/metrics", "/"],
).instrument(app).expose(app, endpoint="/metrics", include_in_schema=False)


@app.get("/", tags=["Health"])
def health_check():
    return {"status": "ok", "message": "Smart Job Tracker API is running", "version": "2.0.0"}
