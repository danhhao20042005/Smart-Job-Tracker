"""Week 7 API & WebSocket coverage: chat, notifications, Google Calendar, B2B credits, and Admin."""

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
import uuid

import pytest
from fastapi.testclient import TestClient
from httpx import AsyncClient

from app.core.config import CREDIT_PACK_PRICE_VND, MOMO_SECRET_KEY
from app.database import get_db
from app.main import app
from app.models import JobApplication, User
from app.routers import auth as auth_router
from app.routers import calendar as calendar_router
from app.routers import chat as chat_router
from app.routers import payment as payment_router
from app.routers import recruiter as recruiter_router
from app.services import google_calendar
from tests.conftest import TestSessionLocal, create_user_and_login


class FakePubSub:
    def __init__(self, broker: dict[str, list[str]]):
        self.broker = broker
        self.channels: list[str] = []

    async def subscribe(self, channel: str):
        self.channels.append(channel)
        self.broker.setdefault(channel, [])

    async def listen(self):
        yield {"type": "subscribe", "channel": self.channels[0]}
        yield {
            "type": "message",
            "channel": self.channels[0],
            "data": '{"type":"notification.test","notification":{"title":"Hi"}}',
        }

    async def unsubscribe(self, channel: str):
        if channel in self.channels:
            self.channels.remove(channel)

    async def aclose(self):
        return None


class FakeRealtimeRedis:
    def __init__(self):
        self.broker: dict[str, list[str]] = {}

    def pubsub(self):
        return FakePubSub(self.broker)


def _sign_momo(payload: dict) -> dict:
    signed = dict(payload)
    raw = payment_router._signed_fields(signed, payment_router.LEGACY_SIGNED_FIELDS)
    signed["signature"] = payment_router._generate_momo_signature(raw, MOMO_SECRET_KEY)
    return signed


async def _register_with_role(
    client: AsyncClient, email: str, role: str, full_name: str = "Role User"
) -> tuple[dict, dict]:
    reg = await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "password123", "full_name": full_name, "role": role},
    )
    assert reg.status_code == 201, reg.text
    login = await client.post(
        "/api/v1/auth/login",
        data={"username": email, "password": "password123"},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    assert login.status_code == 200, login.text
    data = login.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data


@pytest.mark.asyncio
async def test_chat_and_notifications_flow(client: AsyncClient, monkeypatch):
    published: list[tuple[str, dict]] = []

    async def fake_publish(user_id: str, event: dict):
        published.append((user_id, event))

    monkeypatch.setattr(recruiter_router.ws_manager, "publish", fake_publish)
    monkeypatch.setattr(chat_router.ws_manager, "publish", fake_publish)

    cand_headers = await create_user_and_login(client, email="chat_cand@test.com", full_name="Alice Candidate")
    enable = await client.patch(
        "/api/v1/notifications/settings",
        headers=cand_headers,
        json={"is_open_to_work": True, "phone_number": "+84901234567"},
    )
    assert enable.status_code == 200
    cand_id = enable.json()["id"]

    rec_headers, rec_login = await _register_with_role(
        client, email="chat_rec@test.com", role="RECRUITER", full_name="Bob Recruiter"
    )

    invite = await client.post(
        f"/api/v1/recruiter/candidates/{cand_id}/invite",
        headers=rec_headers,
        json={"company_name": "TechCorp", "position_title": "Python Lead", "message": "Join us"},
    )
    assert invite.status_code == 201
    assert any(uid == cand_id and ev["type"] == "invitation.created" for uid, ev in published)

    # Candidate checks notifications
    notifs = await client.get("/api/v1/notifications", headers=cand_headers)
    assert notifs.status_code == 200
    assert notifs.json()["unread_count"] == 1
    notif_id = notifs.json()["items"][0]["id"]

    mark_one = await client.patch(f"/api/v1/notifications/{notif_id}/read", headers=cand_headers)
    assert mark_one.status_code == 200 and mark_one.json()["is_read"] is True

    # Both list conversations and exchange messages
    cand_convs = await client.get("/api/v1/chat/conversations", headers=cand_headers)
    assert cand_convs.status_code == 200 and cand_convs.json()["total"] == 1
    conv_id = cand_convs.json()["items"][0]["id"]
    assert cand_convs.json()["items"][0]["participant_name"] == "Bob Recruiter"

    send_msg = await client.post(
        f"/api/v1/chat/conversations/{conv_id}/messages",
        headers=cand_headers,
        json={"content": "Hello recruiter, thanks for the invite!"},
    )
    assert send_msg.status_code == 201
    rec_id = rec_login["user"]["id"]
    assert any(uid == rec_id and ev["type"] == "message.created" for uid, ev in published)

    # Recruiter reads messages -> marks unread as read
    rec_convs = await client.get("/api/v1/chat/conversations", headers=rec_headers)
    assert rec_convs.json()["items"][0]["unread_count"] == 1

    msgs = await client.get(f"/api/v1/chat/conversations/{conv_id}/messages", headers=rec_headers)
    assert msgs.status_code == 200
    assert len(msgs.json()["items"]) == 1

    rec_convs_after = await client.get("/api/v1/chat/conversations", headers=rec_headers)
    assert rec_convs_after.json()["items"][0]["unread_count"] == 0

    read_all = await client.patch("/api/v1/notifications/read-all", headers=rec_headers)
    assert read_all.status_code == 204


@pytest.mark.asyncio
async def test_websocket_auth_ping_and_pubsub(client: AsyncClient, monkeypatch):
    headers = await create_user_and_login(client, email="ws_user@test.com")
    token = headers["Authorization"].split(" ", 1)[1]
    monkeypatch.setattr(chat_router, "get_redis_client", lambda: FakeRealtimeRedis())

    async def override_get_db():
        async with TestSessionLocal() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as sync_client:
            with sync_client.websocket_connect(f"/api/v1/ws/{token}") as ws:
                first_event = ws.receive_json()
                assert first_event["type"] == "notification.test"
                ws.send_text("ping")
                pong = ws.receive_json()
                assert pong == {"type": "pong"}
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_google_calendar_oauth_and_two_way_sync(client: AsyncClient, db_session, monkeypatch):
    headers = await create_user_and_login(client, email="gcal_user@test.com")
    me = await client.get("/api/v1/auth/me", headers=headers)
    user_id = uuid.UUID(me.json()["id"])

    # Initially disconnected
    st = await client.get("/api/v1/calendar/google/status", headers=headers)
    assert st.status_code == 200 and st.json()["connected"] is False

    # Auth URL generation
    monkeypatch.setattr(calendar_router, "GOOGLE_CLIENT_ID", "fake-client-id")
    monkeypatch.setattr(calendar_router, "GOOGLE_CLIENT_SECRET", "fake-client-secret")

    class FakeFlow:
        def __init__(self, state=None):
            self.state = state
            self.credentials = SimpleNamespace(refresh_token="fake-refresh-token")

        def authorization_url(self, **kwargs):
            return f"https://accounts.google.com/o/oauth2/auth?state={self.state}", self.state

        def fetch_token(self, code: str):
            assert code == "auth-code-123"

    monkeypatch.setattr(calendar_router, "create_oauth_flow", lambda state=None: FakeFlow(state=state))

    async def noop_sync_existing(uid):
        return None

    monkeypatch.setattr(calendar_router, "sync_existing_interviews", noop_sync_existing)

    auth_url_resp = await client.get("/api/v1/calendar/google/auth-url", headers=headers)
    assert auth_url_resp.status_code == 200
    state_param = auth_url_resp.json()["url"].split("state=")[1]

    cb = await client.get(
        f"/api/v1/calendar/google/callback?code=auth-code-123&state={state_param}",
        follow_redirects=False,
    )
    assert cb.status_code == 307
    assert "google=connected" in cb.headers["location"]

    st_after = await client.get("/api/v1/calendar/google/status", headers=headers)
    assert st_after.json()["connected"] is True

    # Two-way sync: create job with interview_date -> pushes to Google Calendar
    synced_events: list[str] = []

    def fake_sync_event(refresh_token, job):
        assert refresh_token == "fake-refresh-token"
        synced_events.append(job.position_title)
        return "gcal-event-1"

    monkeypatch.setattr(google_calendar, "_sync_event", fake_sync_event)

    interview_dt = datetime.now(timezone.utc) + timedelta(days=3)
    job_resp = await client.post(
        "/api/v1/jobs",
        headers=headers,
        json={
            "company_name": "CalCorp",
            "position_title": "Go Engineer",
            "interview_date": interview_dt.isoformat(),
        },
    )
    assert job_resp.status_code == 201
    assert "Go Engineer" in synced_events
    job_id = job_resp.json()["id"]

    # Pull changes from Google Calendar via POST /api/v1/calendar/google/sync
    new_dt = interview_dt + timedelta(hours=2)
    monkeypatch.setattr(
        google_calendar,
        "_pull_calendar_updates",
        lambda token, linked: {job_id: ("updated", new_dt)},
    )
    sync_resp = await client.post("/api/v1/calendar/google/sync", headers=headers)
    assert sync_resp.status_code == 200
    assert sync_resp.json()["pulled"] == 1

    updated_job = await db_session.get(JobApplication, job_id)
    assert updated_job is not None and updated_job.interview_date is not None

    # Disconnect revokes token
    revoked: list[str] = []

    async def fake_revoke(tok: str):
        revoked.append(tok)

    monkeypatch.setattr(calendar_router, "revoke_refresh_token", fake_revoke)
    del_resp = await client.delete("/api/v1/calendar/google/connection", headers=headers)
    assert del_resp.status_code == 204
    assert revoked == ["fake-refresh-token"]
    refreshed_user = await db_session.get(User, user_id)
    assert refreshed_user is not None and refreshed_user.google_refresh_token is None


@pytest.mark.asyncio
async def test_b2b_credits_unlock_and_momo_topup(client: AsyncClient):
    # Prepare 4 open candidates
    candidate_ids: list[str] = []
    for idx in range(4):
        c_headers = await create_user_and_login(client, email=f"b2b_cand_{idx}@test.com", full_name=f"Cand {idx}")
        res = await client.patch(
            "/api/v1/notifications/settings",
            headers=c_headers,
            json={"is_open_to_work": True, "phone_number": f"+849000000{idx}"},
        )
        candidate_ids.append(res.json()["id"])

    rec_headers, rec_login = await _register_with_role(
        client, email="b2b_recruiter@test.com", role="RECRUITER", full_name="HR Lead"
    )
    assert rec_login["user"]["recruiter_credits"] == 3

    # Unlock 1st candidate -> deducts 1 credit (2 remaining)
    u1 = await client.post(f"/api/v1/recruiter/candidates/{candidate_ids[0]}/unlock-contact", headers=rec_headers)
    assert u1.status_code == 200
    assert u1.json()["email"] == "b2b_cand_0@test.com"
    assert u1.json()["credits_remaining"] == 2

    # Unlock 1st candidate again -> idempotent, still 2 remaining
    u1_repeat = await client.post(
        f"/api/v1/recruiter/candidates/{candidate_ids[0]}/unlock-contact", headers=rec_headers
    )
    assert u1_repeat.status_code == 200 and u1_repeat.json()["credits_remaining"] == 2

    # Unlock 2nd & 3rd -> 0 remaining
    u2 = await client.post(f"/api/v1/recruiter/candidates/{candidate_ids[1]}/unlock-contact", headers=rec_headers)
    u3 = await client.post(f"/api/v1/recruiter/candidates/{candidate_ids[2]}/unlock-contact", headers=rec_headers)
    assert u2.json()["credits_remaining"] == 1
    assert u3.json()["credits_remaining"] == 0

    # Unlock 4th -> 402 Payment Required
    u4 = await client.post(f"/api/v1/recruiter/candidates/{candidate_ids[3]}/unlock-contact", headers=rec_headers)
    assert u4.status_code == 402

    # Buy 10-credit pack via MoMo + signed IPN
    buy = await client.post("/api/v1/payment/momo/buy-credits", headers=rec_headers)
    assert buy.status_code == 200
    order_id = buy.json()["order_id"]

    ipn_payload = _sign_momo({
        "partnerCode": "MOMO",
        "orderId": order_id,
        "requestId": order_id,
        "amount": CREDIT_PACK_PRICE_VND,
        "orderInfo": "10 credits",
        "transId": 555666,
        "resultCode": 0,
        "message": "Successful.",
    })
    ipn = await client.post("/api/v1/payment/momo/ipn", json=ipn_payload)
    assert ipn.status_code == 204

    me_rec = await client.get("/api/v1/auth/me", headers=rec_headers)
    assert me_rec.json()["recruiter_credits"] == 10

    # Now 4th unlock succeeds!
    u4_retry = await client.post(f"/api/v1/recruiter/candidates/{candidate_ids[3]}/unlock-contact", headers=rec_headers)
    assert u4_retry.status_code == 200 and u4_retry.json()["credits_remaining"] == 9


@pytest.mark.asyncio
async def test_admin_overview_users_and_payments(client: AsyncClient, monkeypatch):
    # Non-admin users cannot access /admin endpoints or register as ADMIN directly
    cand_headers = await create_user_and_login(client, email="normal_cand@test.com")
    assert (await client.get("/api/v1/admin/overview", headers=cand_headers)).status_code == 403

    direct_admin = await client.post("/api/v1/auth/register", json={
        "full_name": "Fake Admin", "email": "fake_admin@test.com", "password": "password123", "role": "ADMIN",
    })
    assert direct_admin.status_code == 403

    # Bootstrap admin via ADMIN_EMAILS
    monkeypatch.setattr(auth_router, "ADMIN_EMAILS", {"superadmin@test.com"})
    admin_headers, admin_login = await _register_with_role(
        client, email="superadmin@test.com", role="ADMIN", full_name="Super Admin"
    )
    admin_id = admin_login["user"]["id"]

    # Create a PRO subscription for revenue & conversion metrics
    buy = await client.post("/api/v1/payment/momo/create", headers=cand_headers)
    order_id = buy.json()["order_id"]
    await client.post("/api/v1/payment/momo/ipn", json=_sign_momo({
        "partnerCode": "MOMO",
        "orderId": order_id,
        "requestId": order_id,
        "amount": 99000,
        "orderInfo": "Pro",
        "transId": 777888,
        "resultCode": 0,
        "message": "Successful.",
    }))

    overview = await client.get("/api/v1/admin/overview", headers=admin_headers)
    assert overview.status_code == 200
    ov_data = overview.json()
    assert ov_data["total_users"] == 2
    assert ov_data["pro_users"] == 1
    assert ov_data["monthly_revenue_vnd"] == 99000
    assert len(ov_data["revenue_trend"]) == 6
    assert len(ov_data["user_growth"]) == 6

    users_resp = await client.get("/api/v1/admin/users?search=normal_cand", headers=admin_headers)
    assert users_resp.status_code == 200 and users_resp.json()["total"] == 1
    target_id = users_resp.json()["items"][0]["id"]

    # Cannot disable self
    self_disable = await client.patch(
        f"/api/v1/admin/users/{admin_id}", headers=admin_headers, json={"is_active": False}
    )
    assert self_disable.status_code == 400

    # Disable candidate account -> candidate gets 403 on /me and login
    disable_cand = await client.patch(
        f"/api/v1/admin/users/{target_id}", headers=admin_headers, json={"is_active": False}
    )
    assert disable_cand.status_code == 200 and disable_cand.json()["is_active"] is False
    assert (await client.get("/api/v1/auth/me", headers=cand_headers)).status_code == 403

    payments_resp = await client.get("/api/v1/admin/payments", headers=admin_headers)
    assert payments_resp.status_code == 200
    assert payments_resp.json()["total"] == 1
    assert payments_resp.json()["items"][0]["user_email"] == "normal_cand@test.com"
