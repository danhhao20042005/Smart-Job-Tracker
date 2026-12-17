"""Week 8 coverage & deep health-check tests for core routers."""

from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.core.config import MOMO_PARTNER_CODE, MOMO_SECRET_KEY
from app.models import Attachment, GeneratedResume, JobApplication, Subscription, User
from app.routers.payment import _generate_momo_signature
from tests.conftest import create_user_and_login


# ── 1. Deep Health Check (/api/v1/health) ────────────────────────────────────

@pytest.mark.asyncio
async def test_health_check_ok(client):
    mock_redis = MagicMock()
    mock_redis.ping = AsyncMock(return_value=True)
    with patch("app.main.get_redis_client", return_value=mock_redis):
        resp = await client.get("/api/v1/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["checks"]["database"] == "ok"
    assert data["checks"]["redis"] == "ok"


@pytest.mark.asyncio
async def test_health_check_redis_down_returns_503(client):
    mock_redis = MagicMock()
    mock_redis.ping = AsyncMock(side_effect=ConnectionError("Redis offline"))
    with patch("app.main.get_redis_client", return_value=mock_redis):
        resp = await client.get("/api/v1/health")
    assert resp.status_code == 503
    data = resp.json()
    assert data["status"] == "degraded"
    assert data["checks"]["database"] == "ok"
    assert data["checks"]["redis"].startswith("error:")


# ── 2. Auth Edge Cases ───────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_auth_edge_cases(client, db_session):
    # Admin registration blocked unless in ADMIN_EMAILS
    resp = await client.post(
        "/api/v1/auth/register",
        json={"email": "nope@example.com", "password": "Password123!", "full_name": "Nope", "role": "ADMIN"},
    )
    assert resp.status_code == 403

    # Normal register + duplicate email
    headers = await create_user_and_login(client, email="auth_cov@example.com", full_name="Auth Cov")
    dup = await client.post(
        "/api/v1/auth/register",
        json={"email": "auth_cov@example.com", "password": "Password123!", "full_name": "Dup"},
    )
    assert dup.status_code == 400

    # Wrong password
    bad_login = await client.post(
        "/api/v1/auth/login",
        data={"username": "auth_cov@example.com", "password": "wrong-password"},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    assert bad_login.status_code == 401

    # /me endpoint
    me_resp = await client.get("/api/v1/auth/me", headers=headers)
    assert me_resp.status_code == 200
    assert me_resp.json()["email"] == "auth_cov@example.com"


# ── 3. Jobs Router Full CRUD & Filters ───────────────────────────────────────

@pytest.mark.asyncio
async def test_jobs_full_crud_and_filters(client):
    headers = await create_user_and_login(client, email="jobs_cov@example.com")
    interview_dt = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()

    create_resp = await client.post(
        "/api/v1/jobs",
        json={
            "company_name": "Acme Corp",
            "position_title": "Backend Engineer",
            "status": "APPLIED",
            "notes": "FastAPI and PostgreSQL experience required for this role.",
            "interview_date": interview_dt,
        },
        headers=headers,
    )
    assert create_resp.status_code == 201
    job_id = create_resp.json()["id"]

    # List with search & status
    list_resp = await client.get(
        "/api/v1/jobs",
        params={"search": "Acme", "status": "APPLIED", "page": 1, "limit": 10},
        headers=headers,
    )
    assert list_resp.status_code == 200
    assert list_resp.json()["total"] == 1

    # Detail & 404
    assert (await client.get(f"/api/v1/jobs/{job_id}", headers=headers)).status_code == 200
    assert (await client.get("/api/v1/jobs/999999", headers=headers)).status_code == 404

    # Update & 404
    new_dt = (datetime.now(timezone.utc) + timedelta(days=4)).isoformat()
    upd_resp = await client.put(
        f"/api/v1/jobs/{job_id}",
        json={"status": "INTERVIEWING", "interview_date": new_dt},
        headers=headers,
    )
    assert upd_resp.status_code == 200
    assert upd_resp.json()["status"] == "INTERVIEWING"
    assert (await client.put("/api/v1/jobs/999999", json={"status": "OFFERED"}, headers=headers)).status_code == 404

    # Delete & 404
    assert (await client.delete(f"/api/v1/jobs/{job_id}", headers=headers)).status_code == 204
    assert (await client.delete(f"/api/v1/jobs/{job_id}", headers=headers)).status_code == 404


# ── 4. AI Router (Match Score, Cover Letter, Tailor Resume, Update) ──────────

@pytest.mark.asyncio
async def test_ai_endpoints_and_tailor_resume(client, db_session):
    headers = await create_user_and_login(client, email="ai_cov@example.com")
    job_resp = await client.post(
        "/api/v1/jobs",
        json={
            "company_name": "OpenAI",
            "position_title": "ML Platform Engineer",
            "notes": "Build scalable distributed Python and FastAPI microservices on Kubernetes.",
        },
        headers=headers,
    )
    job_id = job_resp.json()["id"]

    att = Attachment(
        job_id=job_id,
        filename="cv_test.pdf",
        file_url=f"/uploads/attachments/{job_id}/cv_test.pdf",
        file_type="pdf",
        file_size=14,
    )
    db_session.add(att)
    await db_session.commit()

    with patch("app.routers.ai.extract_text_from_file", return_value="Experienced Python FastAPI Kubernetes engineer"), \
         patch("app.routers.ai.Path.exists", return_value=True), \
         patch("app.routers.ai.analyze_job_fit", new=AsyncMock(return_value={
             "match_score": 88,
             "matched_skills": ["Python", "FastAPI"],
             "missing_skills": ["Go"],
             "recommendations": ["Highlight K8s scale"],
         })), \
         patch("app.routers.ai.generate_cover_letter", new=AsyncMock(return_value="Dear Hiring Manager...")), \
         patch("app.routers.ai.tailor_resume", new=AsyncMock(return_value={
             "summary": "Senior Python Engineer",
             "skills": ["Python", "FastAPI"],
             "experience": [{"role": "Engineer", "company": "Tech", "dates": "2022-2025", "bullets": ["Built APIs"]}],
             "projects": [{"name": "Tracker", "description": "Job tracker", "tech": ["FastAPI"]}],
             "education": ["BSc CS"],
         })):
        score_resp = await client.post(
            f"/api/v1/ai/jobs/{job_id}/match-score",
            json={"job_description": "Looking for a Senior Python FastAPI engineer with Kubernetes experience."},
            headers=headers,
        )
        assert score_resp.status_code == 200
        assert score_resp.json()["match_score"] == 88

        cl_resp = await client.post(
            f"/api/v1/ai/jobs/{job_id}/cover-letter",
            json={"company_name": "OpenAI", "position_title": "ML Platform Engineer"},
            headers=headers,
        )
        assert cl_resp.status_code == 200
        assert "Dear Hiring Manager" in cl_resp.json()["cover_letter"]

        tailor_resp = await client.post(f"/api/v1/ai/jobs/{job_id}/tailor-resume", headers=headers)
        assert tailor_resp.status_code == 201
        resume_id = tailor_resp.json()["id"]

        get_res = await client.get(f"/api/v1/ai/jobs/{job_id}/resume", headers=headers)
        assert get_res.status_code == 200

        upd_res = await client.put(
            f"/api/v1/ai/resumes/{resume_id}",
            json={
                "template_name": "classic-ats",
                "tailored_content_json": {
                    "summary": "Updated summary",
                    "skills": ["Python"],
                    "experience": [],
                    "projects": [],
                    "education": [],
                },
            },
            headers=headers,
        )
        assert upd_res.status_code == 200
        assert upd_res.json()["template_name"] == "classic-ats"

        # Invalid UUID / missing resume
        assert (await client.put("/api/v1/ai/resumes/not-a-uuid", json={
            "template_name": "modern-ats",
            "tailored_content_json": {"summary": "", "skills": [], "experience": [], "projects": [], "education": []},
        }, headers=headers)).status_code == 404


# ── 5. Recruiter Router (Search, Invite, Unlock Contact) ─────────────────────

@pytest.mark.asyncio
async def test_recruiter_search_invite_and_unlock(client, db_session):
    cand_headers = await create_user_and_login(client, email="cand_cov@example.com", full_name="Alice Candidate")
    rec_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": "rec_cov@example.com", "password": "Password123!", "full_name": "Bob Recruiter", "role": "RECRUITER"},
    )
    assert rec_resp.status_code == 201
    rec_login = await client.post(
        "/api/v1/auth/login",
        data={"username": "rec_cov@example.com", "password": "Password123!"},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    rec_headers = {"Authorization": f"Bearer {rec_login.json()['access_token']}"}

    # Candidate cannot access recruiter endpoints
    assert (await client.get("/api/v1/recruiter/candidates", headers=cand_headers)).status_code == 403

    # Mark candidate open to work with a tailored resume
    from sqlalchemy import select
    cand = await db_session.scalar(select(User).where(User.email == "cand_cov@example.com"))
    cand.is_open_to_work = True
    cand.phone_number = "0901234567"
    job = JobApplication(user_id=cand.id, company_name="Prev", position_title="Dev")
    db_session.add(job)
    await db_session.flush()
    db_session.add(GeneratedResume(
        user_id=cand.id,
        job_id=job.id,
        tailored_content_json={"summary": "Python FastAPI Dev", "skills": ["Python", "FastAPI"], "experience": [], "projects": []},
    ))
    await db_session.commit()

    # Search candidates (matching & non-matching)
    s1 = await client.get("/api/v1/recruiter/candidates", params={"search": "Python"}, headers=rec_headers)
    assert s1.status_code == 200 and s1.json()["total"] == 1
    s2 = await client.get("/api/v1/recruiter/candidates", params={"search": "RustXYZ"}, headers=rec_headers)
    assert s2.status_code == 200 and s2.json()["total"] == 0

    # Set 0 credits -> 402
    rec = await db_session.scalar(select(User).where(User.email == "rec_cov@example.com"))
    rec.recruiter_credits = 0
    await db_session.commit()
    assert (await client.post(f"/api/v1/recruiter/candidates/{cand.id}/unlock-contact", headers=rec_headers)).status_code == 402

    # Grant 2 credits and unlock twice (idempotent)
    rec.recruiter_credits = 2
    await db_session.commit()

    u1 = await client.post(f"/api/v1/recruiter/candidates/{cand.id}/unlock-contact", headers=rec_headers)
    assert u1.status_code == 200 and u1.json()["credits_remaining"] == 1
    u2 = await client.post(f"/api/v1/recruiter/candidates/{cand.id}/unlock-contact", headers=rec_headers)
    assert u2.status_code == 200 and u2.json()["credits_remaining"] == 1

    # Invite candidate
    inv = await client.post(
        f"/api/v1/recruiter/candidates/{cand.id}/invite",
        json={"company_name": "RecruiterCo", "position_title": "Senior Python", "message": "Let's chat"},
        headers=rec_headers,
    )
    assert inv.status_code == 201 and inv.json()["status"] == "INVITED"


# ── 6. Payment Router (Create Order, Buy Credits, IPN & Confirm Return) ──────

@pytest.mark.asyncio
async def test_payment_momo_flows(client, db_session):
    await client.post(
        "/api/v1/auth/register",
        json={"email": "pay_rec@example.com", "password": "Password123!", "full_name": "Pay Recruiter", "role": "RECRUITER"},
    )
    login = await client.post(
        "/api/v1/auth/login",
        data={"username": "pay_rec@example.com", "password": "Password123!"},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    rec_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    mock_resp = MagicMock()
    mock_resp.raise_for_status = MagicMock()
    mock_resp.json.return_value = {"resultCode": 0, "payUrl": "https://test-payment.momo.vn/pay/123"}

    with patch("app.routers.payment.httpx.AsyncClient") as mock_client_cls:
        mock_client = MagicMock()
        mock_client.post = AsyncMock(return_value=mock_resp)
        mock_client.__aenter__ = AsyncMock(return_value=mock_client)
        mock_client.__aexit__ = AsyncMock(return_value=False)
        mock_client_cls.return_value = mock_client

        pro_resp = await client.post("/api/v1/payment/momo/create", headers=rec_headers)
        assert pro_resp.status_code == 200
        order_id = pro_resp.json()["order_id"]

        cred_resp = await client.post("/api/v1/payment/momo/buy-credits", headers=rec_headers)
        assert cred_resp.status_code == 200
        cred_order_id = cred_resp.json()["order_id"]

    # Confirm return with non-zero resultCode -> failed
    fail_ret = await client.post(
        "/api/v1/payment/momo/confirm-return",
        params={"order_id": order_id, "result_code": 1006},
        headers=rec_headers,
    )
    assert fail_ret.status_code == 200 and fail_ret.json()["status"] == "failed"

    # Valid MoMo IPN on credit pack order -> activates 10 credits
    from sqlalchemy import select
    sub = await db_session.scalar(select(Subscription).where(Subscription.momo_order_id == cred_order_id))
    ipn_fields = {
        "partnerCode": MOMO_PARTNER_CODE,
        "orderId": cred_order_id,
        "requestId": "req-123",
        "amount": sub.amount,
        "orderInfo": "Mua goi 10 recruiter credits Smart Job Tracker",
        "orderType": "momo_wallet",
        "transId": 998877,
        "resultCode": 0,
        "message": "Successful.",
        "payType": "qr",
        "responseTime": 1700000000000,
        "extraData": "",
    }
    raw_sig = (
        f"accessKey=F8BBA842ECF85&amount={ipn_fields['amount']}&extraData={ipn_fields['extraData']}"
        f"&message={ipn_fields['message']}&orderId={ipn_fields['orderId']}&orderInfo={ipn_fields['orderInfo']}"
        f"&orderType={ipn_fields['orderType']}&partnerCode={ipn_fields['partnerCode']}&payType={ipn_fields['payType']}"
        f"&requestId={ipn_fields['requestId']}&responseTime={ipn_fields['responseTime']}"
        f"&resultCode={ipn_fields['resultCode']}&transId={ipn_fields['transId']}"
    )
    ipn_fields["signature"] = _generate_momo_signature(raw_sig, MOMO_SECRET_KEY)

    ipn_resp = await client.post("/api/v1/payment/momo/ipn", json=ipn_fields)
    assert ipn_resp.status_code == 204

    # Confirm return now returns cached SUCCESS
    ok_ret = await client.post(
        "/api/v1/payment/momo/confirm-return",
        params={"order_id": cred_order_id, "result_code": 0},
        headers=rec_headers,
    )
    assert ok_ret.status_code == 200
    assert ok_ret.json()["status"] == "success"
    assert ok_ret.json()["credits"] >= 10

    # Invalid IPN signature -> 401
    bad_ipn = {**ipn_fields, "signature": "invalid-sig"}
    assert (await client.post("/api/v1/payment/momo/ipn", json=bad_ipn)).status_code == 401

    # Confirm-return via _query_momo_order for PRO_MONTHLY order
    with patch("app.routers.payment._query_momo_order", new=AsyncMock(return_value={
        "resultCode": 0, "amount": 99000, "transId": "tx-pro-1"
    })):
        # Create a fresh PRO order
        with patch("app.routers.payment.httpx.AsyncClient") as mock_client_cls2:
            mock_client2 = MagicMock()
            mock_client2.post = AsyncMock(return_value=mock_resp)
            mock_client2.__aenter__ = AsyncMock(return_value=mock_client2)
            mock_client2.__aexit__ = AsyncMock(return_value=False)
            mock_client_cls2.return_value = mock_client2
            pro2 = await client.post("/api/v1/payment/momo/create", headers=rec_headers)
            pro2_id = pro2.json()["order_id"]

        conf_pro = await client.post(
            "/api/v1/payment/momo/confirm-return",
            params={"order_id": pro2_id, "result_code": 0},
            headers=rec_headers,
        )
        assert conf_pro.status_code == 200
        assert conf_pro.json()["status"] == "success"
        assert conf_pro.json()["tier"] == "PRO"

    # Demo toggle endpoint
    demo_resp = await client.post("/api/v1/payment/upgrade-demo", headers=rec_headers)
    assert demo_resp.status_code == 200
    assert demo_resp.json()["tier"] == "FREE"
