import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.core.config import ALLOWED_ORIGINS, UPLOAD_DIR
from app.core.limiter import limiter
from app.database import engine, Base
from app.routers import auth, jobs, analytics, attachments

# ── Lifespan: run DB migrations / ensure upload dirs ─────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure upload directory exists
    Path(UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    # Auto-create tables (Alembic handles migrations in prod; this is a safety net)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield


# ── Application ───────────────────────────────────────────────────────────────
app = FastAPI(
    title="Smart Job Tracker API",
    description="Backend API for Smart Job Tracker – job applications, CV uploads, interview reminders.",
    version="1.0.0",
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


@app.get("/", tags=["Health"])
def health_check():
    return {"status": "ok", "message": "Smart Job Tracker API is running"}