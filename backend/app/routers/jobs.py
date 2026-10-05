from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from app.database import get_db
from app.models import JobApplication, User
from app.schemas import JobCreate, JobUpdate, JobOut
from app.core.security import get_current_user

router = APIRouter(prefix="/api/v1/jobs", tags=["Job Applications"])


# 1. Tạo mới Job Application
@router.post("", response_model=JobOut, status_code=status.HTTP_201_CREATED)
async def create_job(
    job_in: JobCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    new_job = JobApplication(**job_in.model_dump(), user_id=current_user.id)
    db.add(new_job)
    await db.commit()
    await db.refresh(new_job)
    return new_job


# 2. Lấy danh sách Jobs của user hiện tại
@router.get("", response_model=List[JobOut])
async def get_my_jobs(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    result = await db.execute(
        select(JobApplication).where(JobApplication.user_id == current_user.id)
    )
    return result.scalars().all()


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

    update_data = job_in.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(job, key, value)

    await db.commit()
    await db.refresh(job)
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
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy hồ sơ công việc.")

    await db.delete(job)
    await db.commit()
    return None