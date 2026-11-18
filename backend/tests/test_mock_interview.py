"""
test_mock_interview.py – Integration tests for AI Mock Interview & Quota enforcement.
"""

import pytest
from httpx import AsyncClient
from tests.conftest import create_user_and_login


@pytest.fixture
async def sample_job(client: AsyncClient):
    headers = await create_user_and_login(client, email="mock_tester@test.com")
    resp = await client.post(
        "/api/v1/jobs",
        json={
            "company_name": "Shopee",
            "position_title": "Senior Backend Engineer (Python/FastAPI)",
            "location": "Hà Nội",
            "notes": "Yêu cầu thành thạo Python, FastAPI, Docker, Microservices.",
        },
        headers=headers,
    )
    assert resp.status_code == 201
    return resp.json()["id"], headers


@pytest.mark.asyncio
async def test_start_mock_interview(client: AsyncClient, sample_job):
    job_id, headers = sample_job

    resp = await client.post(
        f"/api/v1/ai/jobs/{job_id}/mock-interview/start",
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["job_id"] == job_id
    assert data["company_name"] == "Shopee"
    assert len(data["questions"]) >= 3
    first_q = data["questions"][0]
    assert "id" in first_q
    assert "question" in first_q
    assert "category" in first_q


@pytest.mark.asyncio
async def test_evaluate_mock_interview(client: AsyncClient, sample_job):
    job_id, headers = sample_job

    eval_payload = {
        "answers": [
            {
                "question_id": 1,
                "question": "Hãy giới thiệu về bản thân?",
                "answer": "Tôi có 4 năm kinh nghiệm làm Backend Engineer với Python và FastAPI.",
            },
            {
                "question_id": 2,
                "question": "Kinh nghiệm tối ưu cơ sở dữ liệu?",
                "answer": (
                    "Tôi sử dụng indexing, caching với Redis và connection pooling để giảm latency xuống dưới 20ms."
                ),
            },
        ]
    }

    resp = await client.post(
        f"/api/v1/ai/jobs/{job_id}/mock-interview/evaluate",
        json=eval_payload,
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "overall_score" in data
    assert 0 <= data["overall_score"] <= 100
    assert "summary" in data
    assert "strengths" in data
    assert "improvements" in data
    assert "detailed_feedback" in data


@pytest.mark.asyncio
async def test_quota_paywall_enforcement(client: AsyncClient):
    headers = await create_user_and_login(client, email="paywall_tester@test.com")

    # Create job
    j_resp = await client.post(
        "/api/v1/jobs",
        json={"company_name": "Grab", "position_title": "Data Engineer"},
        headers=headers,
    )
    job_id = j_resp.json()["id"]

    # Call AI mock interview 5 times to consume all free quota
    for i in range(5):
        r = await client.post(
            f"/api/v1/ai/jobs/{job_id}/mock-interview/start",
            headers=headers,
        )
        assert r.status_code == 200, f"Attempt {i+1} failed"

    # 6th call should be blocked by HTTP 402 Payment Required
    blocked_resp = await client.post(
        f"/api/v1/ai/jobs/{job_id}/mock-interview/start",
        headers=headers,
    )
    assert blocked_resp.status_code == 402
    assert "gói PRO" in blocked_resp.json()["detail"]

    # Upgrade to PRO via demo endpoint
    upgrade_resp = await client.post("/api/v1/payment/upgrade-demo", headers=headers)
    assert upgrade_resp.status_code == 200

    # Now the call must succeed without quota limit!
    pro_resp = await client.post(
        f"/api/v1/ai/jobs/{job_id}/mock-interview/start",
        headers=headers,
    )
    assert pro_resp.status_code == 200
