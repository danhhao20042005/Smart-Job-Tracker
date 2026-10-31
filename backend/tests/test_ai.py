"""
test_ai.py – Integration tests for /api/v1/ai endpoints.

Gemini API calls are mocked so these tests run without a real API key.
"""

import json
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from httpx import AsyncClient
from tests.conftest import create_user_and_login

# ── Mocked Gemini response payloads ──────────────────────────────────────────

MOCK_MATCH_SCORE_PAYLOAD = {
    "match_score": 78,
    "missing_keywords": ["Docker", "Kubernetes"],
    "strengths": ["5 years Python experience", "FastAPI projects"],
    "improvements": ["Add Docker certification", "Contribute to open source"],
}

MOCK_COVER_LETTER_TEXT = (
    "Dear Hiring Manager,\n\nI am excited to apply for the Backend Engineer position "
    "at Acme Corp...\n\nSincerely,\nTest User"
)


def _mock_gemini_json_response():
    """Return a MagicMock that simulates a Gemini JSON response."""
    mock_response = MagicMock()
    mock_response.text = json.dumps(MOCK_MATCH_SCORE_PAYLOAD)
    return mock_response


def _mock_gemini_text_response():
    """Return a MagicMock that simulates a Gemini plain-text response."""
    mock_response = MagicMock()
    mock_response.text = MOCK_COVER_LETTER_TEXT
    return mock_response


# ── Helpers ───────────────────────────────────────────────────────────────────

async def _setup_job_with_attachment(client: AsyncClient, headers: dict) -> int:
    """Create a job and simulate a text extraction from the router layer."""
    resp = await client.post(
        "/api/v1/jobs",
        json={"company_name": "Acme Corp", "position_title": "Backend Engineer"},
        headers=headers,
    )
    return resp.json()["id"]


# ── Tests ──────────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_match_score_no_attachment(client: AsyncClient):
    headers = await create_user_and_login(client, email="ai_no_att@test.com")
    job_resp = await client.post(
        "/api/v1/jobs",
        json={"company_name": "Test Co", "position_title": "Dev"},
        headers=headers,
    )
    job_id = job_resp.json()["id"]

    resp = await client.post(
        f"/api/v1/ai/jobs/{job_id}/match-score",
        json={"job_description": "We need a Python developer with 3+ years experience."},
        headers=headers,
    )
    # Should fail because no CV attachment exists
    assert resp.status_code == 422
    assert "CV" in resp.json()["detail"] or "đính kèm" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_match_score_nonexistent_job(client: AsyncClient):
    headers = await create_user_and_login(client, email="ai_no_job@test.com")
    resp = await client.post(
        "/api/v1/ai/jobs/999999/match-score",
        json={"job_description": "Some job description here."},
        headers=headers,
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_match_score_unauthenticated(client: AsyncClient):
    resp = await client.post(
        "/api/v1/ai/jobs/1/match-score",
        json={"job_description": "Some description."},
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_match_score_short_jd_rejected(client: AsyncClient):
    headers = await create_user_and_login(client, email="ai_short_jd@test.com")
    job_resp = await client.post(
        "/api/v1/jobs",
        json={"company_name": "Co", "position_title": "Dev"},
        headers=headers,
    )
    job_id = job_resp.json()["id"]
    # job_description has min_length=10
    resp = await client.post(
        f"/api/v1/ai/jobs/{job_id}/match-score",
        json={"job_description": "Short"},
        headers=headers,
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_match_score_with_mocked_gemini(client: AsyncClient):
    """
    Mock both extract_text_from_file and the Gemini model to simulate
    a successful end-to-end call without real files or API keys.
    """
    headers = await create_user_and_login(client, email="ai_mock_match@test.com")

    # Create job + simulate an attachment record in DB
    job_resp = await client.post(
        "/api/v1/jobs",
        json={"company_name": "Acme", "position_title": "Backend Engineer"},
        headers=headers,
    )
    job_id = job_resp.json()["id"]

    # Manually insert a fake Attachment row via the DB override isn't straightforward,
    # so instead we patch _get_job_and_cv_text to return a known result.
    with patch(
        "app.routers.ai._get_job_and_cv_text",
        new_callable=AsyncMock,
        return_value=(MagicMock(company_name="Acme", position_title="Backend Engineer"),
                      "Python developer with 5 years experience in FastAPI and PostgreSQL."),
    ), patch(
        "app.services.ai_service.genai.GenerativeModel"
    ) as mock_model_cls:
        mock_model = MagicMock()
        mock_model.generate_content.return_value = _mock_gemini_json_response()
        mock_model_cls.return_value = mock_model

        # Also mock GEMINI_API_KEY to non-empty so guard passes
        with patch("app.services.ai_service.GEMINI_API_KEY", "fake-key"):
            resp = await client.post(
                f"/api/v1/ai/jobs/{job_id}/match-score",
                json={"job_description": "We need a Python FastAPI developer."},
                headers=headers,
            )

    assert resp.status_code == 200
    data = resp.json()
    assert data["match_score"] == 78
    assert "Docker" in data["missing_keywords"]
    assert len(data["strengths"]) > 0
    assert len(data["improvements"]) > 0


@pytest.mark.asyncio
async def test_cover_letter_with_mocked_gemini(client: AsyncClient):
    """Mock _get_job_and_cv_text and Gemini to test cover letter generation."""
    headers = await create_user_and_login(client, email="ai_mock_cl@test.com")
    job_resp = await client.post(
        "/api/v1/jobs",
        json={"company_name": "Acme Corp", "position_title": "Backend Engineer"},
        headers=headers,
    )
    job_id = job_resp.json()["id"]

    with patch(
        "app.routers.ai._get_job_and_cv_text",
        new_callable=AsyncMock,
        return_value=(MagicMock(company_name="Acme Corp", position_title="Backend Engineer"),
                      "Python developer with 5 years of FastAPI experience."),
    ), patch(
        "app.services.ai_service.genai.GenerativeModel"
    ) as mock_model_cls:
        mock_model = MagicMock()
        mock_model.generate_content.return_value = _mock_gemini_text_response()
        mock_model_cls.return_value = mock_model

        with patch("app.services.ai_service.GEMINI_API_KEY", "fake-key"):
            resp = await client.post(
                f"/api/v1/ai/jobs/{job_id}/cover-letter",
                json={},
                headers=headers,
            )

    assert resp.status_code == 200
    data = resp.json()
    assert "cover_letter" in data
    assert len(data["cover_letter"]) > 50


@pytest.mark.asyncio
async def test_cover_letter_unauthenticated(client: AsyncClient):
    resp = await client.post("/api/v1/ai/jobs/1/cover-letter", json={})
    assert resp.status_code == 401
