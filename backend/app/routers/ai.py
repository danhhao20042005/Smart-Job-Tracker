"""
AI Router – Gemini-powered endpoints for Smart Job Tracker.

Endpoints:
  POST /api/v1/ai/jobs/{job_id}/match-score    – Analyse CV vs JD fit
  POST /api/v1/ai/jobs/{job_id}/cover-letter   – Generate personalised Cover Letter
"""

import logging
from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from app.core.config import UPLOAD_DIR
from app.core.security import get_current_user
from app.database import get_db
from app.models import Attachment, JobApplication, User
from app.schemas import (
    AIMatchScoreRequest,
    AIMatchScoreResponse,
    AICoverLetterRequest,
    AICoverLetterResponse,
)
from app.services.ai_service import analyze_job_fit, generate_cover_letter
from app.utils.file_parser import extract_text_from_file

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/ai", tags=["AI Features"])


# ── Helper ──────────────────────────────────────────────────────────────────

async def _get_job_and_cv_text(
    job_id: int,
    current_user: User,
    db: AsyncSession,
) -> tuple[JobApplication, str]:
    """Fetch the job (checking ownership) and extract text from its latest attachment."""
    # Verify job ownership
    result = await db.execute(
        select(JobApplication).where(
            JobApplication.id == job_id,
            JobApplication.user_id == current_user.id,
        )
    )
    job = result.scalars().first()
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy hồ sơ công việc.",
        )

    # Fetch attachments (latest first)
    att_result = await db.execute(
        select(Attachment)
        .where(Attachment.job_id == job_id)
        .order_by(Attachment.created_at.desc())
    )
    attachments: List[Attachment] = list(att_result.scalars().all())

    if not attachments:
        raise HTTPException(
            status_code=422,
            detail="Không có file CV đính kèm. Vui lòng tải lên CV trước khi sử dụng tính năng AI.",
        )

    # Try each attachment until we extract text successfully
    cv_text: str | None = None
    for att in attachments:
        rel = att.file_url.lstrip("/")          # e.g. "uploads/attachments/3/uuid.pdf"

        # Check candidate locations to support running from root or backend/ directory
        candidates = [
            Path(rel),
            Path("backend") / rel,
            Path(__file__).resolve().parent.parent.parent / rel,
            Path(UPLOAD_DIR) / str(job_id) / Path(rel).name,
            Path("backend") / UPLOAD_DIR / str(job_id) / Path(rel).name,
        ]
        disk_path = None
        for cand in candidates:
            if cand.is_file():
                disk_path = str(cand)
                break
        if not disk_path:
            disk_path = str(Path(rel))

        cv_text = extract_text_from_file(disk_path)
        if cv_text and cv_text.strip():
            break

    if not cv_text or not cv_text.strip():
        raise HTTPException(
            status_code=422,
            detail="Không thể đọc nội dung CV. Vui lòng tải lên file PDF hoặc DOCX hợp lệ.",
        )

    return job, cv_text


# ── Endpoints ────────────────────────────────────────────────────────────────

@router.post(
    "/jobs/{job_id}/match-score",
    response_model=AIMatchScoreResponse,
    summary="Phân tích độ phù hợp của CV với mô tả công việc (Gemini AI)",
)
async def get_match_score(
    job_id: int,
    body: AIMatchScoreRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Extract CV text from the latest attachment of the job application,
    then call Gemini to score the fit against the provided job description.
    """
    job, cv_text = await _get_job_and_cv_text(job_id, current_user, db)

    try:
        result = await analyze_job_fit(cv_text=cv_text, job_description=body.job_description)
    except Exception as exc:
        logger.error("AI match score analysis failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Dịch vụ AI không khả dụng: {exc}",
        )

    return AIMatchScoreResponse(**result)


@router.post(
    "/jobs/{job_id}/cover-letter",
    response_model=AICoverLetterResponse,
    summary="Tạo Cover Letter bằng AI dựa trên CV và thông tin công việc",
)
async def get_cover_letter(
    job_id: int,
    body: AICoverLetterRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Extract CV text from the latest attachment, then call Gemini
    to generate a professional, customised cover letter.
    """
    job, cv_text = await _get_job_and_cv_text(job_id, current_user, db)

    # Prefer overrides from request body; fall back to stored job data
    company = body.company_name or job.company_name
    position = body.position_title or job.position_title

    try:
        letter = await generate_cover_letter(
            cv_text=cv_text,
            company_name=company,
            position_title=position,
        )
    except Exception as exc:
        logger.error("AI cover letter generation failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Dịch vụ AI không khả dụng: {exc}",
        )

    return AICoverLetterResponse(cover_letter=letter)
