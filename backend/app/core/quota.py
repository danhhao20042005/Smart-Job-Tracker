"""
quota.py – AI Quota Management & Paywall Enforcement.

Enforces:
- FREE tier accounts: Up to 5 AI operations per month.
- PRO tier accounts: Unlimited AI operations.
- HTTP 402 Payment Required returned when FREE quota is exhausted.
"""

from fastapi import Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import FREE_TIER_AI_LIMIT
from app.core.security import get_current_user
from app.database import get_db
from app.models import User, UserTier


async def require_ai_quota(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> User:
    """
    Dependency that enforces monthly AI quota limit for FREE accounts.
    Increments usage count upon successful authorization.
    PRO users bypass quota with unlimited access.
    """
    if current_user.tier == UserTier.PRO:
        return current_user

    # Free tier quota check
    if current_user.ai_usage_count >= FREE_TIER_AI_LIMIT:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail=(
                f"Bạn đã sử dụng hết hạn mức {FREE_TIER_AI_LIMIT} lượt AI miễn phí của tháng. "
                "Vui lòng nâng cấp gói PRO (99.000 VNĐ/tháng) qua Ví MoMo để tiếp tục sử dụng không giới hạn."
            ),
        )

    # Increment usage counter
    current_user.ai_usage_count += 1
    db.add(current_user)
    await db.commit()
    await db.refresh(current_user)
    return current_user
