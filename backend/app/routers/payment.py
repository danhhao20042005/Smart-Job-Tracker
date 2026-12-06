"""MoMo payments, recruiter credit packs, and AI quota endpoints."""

import base64
import hashlib
import hmac
import json
import logging
import uuid
from typing import Any

import httpx
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import (
    CREDIT_PACK_PRICE_VND,
    FREE_TIER_AI_LIMIT,
    MOMO_ACCESS_KEY,
    MOMO_ENDPOINT,
    MOMO_NOTIFY_URL,
    MOMO_PARTNER_CODE,
    MOMO_QUERY_ENDPOINT,
    MOMO_RETURN_URL,
    MOMO_SECRET_KEY,
    PRO_PRICE_VND,
)
from app.core.security import get_current_user
from app.database import get_db
from app.models import Subscription, User, UserRole, UserTier
from app.schemas import MoMoCreatePaymentResponse, MoMoIPNPayload, QuotaStatusResponse

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/payment", tags=["Payment & Monetization"])
SIGNED_FIELDS = (
    "accessKey", "amount", "callbackToken", "extraData", "message", "orderId",
    "orderInfo", "orderType", "partnerClientId", "partnerCode", "payType",
    "requestId", "responseTime", "resultCode", "transId",
)
LEGACY_SIGNED_FIELDS = tuple(field for field in SIGNED_FIELDS if field not in ("callbackToken", "partnerClientId"))


def _generate_momo_signature(raw_data: str, secret_key: str) -> str:
    return hmac.new(secret_key.encode(), raw_data.encode(), hashlib.sha256).hexdigest()


def _signed_fields(data: dict[str, Any], fields: tuple[str, ...] = SIGNED_FIELDS) -> str:
    def value(field: str) -> Any:
        if field == "accessKey":
            return MOMO_ACCESS_KEY
        if field == "partnerClientId":
            return data.get("partnerClientId", data.get("partnerClientid"))
        return data.get(field)

    return "&".join(
        f"{field}={'' if value(field) is None else value(field)}"
        for field in fields
    )


def _valid_momo_signature(data: dict[str, Any]) -> bool:
    signature = data.get("signature")
    if not signature:
        return False
    candidates = (
        _generate_momo_signature(_signed_fields(data), MOMO_SECRET_KEY),
        _generate_momo_signature(_signed_fields(data, LEGACY_SIGNED_FIELDS), MOMO_SECRET_KEY),
    )
    return any(hmac.compare_digest(str(signature), expected) for expected in candidates)


async def _create_momo_order(
    current_user: User,
    db: AsyncSession,
    *,
    plan: str,
    amount: int,
    order_info: str,
) -> MoMoCreatePaymentResponse:
    order_id = f"SJT_{uuid.uuid4().hex[:12].upper()}"
    request_id = order_id
    extra_data = base64.b64encode(json.dumps({
        "user_id": str(current_user.id), "plan": plan,
    }).encode()).decode()
    request_type = "captureWallet"
    raw = (
        f"accessKey={MOMO_ACCESS_KEY}&amount={amount}&extraData={extra_data}"
        f"&ipnUrl={MOMO_NOTIFY_URL}&orderId={order_id}&orderInfo={order_info}"
        f"&partnerCode={MOMO_PARTNER_CODE}&redirectUrl={MOMO_RETURN_URL}"
        f"&requestId={request_id}&requestType={request_type}"
    )
    payload = {
        "partnerCode": MOMO_PARTNER_CODE,
        "partnerName": "Smart Job Tracker",
        "storeId": "SmartJobTrackerStore",
        "requestId": request_id,
        "amount": amount,
        "orderId": order_id,
        "orderInfo": order_info,
        "redirectUrl": MOMO_RETURN_URL,
        "ipnUrl": MOMO_NOTIFY_URL,
        "lang": "vi",
        "extraData": extra_data,
        "requestType": request_type,
        "signature": _generate_momo_signature(raw, MOMO_SECRET_KEY),
    }
    db.add(Subscription(
        user_id=current_user.id,
        momo_order_id=order_id,
        amount=amount,
        status="PENDING",
        plan=plan,
    ))
    await db.commit()
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(MOMO_ENDPOINT, json=payload)
            response.raise_for_status()
            result = response.json()
        if result.get("resultCode") == 0 and result.get("payUrl"):
            return MoMoCreatePaymentResponse(
                order_id=order_id,
                pay_url=result["payUrl"],
                qr_code_url=result.get("qrCodeUrl"),
                deeplink=result.get("deeplink"),
                message="MoMo payment created.",
            )
        logger.warning("MoMo rejected payment initialization: %s", result)
    except Exception:
        logger.exception("MoMo payment initialization failed for %s", order_id)
    return MoMoCreatePaymentResponse(
        order_id=order_id,
        pay_url=f"{MOMO_RETURN_URL}?orderId={order_id}&resultCode=1&message=Payment+initialization+failed",
        message="Could not initialize MoMo payment.",
    )


async def _activate_subscription(
    db: AsyncSession, sub: Subscription, trans_id: str | None = None
) -> None:
    if sub.status == "SUCCESS":
        return
    user = await db.scalar(select(User).where(User.id == sub.user_id).with_for_update())
    if not user:
        raise HTTPException(status_code=404, detail="Payment owner not found.")
    sub.status = "SUCCESS"
    sub.momo_trans_id = trans_id or sub.momo_trans_id
    if sub.plan == "CREDIT_PACK_10":
        user.recruiter_credits += 10
    else:
        user.tier = UserTier.PRO
    await db.commit()


async def _query_momo_order(order_id: str) -> dict[str, Any] | None:
    request_id = uuid.uuid4().hex
    raw = (
        f"accessKey={MOMO_ACCESS_KEY}&orderId={order_id}"
        f"&partnerCode={MOMO_PARTNER_CODE}&requestId={request_id}"
    )
    payload = {
        "partnerCode": MOMO_PARTNER_CODE,
        "requestId": request_id,
        "orderId": order_id,
        "lang": "vi",
        "signature": _generate_momo_signature(raw, MOMO_SECRET_KEY),
    }
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.post(MOMO_QUERY_ENDPOINT, json=payload)
            response.raise_for_status()
            result = response.json()
        return result if _valid_momo_signature(result) else None
    except Exception:
        logger.exception("MoMo order query failed for %s", order_id)
        return None


@router.post("/momo/create", response_model=MoMoCreatePaymentResponse)
async def create_momo_payment(
    current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    return await _create_momo_order(
        current_user, db, plan="PRO_MONTHLY", amount=PRO_PRICE_VND,
        order_info="Nang cap goi PRO Smart Job Tracker",
    )


@router.post("/momo/buy-credits", response_model=MoMoCreatePaymentResponse)
async def buy_recruiter_credits(
    current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    if current_user.role != UserRole.RECRUITER:
        raise HTTPException(status_code=403, detail="Recruiter account required.")
    return await _create_momo_order(
        current_user, db, plan="CREDIT_PACK_10", amount=CREDIT_PACK_PRICE_VND,
        order_info="Mua goi 10 recruiter credits Smart Job Tracker",
    )


@router.post("/momo/ipn", status_code=status.HTTP_204_NO_CONTENT)
async def momo_ipn_webhook(payload: MoMoIPNPayload, db: AsyncSession = Depends(get_db)):
    data = payload.model_dump()
    if not _valid_momo_signature(data):
        raise HTTPException(status_code=401, detail="Invalid MoMo signature.")
    sub = await db.scalar(
        select(Subscription).where(Subscription.momo_order_id == payload.orderId).with_for_update()
    )
    if not sub:
        logger.error("MoMo callback for unknown order %s", payload.orderId)
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    if payload.amount != sub.amount or (payload.partnerCode and payload.partnerCode != MOMO_PARTNER_CODE):
        raise HTTPException(status_code=400, detail="Payment does not match the stored order.")
    if payload.resultCode == 0:
        await _activate_subscription(db, sub, str(payload.transId or payload.requestId or ""))
    elif sub.status == "PENDING":
        sub.status = "FAILED"
        await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/momo/confirm-return")
async def confirm_return_payment(
    order_id: str,
    result_code: int = 0,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    sub = await db.scalar(select(Subscription).where(
        Subscription.momo_order_id == order_id,
        Subscription.user_id == current_user.id,
    ))
    if not sub:
        raise HTTPException(status_code=404, detail="Payment order not found.")
    if sub.status == "SUCCESS":
        return {
            "status": "success", "tier": current_user.tier.value,
            "credits": current_user.recruiter_credits,
            "plan": sub.plan,
            "message": "Payment confirmed.",
        }
    if result_code != 0:
        if sub.status == "PENDING":
            sub.status = "FAILED"
            await db.commit()
        return {
            "status": "failed",
            "tier": current_user.tier.value,
            "plan": sub.plan,
            "message": "Payment was not completed.",
        }

    # Return URL parameters can be forged; ask MoMo and verify its signed response.
    result = await _query_momo_order(order_id)
    if result and result.get("resultCode") == 0 and result.get("amount") == sub.amount:
        await _activate_subscription(db, sub, str(result.get("transId") or ""))
        await db.refresh(current_user)
        return {
            "status": "success", "tier": current_user.tier.value,
            "credits": current_user.recruiter_credits,
            "plan": sub.plan,
            "message": "Payment confirmed.",
        }
    return {
        "status": "pending", "tier": current_user.tier.value,
        "credits": current_user.recruiter_credits,
        "plan": sub.plan,
        "message": "Waiting for MoMo to confirm the payment.",
    }


@router.get("/quota", response_model=QuotaStatusResponse)
async def get_user_quota(current_user: User = Depends(get_current_user)):
    if current_user.tier == UserTier.PRO:
        return QuotaStatusResponse(
            tier=current_user.tier, ai_usage_count=current_user.ai_usage_count,
            ai_limit=999999, remaining=999999, is_unlimited=True,
        )
    limit = FREE_TIER_AI_LIMIT
    remaining = max(0, limit - current_user.ai_usage_count)
    return QuotaStatusResponse(
        tier=current_user.tier, ai_usage_count=current_user.ai_usage_count,
        ai_limit=limit, remaining=remaining, is_unlimited=False,
    )


@router.post("/upgrade-demo")
async def upgrade_demo_pro(
    current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    new_tier = UserTier.PRO if current_user.tier == UserTier.FREE else UserTier.FREE
    current_user.tier = new_tier
    if new_tier == UserTier.FREE:
        current_user.ai_usage_count = 0
    await db.commit()
    await db.refresh(current_user)
    return {"message": f"Switched to {new_tier.value}.", "tier": new_tier.value}
