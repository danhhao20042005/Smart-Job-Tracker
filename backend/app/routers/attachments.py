"""
Attachments router – CV / document file upload for job applications.

Endpoints:
  POST   /api/v1/jobs/{job_id}/attachments         – Upload a file
  GET    /api/v1/jobs/{job_id}/attachments         – List attachments
  DELETE /api/v1/jobs/{job_id}/attachments/{att_id} – Delete file + DB record
"""

import os
import uuid
import shutil
from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from app.core.config import UPLOAD_DIR, MAX_FILE_SIZE, ALLOWED_EXTENSIONS
from app.core.security import get_current_user
from app.database import get_db
from app.models import Attachment, JobApplication, User
from app.schemas import AttachmentOut

router = APIRouter(prefix="/api/v1/jobs", tags=["Attachments"])

# Ensure upload directory exists at startup
Path(UPLOAD_DIR).mkdir(parents=True, exist_ok=True)


async def _get_job_or_404(job_id: int, current_user: User, db: AsyncSession) -> JobApplication:
    result = await db.execute(
        select(JobApplication).where(
            JobApplication.id == job_id,
            JobApplication.user_id == current_user.id,
        )
    )
    job = result.scalars().first()
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy hồ sơ công việc.")
    return job


@router.post(
    "/{job_id}/attachments",
    response_model=AttachmentOut,
    status_code=status.HTTP_201_CREATED,
    summary="Upload an attachment (CV / document) to a job application",
)
async def upload_attachment(
    job_id: int,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Ownership check
    await _get_job_or_404(job_id, current_user, db)

    # Validate extension
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Loại file không được hỗ trợ. Chỉ chấp nhận: {', '.join(ALLOWED_EXTENSIONS)}",
        )

    # Read content and validate size
    content = await file.read()
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File vượt quá giới hạn 5 MB.",
        )

    # Persist file to disk with a UUID-based name to avoid collisions
    file_id = uuid.uuid4()
    safe_name = f"{file_id}{suffix}"
    job_dir = Path(UPLOAD_DIR) / str(job_id)
    job_dir.mkdir(parents=True, exist_ok=True)
    dest_path = job_dir / safe_name

    with open(dest_path, "wb") as f:
        f.write(content)

    # Relative URL that Nginx / static mount will serve
    file_url = f"/uploads/attachments/{job_id}/{safe_name}"

    attachment = Attachment(
        id=file_id,
        job_id=job_id,
        filename=file.filename or safe_name,
        file_url=file_url,
        file_type=suffix.lstrip("."),
        file_size=len(content),
    )
    db.add(attachment)
    await db.commit()
    await db.refresh(attachment)
    return attachment


@router.get(
    "/{job_id}/attachments",
    response_model=List[AttachmentOut],
    summary="List all attachments for a job application",
)
async def list_attachments(
    job_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _get_job_or_404(job_id, current_user, db)

    result = await db.execute(
        select(Attachment)
        .where(Attachment.job_id == job_id)
        .order_by(Attachment.created_at.desc())
    )
    return result.scalars().all()


@router.delete(
    "/{job_id}/attachments/{attachment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete an attachment (removes file from disk and DB)",
)
async def delete_attachment(
    job_id: int,
    attachment_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Verify job ownership first
    await _get_job_or_404(job_id, current_user, db)

    result = await db.execute(
        select(Attachment).where(
            Attachment.id == attachment_id,
            Attachment.job_id == job_id,
        )
    )
    attachment = result.scalars().first()
    if not attachment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy file đính kèm.")

    # Remove from disk
    disk_path = Path(UPLOAD_DIR) / str(job_id) / Path(attachment.file_url).name
    if disk_path.exists():
        disk_path.unlink(missing_ok=True)

    await db.delete(attachment)
    await db.commit()
    return None
