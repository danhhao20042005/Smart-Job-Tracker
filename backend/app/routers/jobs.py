import math
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy import func, or_

from app.database import get_db
from app.models import JobApplication, User, JobStatus
from app.schemas import JobCreate, JobUpdate, JobOut, JobPaginatedResponse
from app.core.security import get_current_user
from app.services.email import send_interview_reminder_email
from app.services.google_calendar import delete_job_event, sync_job_interview

router = APIRouter(prefix="/api/v1/jobs", tags=["Job Applications"])


# 1. Tạo mới Job Application
@router.post("", response_model=JobOut, status_code=status.HTTP_201_CREATED)
async def create_job(
    job_in: JobCreate,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    new_job = JobApplication(**job_in.model_dump(), user_id=current_user.id)
    db.add(new_job)
    await db.commit()
    await db.refresh(new_job)
    await sync_job_interview(db, current_user, new_job)

    if new_job.interview_date:
        background_tasks.add_task(
            send_interview_reminder_email,
            recipient_email=current_user.email,
            recipient_name=current_user.full_name,
            company_name=new_job.company_name,
            position_title=new_job.position_title,
            interview_date=new_job.interview_date,
        )

    return new_job


# 2. Lấy danh sách Jobs của user hiện tại
@router.get("", response_model=JobPaginatedResponse)
async def get_my_jobs(
    search: Optional[str] = Query(None, description="Tìm kiếm theo công ty hoặc vị trí"),
    status: Optional[JobStatus] = Query(None, description="Lọc theo trạng thái ứng tuyển"),
    page: int = Query(1, ge=1, description="Số trang (bắt đầu từ 1)"),
    limit: int = Query(10, ge=1, le=100, description="Số lượng item trên mỗi trang"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Base Query chỉ lấy job của User hiện tại
    query = select(JobApplication).where(JobApplication.user_id == current_user.id)

    # 1. Lọc theo trạng thái (nếu có)
    if status:
        query = query.where(JobApplication.status == status)

    # 2. Tìm kiếm theo từ khóa trong company_name hoặc position_title (không phân biệt hoa/thường)
    if search:
        search_pattern = f"%{search}%"
        query = query.where(
            or_(
                JobApplication.company_name.ilike(search_pattern),
                JobApplication.position_title.ilike(search_pattern)
            )
        )

    # 3. Tính tổng số bản ghi thỏa điều kiện
    count_query = select(func.count()).select_from(query.subquery())
    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0

    # 4. Sắp xếp mới nhất lên đầu và Phân trang (Offset & Limit)
    offset = (page - 1) * limit
    query = query.order_by(JobApplication.created_at.desc()).offset(offset).limit(limit)

    result = await db.execute(query)
    jobs = result.scalars().all()

    total_pages = math.ceil(total / limit) if total > 0 else 1

    return JobPaginatedResponse(
        items=jobs,
        total=total,
        page=page,
        limit=limit,
        total_pages=total_pages
    )


# 3. Xem chi tiết 1 Job
@router.get("/{job_id}", response_model=JobOut)
async def get_job_detail(
    job_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    result = await db.execute(
        select(JobApplication).where(
            JobApplication.id == job_id,
            JobApplication.user_id == current_user.id
        )
    )
    job = result.scalars().first()
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy hồ sơ công việc.")
    return job


# 4. Cập nhật Job
@router.put("/{job_id}", response_model=JobOut)
async def update_job(
    job_id: int,
    job_in: JobUpdate,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    result = await db.execute(
        select(JobApplication).where(
            JobApplication.id == job_id,
            JobApplication.user_id == current_user.id
        )
    )
    job = result.scalars().first()
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy hồ sơ công việc.")

    prev_interview_date = job.interview_date
    update_data = job_in.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(job, key, value)

    await db.commit()
    await db.refresh(job)
    await sync_job_interview(db, current_user, job)

    # Fire email reminder if interview_date was newly set or changed
    new_interview_date = job.interview_date
    if new_interview_date and new_interview_date != prev_interview_date:
        background_tasks.add_task(
            send_interview_reminder_email,
            recipient_email=current_user.email,
            recipient_name=current_user.full_name,
            company_name=job.company_name,
            position_title=job.position_title,
            interview_date=new_interview_date,
        )

    return job


# 5. Xóa Job
@router.delete("/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_job(
    job_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    result = await db.execute(
        select(JobApplication).where(
            JobApplication.id == job_id,
            JobApplication.user_id == current_user.id
        )
    )
    job = result.scalars().first()
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy hồ sơ công việc.",
        )

    await delete_job_event(current_user, job)
    await db.delete(job)
    await db.commit()
    return None