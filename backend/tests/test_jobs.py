"""
test_jobs.py – Integration tests for /api/v1/jobs CRUD endpoints.
"""

import pytest
from httpx import AsyncClient
from tests.conftest import create_user_and_login

# ── Fixture ────────────────────────────────────────────────────────────────────


@pytest.fixture()
async def auth_headers(client: AsyncClient):
    return await create_user_and_login(client, email="jobs_user@test.com")


@pytest.fixture()
async def sample_job(client: AsyncClient, auth_headers: dict) -> dict:
    """Create a job and return its JSON payload."""
    resp = await client.post(
        "/api/v1/jobs",
        json={
            "company_name": "Acme Corp",
            "position_title": "Backend Engineer",
            "status": "APPLIED",
        },
        headers=auth_headers,
    )
    assert resp.status_code == 201
    return resp.json()


# ── Tests ──────────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_create_job_success(client: AsyncClient, auth_headers: dict):
    resp = await client.post(
        "/api/v1/jobs",
        json={"company_name": "Google", "position_title": "SWE", "status": "SAVED"},
        headers=auth_headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["company_name"] == "Google"
    assert data["position_title"] == "SWE"
    assert data["status"] == "SAVED"
    assert "id" in data


@pytest.mark.asyncio
async def test_create_job_unauthenticated(client: AsyncClient):
    resp = await client.post(
        "/api/v1/jobs",
        json={"company_name": "X", "position_title": "Y"},
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_list_jobs(client: AsyncClient, auth_headers: dict, sample_job: dict):
    resp = await client.get("/api/v1/jobs", headers=auth_headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data
    assert "total" in data
    assert data["total"] >= 1


@pytest.mark.asyncio
async def test_list_jobs_search(client: AsyncClient, auth_headers: dict):
    await client.post(
        "/api/v1/jobs",
        json={"company_name": "SearchCo", "position_title": "DevOps"},
        headers=auth_headers,
    )
    resp = await client.get("/api/v1/jobs?search=SearchCo", headers=auth_headers)
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert any(j["company_name"] == "SearchCo" for j in items)


@pytest.mark.asyncio
async def test_list_jobs_filter_status(client: AsyncClient, auth_headers: dict):
    await client.post(
        "/api/v1/jobs",
        json={"company_name": "FilterCo", "position_title": "PM", "status": "REJECTED"},
        headers=auth_headers,
    )
    resp = await client.get("/api/v1/jobs?status=REJECTED", headers=auth_headers)
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert all(j["status"] == "REJECTED" for j in items)


@pytest.mark.asyncio
async def test_get_job_detail(client: AsyncClient, auth_headers: dict, sample_job: dict):
    job_id = sample_job["id"]
    resp = await client.get(f"/api/v1/jobs/{job_id}", headers=auth_headers)
    assert resp.status_code == 200
    assert resp.json()["id"] == job_id


@pytest.mark.asyncio
async def test_get_job_not_found(client: AsyncClient, auth_headers: dict):
    resp = await client.get("/api/v1/jobs/999999", headers=auth_headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_update_job(client: AsyncClient, auth_headers: dict, sample_job: dict):
    job_id = sample_job["id"]
    resp = await client.put(
        f"/api/v1/jobs/{job_id}",
        json={"status": "INTERVIEWING", "notes": "Round 1 passed"},
        headers=auth_headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "INTERVIEWING"
    assert data["notes"] == "Round 1 passed"


@pytest.mark.asyncio
async def test_delete_job(client: AsyncClient, auth_headers: dict):
    create_resp = await client.post(
        "/api/v1/jobs",
        json={"company_name": "ToDelete", "position_title": "Intern"},
        headers=auth_headers,
    )
    job_id = create_resp.json()["id"]
    del_resp = await client.delete(f"/api/v1/jobs/{job_id}", headers=auth_headers)
    assert del_resp.status_code == 204

    get_resp = await client.get(f"/api/v1/jobs/{job_id}", headers=auth_headers)
    assert get_resp.status_code == 404


@pytest.mark.asyncio
async def test_job_isolation_between_users(client: AsyncClient):
    """User A's jobs must not be visible to User B."""
    headers_a = await create_user_and_login(client, email="user_a@test.com")
    headers_b = await create_user_and_login(client, email="user_b@test.com")

    create_resp = await client.post(
        "/api/v1/jobs",
        json={"company_name": "UserAOnly", "position_title": "Secret"},
        headers=headers_a,
    )
    job_id = create_resp.json()["id"]

    # User B should get 404 for User A's job
    resp = await client.get(f"/api/v1/jobs/{job_id}", headers=headers_b)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_jobs_pagination(client: AsyncClient, auth_headers: dict):
    # Create 3 jobs
    for i in range(3):
        await client.post(
            "/api/v1/jobs",
            json={"company_name": f"Pager{i}", "position_title": "Dev"},
            headers=auth_headers,
        )
    resp = await client.get("/api/v1/jobs?page=1&limit=2", headers=auth_headers)
    data = resp.json()
    assert len(data["items"]) <= 2
    assert data["limit"] == 2
