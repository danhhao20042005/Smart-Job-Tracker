"""
test_payment.py – Integration tests for MoMo Payment & AI Quota Paywall.
"""

import pytest
from httpx import AsyncClient
from app.core.config import MOMO_SECRET_KEY
from app.routers import payment as payment_router
from tests.conftest import create_user_and_login


def _sign_ipn(payload: dict) -> dict:
    signed = dict(payload)
    raw = payment_router._signed_fields(signed, payment_router.LEGACY_SIGNED_FIELDS)
    signed["signature"] = payment_router._generate_momo_signature(raw, MOMO_SECRET_KEY)
    return signed


@pytest.mark.asyncio
async def test_get_quota_initial(client: AsyncClient):
    headers = await create_user_and_login(client, email="quota_user@test.com")

    resp = await client.get("/api/v1/payment/quota", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["tier"] == "FREE"
    assert data["ai_limit"] == 5
    assert data["remaining"] == 5
    assert data["is_unlimited"] is False


@pytest.mark.asyncio
async def test_create_momo_payment(client: AsyncClient):
    headers = await create_user_and_login(client, email="momo_pay@test.com")

    resp = await client.post("/api/v1/payment/momo/create", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "order_id" in data
    assert "pay_url" in data
    assert data["order_id"].startswith("SJT_")


@pytest.mark.asyncio
async def test_momo_ipn_success(client: AsyncClient):
    headers = await create_user_and_login(client, email="ipn_user@test.com")

    # 1. Create order
    create_resp = await client.post("/api/v1/payment/momo/create", headers=headers)
    assert create_resp.status_code == 200
    order_id = create_resp.json()["order_id"]

    # 2. Unsigned/invalid IPN callback should be rejected
    bad_ipn = {
        "partnerCode": "MOMO",
        "orderId": order_id,
        "requestId": order_id,
        "amount": 99000,
        "orderInfo": "Nang cap Pro",
        "transId": 123456789,
        "resultCode": 0,
        "message": "Successful.",
    }
    bad_resp = await client.post("/api/v1/payment/momo/ipn", json=bad_ipn)
    assert bad_resp.status_code == 401

    # 3. Simulate validly signed MoMo IPN callback
    ipn_payload = _sign_ipn(bad_ipn)
    ipn_resp = await client.post("/api/v1/payment/momo/ipn", json=ipn_payload)
    assert ipn_resp.status_code == 204

    # 4. Check upgraded quota
    quota_resp = await client.get("/api/v1/payment/quota", headers=headers)
    assert quota_resp.status_code == 200
    assert quota_resp.json()["tier"] == "PRO"
    assert quota_resp.json()["is_unlimited"] is True


@pytest.mark.asyncio
async def test_momo_confirm_return(client: AsyncClient, monkeypatch):
    headers = await create_user_and_login(client, email="return_user@test.com")

    create_resp = await client.post("/api/v1/payment/momo/create", headers=headers)
    order_id = create_resp.json()["order_id"]

    async def fake_query_momo(oid: str):
        assert oid == order_id
        return {"resultCode": 0, "amount": 99000, "transId": 987654321}

    monkeypatch.setattr(payment_router, "_query_momo_order", fake_query_momo)

    confirm_resp = await client.post(
        f"/api/v1/payment/momo/confirm-return?order_id={order_id}&result_code=0",
        headers=headers,
    )
    assert confirm_resp.status_code == 200
    assert confirm_resp.json()["status"] == "success"
    assert confirm_resp.json()["tier"] == "PRO"


@pytest.mark.asyncio
async def test_demo_upgrade_toggle(client: AsyncClient):
    headers = await create_user_and_login(client, email="demo_user@test.com")

    # Toggle to PRO
    r1 = await client.post("/api/v1/payment/upgrade-demo", headers=headers)
    assert r1.status_code == 200
    assert r1.json()["tier"] == "PRO"

    # Toggle back to FREE
    r2 = await client.post("/api/v1/payment/upgrade-demo", headers=headers)
    assert r2.status_code == 200
    assert r2.json()["tier"] == "FREE"
