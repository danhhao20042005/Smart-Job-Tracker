"""
conftest.py – Shared fixtures for all pytest integration tests.

Uses an in-memory SQLite database with StaticPool so no PostgreSQL is required in CI.
Rate limiting is disabled for the test session.
"""

import os
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.pool import StaticPool

os.environ.setdefault("TESTING", "1")

from app.main import app  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.core.limiter import limiter  # noqa: E402

# ── Disable rate limiter during tests ─────────────────────────────────────────
limiter.enabled = False

# ── In-memory SQLite with StaticPool for single-database memory sharing ────────
TEST_DATABASE_URL = "sqlite+aiosqlite:///:memory:"

test_engine = create_async_engine(
    TEST_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
    echo=False,
)
TestSessionLocal = async_sessionmaker(
    bind=test_engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
    autocommit=False,
)


@pytest_asyncio.fixture(autouse=True)
async def setup_and_clean_db():
    """Create all tables before each test; drop all tables after for strict isolation."""
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest_asyncio.fixture()
async def db_session():
    """Provide a database session for tests that need direct DB access."""
    async with TestSessionLocal() as session:
        yield session


@pytest_asyncio.fixture()
async def client():
    """AsyncClient wired to the FastAPI app with overridden DB dependency."""

    async def override_get_db():
        async with TestSessionLocal() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac
    app.dependency_overrides.clear()


# ── Reusable helper: register + login → return auth headers ──────────────────
async def create_user_and_login(
    client: AsyncClient,
    email: str = "test@example.com",
    password: str = "testpass123",
    full_name: str = "Test User",
) -> dict:
    """Register a user and return Authorization headers."""
    reg_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": password, "full_name": full_name},
    )
    assert reg_resp.status_code == 201, f"Register failed: {reg_resp.text}"

    resp = await client.post(
        "/api/v1/auth/login",
        data={"username": email, "password": password},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    assert resp.status_code == 200, f"Login failed: {resp.text}"
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
