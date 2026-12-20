"""Week 6 API coverage for resume tailoring, Telegram and recruiter workflows."""

from datetime import datetime, timedelta, timezone

import pytest
from app.models import JobApplication, JobStatus, User
from app.services import telegram_service
from tests.conftest import create_user_and_login


class FakeRedis:
    def __init__(self):
        self.values = {}
        self.ttls = {}

    async def set(self, key, value, ex=None, nx=False):
        if nx and key in self.values:
            return None
        self.values[key] = value
        self.ttls[key] = ex
        return True

    async def get(self, key):
        return self.values.get(key)

    async def delete(self, key):
        return self.values.pop(key, None) is not None


@pytest.mark.asyncio
async def test_resume_tailoring_creates_editable_saved_resume(client, monkeypatch):
    from app.routers import ai

    headers = await create_user_and_login(client, email="resume_week6@test.com")
    created = await client.post(
        "/api/v1/jobs",
        headers=headers,
        json={
            "company_name": "Acme",
            "position_title": "Backend Engineer",
            "notes": "Python FastAPI PostgreSQL role requirements",
        },
    )
    job_id = created.json()["id"]

    async def fake_extract(job_id_arg, user, db):
        assert job_id_arg == job_id
        job = type("Job", (), {"id": job_id, "notes": "Python FastAPI PostgreSQL role requirements"})()
        return job, "Candidate CV text"

    async def fake_tailor(cv_text, job_description):
        return {
            "personal_info": {"name": "Test Candidate"},
            "summary": "Backend engineer with Python experience.",
            "experience": [], "projects": [], "skills": ["Python", "FastAPI"], "match_score": 82,
        }

    monkeypatch.setattr(ai, "_get_job_and_cv_text", fake_extract)
    monkeypatch.setattr(ai, "tailor_resume", fake_tailor)
    response = await client.post(f"/api/v1/ai/jobs/{job_id}/tailor-resume", headers=headers)
    assert response.status_code == 201, response.text
    assert response.json()["tailored_content_json"]["skills"] == ["Python", "FastAPI"]

    latest = await client.get(f"/api/v1/ai/jobs/{job_id}/resume", headers=headers)
    assert latest.status_code == 200
    assert latest.json()["id"] == response.json()["id"]

    edited = latest.json()["tailored_content_json"]
    edited["summary"] = "Edited summary"
    update = await client.put(f"/api/v1/ai/resumes/{latest.json()['id']}", headers=headers, json={
        "tailored_content_json": edited, "template_name": "modern-ats",
    })
    assert update.status_code == 200
    assert update.json()["tailored_content_json"]["summary"] == "Edited summary"

    other_headers = await create_user_and_login(client, email="resume_other@test.com")
    assert (await client.get(f"/api/v1/ai/jobs/{job_id}/resume", headers=other_headers)).status_code == 404
    assert (await client.put(f"/api/v1/ai/resumes/{latest.json()['id']}", headers=other_headers, json={
        "tailored_content_json": edited,
    })).status_code == 404


@pytest.mark.asyncio
async def test_telegram_link_code_has_five_minute_ttl(client, monkeypatch):
    from app.routers import notifications

    redis = FakeRedis()
    monkeypatch.setattr(notifications, "get_redis_client", lambda: redis)
    headers = await create_user_and_login(client, email="telegram_code@test.com")
    response = await client.post("/api/v1/notifications/telegram/link-code", headers=headers)
    assert response.status_code == 200
    code = response.json()["code"]
    assert len(code) == 6 and code.isdigit()
    assert redis.ttls[f"telegram:link:{code}"] == 300


@pytest.mark.asyncio
async def test_telegram_webhook_links_account_and_upcoming_command(client, monkeypatch):
    from app.routers import notifications

    redis = FakeRedis()
    code = "042581"
    headers = await create_user_and_login(client, email="telegram_link@test.com")
    current = await client.get("/api/v1/auth/me", headers=headers)
    redis.values[f"telegram:link:{code}"] = current.json()["id"]
    monkeypatch.setattr(notifications, "get_redis_client", lambda: redis)
    monkeypatch.setattr(notifications, "TELEGRAM_WEBHOOK_SECRET", "")
    sent = []

    async def fake_send(chat_id, text):
        sent.append((chat_id, text))

    monkeypatch.setattr("app.routers.notifications.send_telegram_message", fake_send)
    linked = await client.post("/api/v1/notifications/telegram/webhook", json={
        "message": {"text": f"/start {code}", "chat": {"id": 99001}},
    })
    assert linked.status_code == 200
    assert (await client.get("/api/v1/auth/me", headers=headers)).json()["telegram_chat_id"] == "99001"
    assert f"telegram:link:{code}" not in redis.values

    job_response = await client.post("/api/v1/jobs", headers=headers, json={
        "company_name": "Acme", "position_title": "Engineer",
        "interview_date": (datetime.now(timezone.utc) + timedelta(days=2)).isoformat(),
    })
    assert job_response.status_code == 201
    upcoming = await client.post("/api/v1/telegram/webhook", json={
        "message": {"text": "/upcoming", "chat": {"id": 99001}},
    })
    assert upcoming.status_code == 200
    assert any("Engineer" in text for _, text in sent)
    stats = await client.post("/api/v1/notifications/telegram/webhook", json={
        "message": {"text": "/stats", "chat": {"id": 99001}},
    })
    assert stats.status_code == 200
    assert any("Báo cáo ứng tuyển" in text for _, text in sent)


@pytest.mark.asyncio
async def test_interview_reminder_scheduler_sends_once_per_window(db_session, monkeypatch):
    redis = FakeRedis()
    sent = []
    monkeypatch.setattr(telegram_service, "get_redis_client", lambda: redis)

    async def fake_send(chat_id, text):
        sent.append((chat_id, text))

    monkeypatch.setattr(telegram_service, "send_telegram_message", fake_send)
    user = User(email="reminders@test.com", full_name="Reminder User", password_hash="hash", telegram_chat_id="chat-1")
    db_session.add(user)
    await db_session.flush()
    now = datetime.now(timezone.utc)
    for index, hours in enumerate((23.99, 0.95), start=1):
        db_session.add(JobApplication(
            user_id=user.id,
            company_name="Acme",
            position_title=f"Role {index}",
            status=JobStatus.INTERVIEWING,
            interview_date=now + timedelta(hours=hours),
        ))
    await db_session.commit()

    await telegram_service._scan_reminders(db_session, now)
    await telegram_service._scan_reminders(db_session, now)
    assert len(sent) == 2
    assert any("24h" in text for _, text in sent)
    assert any("1h" in text for _, text in sent)


@pytest.mark.asyncio
async def test_recruiter_search_hides_contact_and_invite_creates_invited_job(client):
    candidate_headers = await create_user_and_login(client, email="talent_candidate@test.com")
    enabled = await client.patch(
        "/api/v1/notifications/settings",
        headers=candidate_headers,
        json={"is_open_to_work": True},
    )
    assert enabled.status_code == 200 and enabled.json()["is_open_to_work"] is True
    paused = await client.patch(
        "/api/v1/notifications/settings",
        headers=candidate_headers,
        json={"telegram_notifications_enabled": False},
    )
    assert paused.status_code == 200 and paused.json()["telegram_notifications_enabled"] is False
    candidate_id = enabled.json()["id"]

    await client.post("/api/v1/auth/register", json={
        "full_name": "Hiring Team", "email": "talent_recruiter@test.com", "password": "secret123", "role": "RECRUITER",
    })
    recruiter_login = await client.post(
        "/api/v1/auth/login",
        data={"username": "talent_recruiter@test.com", "password": "secret123"},
    )
    recruiter_headers = {"Authorization": f"Bearer {recruiter_login.json()['access_token']}"}

    search = await client.get("/api/v1/recruiter/candidates", headers=recruiter_headers)
    assert search.status_code == 200
    profile = search.json()["items"][0]
    assert profile["candidate_id"] == candidate_id
    assert "email" not in profile and "phone" not in profile

    invite = await client.post(f"/api/v1/recruiter/candidates/{candidate_id}/invite", headers=recruiter_headers, json={
        "company_name": "Hiring Team", "position_title": "Backend Engineer", "message": "Let's talk.",
    })
    assert invite.status_code == 201
    assert invite.json()["status"] == "INVITED"
    candidate_jobs = await client.get("/api/v1/jobs", headers=candidate_headers)
    assert candidate_jobs.json()["items"][0]["status"] == "INVITED"


@pytest.mark.asyncio
async def test_recruiter_endpoints_reject_candidate_role(client):
    headers = await create_user_and_login(client, email="not_recruiter@test.com")
    response = await client.get("/api/v1/recruiter/candidates", headers=headers)
    assert response.status_code == 403
