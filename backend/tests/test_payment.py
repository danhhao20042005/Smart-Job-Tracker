"""
test_payment.py – Integration tests for MoMo Payment & AI Quota Paywall.
"""

import pytest
from httpx import AsyncClient
from tests.conftest import create_user_and_login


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

    # 2. Simulate MoMo IPN callback
    ipn_payload = {
        "partnerCode": "MOMO",
        "orderId": order_id,
        "requestId": order_id,
        "amount": 99000,
        "orderInfo": "Nang cap Pro",
        "transId": 123456789,
        "resultCode": 0,
        "message": "Successful.",
    }
    ipn_resp = await client.post("/api/v1/payment/momo/ipn", json=ipn_payload)
    assert ipn_resp.status_code == 204

    # 3. Check upgraded quota
    quota_resp = await client.get("/api/v1/payment/quota", headers=headers)
    assert quota_resp.status_code == 200
    assert quota_resp.json()["tier"] == "PRO"
    assert quota_resp.json()["is_unlimited"] is True


@pytest.mark.asyncio
async def test_momo_confirm_return(client: AsyncClient):
    headers = await create_user_and_login(client, email="return_user@test.com")

    create_resp = await client.post("/api/v1/payment/momo/create", headers=headers)
    order_id = create_resp.json()["order_id"]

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
