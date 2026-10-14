from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy import func, case

from app.database import get_db
from app.models import JobApplication, User, JobStatus
from app.schemas import AnalyticsOverviewResponse, JobOut
from app.core.security import get_current_user

router = APIRouter(prefix="/api/v1/analytics", tags=["Analytics"])


@router.get("/overview", response_model=AnalyticsOverviewResponse)
async def get_analytics_overview(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Lấy tổng quan thống kê dashboard cho user hiện tại:
    - total_applications: Tổng số đơn ứng tuyển
    - status_counts: Số lượng đơn theo từng trạng thái
    - interview_rate: Tỷ lệ phỏng vấn (INTERVIEWING + OFFERED) / total, xử lý chia 0
    - recent_applications: 5 đơn ứng tuyển gần nhất
    """

    # --- 1. Tổng số đơn ứng tuyển ---
    total_result = await db.execute(
        select(func.count(JobApplication.id))
        .where(JobApplication.user_id == current_user.id)
    )
    total_applications = total_result.scalar() or 0

    # --- 2. Đếm số lượng theo từng trạng thái ---
    status_result = await db.execute(
        select(JobApplication.status, func.count(JobApplication.id))
        .where(JobApplication.user_id == current_user.id)
        .group_by(JobApplication.status)
    )
    # Khởi tạo tất cả status = 0, sau đó cập nhật từ kết quả query
    status_counts: dict[str, int] = {s.value: 0 for s in JobStatus}
    for status_value, count in status_result.all():
        status_counts[status_value.value if hasattr(status_value, 'value') else status_value] = count

    # --- 3. Tỷ lệ phỏng vấn (interview_rate) ---
    # = (INTERVIEWING + OFFERED) / total_applications
    interview_count = status_counts.get(JobStatus.INTERVIEWING.value, 0) + \
                      status_counts.get(JobStatus.OFFERED.value, 0)
    interview_rate = round(interview_count / total_applications, 4) if total_applications > 0 else 0.0

    # --- 4. Top 5 đơn gần nhất ---
    recent_result = await db.execute(
        select(JobApplication)
        .where(JobApplication.user_id == current_user.id)
        .order_by(JobApplication.created_at.desc())
        .limit(5)
    )
    recent_applications = recent_result.scalars().all()

    return AnalyticsOverviewResponse(
        total_applications=total_applications,
        status_counts=status_counts,
        interview_rate=interview_rate,
        recent_applications=recent_applications,
    )
