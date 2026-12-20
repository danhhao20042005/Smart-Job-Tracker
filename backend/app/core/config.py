import os
from dotenv import load_dotenv

load_dotenv()

# ── Database ─────────────────────────────────────────────────────
DATABASE_URL: str = os.getenv(
    "DATABASE_URL",
    "postgresql+asyncpg://dev_user:dev_password@localhost:5433/smart_job_tracker",
)

# ── JWT ──────────────────────────────────────────────────────────
SECRET_KEY: str = os.getenv("SECRET_KEY", "YOUR_SUPER_SECRET_KEY_CHANGE_THIS_IN_PRODUCTION_123456")
ALGORITHM: str = os.getenv("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440"))

# ── SMTP / Email ─────────────────────────────────────────────────
SMTP_HOST: str = os.getenv("SMTP_HOST", "smtp.gmail.com")
SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER: str = os.getenv("SMTP_USER", "")
SMTP_PASSWORD: str = os.getenv("SMTP_PASSWORD", "")
SMTP_FROM_NAME: str = os.getenv("SMTP_FROM_NAME", "Smart Job Tracker")

# ── File Uploads ──────────────────────────────────────────────────
UPLOAD_DIR: str = os.getenv("UPLOAD_DIR", "uploads/attachments")
MAX_FILE_SIZE: int = 5 * 1024 * 1024  # 5 MB
ALLOWED_EXTENSIONS: set[str] = {".pdf", ".doc", ".docx"}

# ── CORS ─────────────────────────────────────────────────────────
ALLOWED_ORIGINS: list[str] = [
    origin.strip()
    for origin in os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001",
    ).split(",")
    if origin.strip()
]

# ── Rate Limiting (slowapi / Redis) ───────────────────────────────
REDIS_URL: str = os.getenv("REDIS_URL", "redis://localhost:6379")

# ── AI / Google Gemini ───────────────────────────────────────────
GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")

# ── Observability / Sentry ───────────────────────────────────────
SENTRY_DSN: str = os.getenv("SENTRY_DSN", "")

# ── MoMo Payment Gateway (API v2) ────────────────────────────────
MOMO_PARTNER_CODE: str = os.getenv("MOMO_PARTNER_CODE", "MOMO")
MOMO_ACCESS_KEY: str = os.getenv("MOMO_ACCESS_KEY", "F8BBA842ECF85")
MOMO_SECRET_KEY: str = os.getenv("MOMO_SECRET_KEY", "K951B6PE1waDMi640xX0hu2knmc30jaa")
MOMO_ENDPOINT: str = os.getenv(
    "MOMO_ENDPOINT", "https://test-payment.momo.vn/v2/gateway/api/create"
)
MOMO_RETURN_URL: str = os.getenv(
    "MOMO_RETURN_URL", "http://localhost:3000/payment/result"
)
MOMO_NOTIFY_URL: str = os.getenv(
    "MOMO_NOTIFY_URL", "http://localhost:8000/api/v1/payment/momo/ipn"
)
PRO_PRICE_VND: int = int(os.getenv("PRO_PRICE_VND", "99000"))

# ── AI Quota Management ──────────────────────────────────────────
FREE_TIER_AI_LIMIT: int = int(os.getenv("FREE_TIER_AI_LIMIT", "5"))

GOOGLE_CLIENT_ID: str = os.getenv("GOOGLE_CLIENT_ID", "")
GOOGLE_CLIENT_SECRET: str = os.getenv("GOOGLE_CLIENT_SECRET", "")
GOOGLE_REDIRECT_URI: str = os.getenv(
    "GOOGLE_REDIRECT_URI", "http://localhost:8000/api/v1/calendar/google/callback"
)
FRONTEND_URL: str = os.getenv("FRONTEND_URL", "http://localhost:3000")
ADMIN_EMAILS: set[str] = {
    email.strip().casefold()
    for email in os.getenv("ADMIN_EMAILS", "").split(",")
    if email.strip()
}
MOMO_QUERY_ENDPOINT: str = os.getenv(
    "MOMO_QUERY_ENDPOINT", "https://test-payment.momo.vn/v2/gateway/api/query"
)
CREDIT_PACK_PRICE_VND: int = int(os.getenv("CREDIT_PACK_PRICE_VND", "199000"))

TELEGRAM_BOT_TOKEN: str = os.getenv("TELEGRAM_BOT_TOKEN", "")
TELEGRAM_BOT_USERNAME: str = os.getenv("TELEGRAM_BOT_USERNAME", "")
TELEGRAM_WEBHOOK_SECRET: str = os.getenv("TELEGRAM_WEBHOOK_SECRET", "")
TELEGRAM_REMINDER_POLL_SECONDS: int = int(os.getenv("TELEGRAM_REMINDER_POLL_SECONDS", "300"))
TELEGRAM_USE_POLLING: bool = os.getenv(
    "TELEGRAM_USE_POLLING",
    "true" if os.getenv("ENVIRONMENT", "development").lower() != "production" else "false",
).lower() in ("1", "true", "yes")
