"""
test_analytics.py – Integration tests for /api/v1/analytics endpoints.
"""

import pytest
from httpx import AsyncClient
from tests.conftest import create_user_and_login


@pytest.mark.asyncio
async def test_analytics_overview_empty(client: AsyncClient):
    headers = await create_user_and_login(client, email="analytics_empty@test.com")
    resp = await client.get("/api/v1/analytics/overview", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_applications"] == 0
    assert isinstance(data["status_counts"], dict)
    assert isinstance(data["interview_rate"], float)
    assert isinstance(data["recent_applications"], list)


@pytest.mark.asyncio
async def test_analytics_overview_with_data(client: AsyncClient):
    headers = await create_user_and_login(client, email="analytics_data@test.com")

    # Create a few jobs with different statuses
    statuses = ["APPLIED", "INTERVIEWING", "OFFERED", "REJECTED", "APPLIED"]
    for i, s in enumerate(statuses):
        await client.post(
            "/api/v1/jobs",
            json={"company_name": f"Co{i}", "position_title": "Dev", "status": s},
            headers=headers,
        )

    resp = await client.get("/api/v1/analytics/overview", headers=headers)
    assert resp.status_code == 200
    data = resp.json()

    assert data["total_applications"] == 5
    assert data["status_counts"].get("APPLIED", 0) == 2
    assert data["status_counts"].get("INTERVIEWING", 0) == 1
    # interview_rate = (INTERVIEWING + OFFERED) / total  → decimal ratio
    assert data["interview_rate"] == pytest.approx(0.4, abs=0.01)
    # recent_applications should have entries
    assert len(data["recent_applications"]) > 0


@pytest.mark.asyncio
async def test_analytics_unauthenticated(client: AsyncClient):
    resp = await client.get("/api/v1/analytics/overview")
    assert resp.status_code == 401
