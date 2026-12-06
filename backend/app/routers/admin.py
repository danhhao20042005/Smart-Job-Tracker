"""Super admin analytics, account management, and payment history."""

import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.database import get_db
from app.models import Subscription, User, UserRole, UserTier
from app.schemas import (
    AdminMonthMetric,
    AdminOverviewOut,
    AdminPaymentOut,
    AdminPaymentsOut,
    AdminUserOut,
    AdminUserUpdate,
    AdminUsersOut,
)

router = APIRouter(prefix="/api/v1/admin", tags=["Admin"])


async def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Admin account required.")
    return current_user


def _month_start(year: int, month: int) -> datetime:
    return datetime(year, month, 1, tzinfo=timezone.utc)


def _month_key(date: datetime) -> str:
    return f"{date.year:04d}-{date.month:02d}"


def _recent_months(count: int = 6) -> list[datetime]:
    now = datetime.now(timezone.utc)
    year, month = now.year, now.month
    months = []
    for _ in range(count):
        months.append(_month_start(year, month))
        month -= 1
        if month == 0:
            month, year = 12, year - 1
    return list(reversed(months))


@router.get("/overview", response_model=AdminOverviewOut)
async def overview(
    db: AsyncSession = Depends(get_db), current_user: User = Depends(require_admin)
):
    users = list((await db.scalars(select(User))).all())
    subscriptions = list((await db.scalars(
        select(Subscription).where(Subscription.status == "SUCCESS")
    )).all())
    months = _recent_months()
    revenue_totals: dict[str, int] = {_month_key(month): 0 for month in months}
    user_totals: dict[str, int] = {_month_key(month): 0 for month in months}
    for subscription in subscriptions:
        created = subscription.created_at
        if created and created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        key = _month_key(created) if created else ""
        if key in revenue_totals:
            revenue_totals[key] += subscription.amount
    for user in users:
        created = user.created_at
        if created and created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        key = _month_key(created) if created else ""
        if key in user_totals:
            user_totals[key] += 1
    now = datetime.now(timezone.utc)

    def _as_utc(dt: datetime) -> datetime:
        return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt

    current_month_revenue = sum(
        sub.amount for sub in subscriptions
        if sub.created_at
        and _as_utc(sub.created_at).year == now.year
        and _as_utc(sub.created_at).month == now.month
    )
    candidate_count = sum(user.role == UserRole.CANDIDATE for user in users)
    recruiter_count = sum(user.role == UserRole.RECRUITER for user in users)
    pro_count = sum(user.tier == UserTier.PRO for user in users)
    return AdminOverviewOut(
        total_users=len(users),
        candidates=candidate_count,
        recruiters=recruiter_count,
        pro_users=pro_count,
        pro_conversion_rate=round(pro_count * 100 / len(users), 2) if users else 0,
        monthly_revenue_vnd=current_month_revenue,
        gemini_ai_calls=sum(user.ai_usage_count for user in users),
        revenue_trend=[AdminMonthMetric(month=key, value=value) for key, value in revenue_totals.items()],
        user_growth=[AdminMonthMetric(month=key, value=value) for key, value in user_totals.items()],
    )


@router.get("/users", response_model=AdminUsersOut)
async def list_users(
    search: Optional[str] = Query(default=None, max_length=100),
    role: Optional[UserRole] = None,
    tier: Optional[UserTier] = None,
    is_active: Optional[bool] = None,
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=25, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    query = select(User)
    if search:
        query = query.where(or_(User.email.ilike(f"%{search}%"), User.full_name.ilike(f"%{search}%")))
    if role:
        query = query.where(User.role == role)
    if tier:
        query = query.where(User.tier == tier)
    if is_active is not None:
        query = query.where(User.is_active.is_(is_active))
    total = await db.scalar(select(func.count()).select_from(query.subquery())) or 0
    users = list((await db.scalars(
        query.order_by(User.created_at.desc()).offset((page - 1) * limit).limit(limit)
    )).all())
    return AdminUsersOut(
        items=[AdminUserOut.model_validate(user) for user in users],
        total=total,
        page=page,
        limit=limit,
    )


@router.patch("/users/{user_id}", response_model=AdminUserOut)
async def update_user(
    user_id: uuid.UUID,
    body: AdminUserUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    user = await db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    changes = body.model_dump(exclude_unset=True)
    if user.id == current_user.id and (
        changes.get("is_active") is False or changes.get("role", UserRole.ADMIN) != UserRole.ADMIN
    ):
        raise HTTPException(status_code=400, detail="You cannot disable or demote your own admin account.")
    for field, value in changes.items():
        setattr(user, field, value)
    await db.commit()
    await db.refresh(user)
    return user


@router.get("/payments", response_model=AdminPaymentsOut)
async def list_payments(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=25, ge=1, le=100),
    status: Optional[str] = Query(default=None, max_length=30),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    query = select(Subscription, User.email).join(User, User.id == Subscription.user_id)
    if status:
        query = query.where(Subscription.status == status.upper())
    total = await db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = (await db.execute(
        query.order_by(Subscription.created_at.desc()).offset((page - 1) * limit).limit(limit)
    )).all()
    items = [AdminPaymentOut(
        id=sub.id,
        user_id=sub.user_id,
        user_email=email,
        momo_order_id=sub.momo_order_id,
        momo_trans_id=sub.momo_trans_id,
        amount=sub.amount,
        status=sub.status,
        plan=sub.plan,
        created_at=sub.created_at,
    ) for sub, email in rows]
    return AdminPaymentsOut(items=items, total=total, page=page, limit=limit)
