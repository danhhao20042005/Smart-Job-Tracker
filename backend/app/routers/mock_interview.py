"""
mock_interview.py – AI Mock Interview Router.

Endpoints:
- POST /api/v1/ai/jobs/{job_id}/mock-interview/start
  Generates 5 tailored interview questions based on the candidate's CV and job requirements.
- POST /api/v1/ai/jobs/{job_id}/mock-interview/evaluate
  Analyzes user's text/voice responses and produces an in-depth performance evaluation.
"""

import logging
from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from app.core.config import UPLOAD_DIR
from app.core.quota import require_ai_quota
from app.core.security import get_current_user
from app.database import get_db
from app.models import Attachment, JobApplication, User
from app.schemas import (
    MockInterviewEvaluateRequest,
    MockInterviewEvaluationResponse,
    MockInterviewQuestion,
    MockInterviewStartResponse,
)
from app.services.ai_service import (
    evaluate_mock_interview,
    generate_mock_interview_questions,
)
from app.utils.file_parser import extract_text_from_file

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/ai/jobs", tags=["AI Mock Interview"])


async def _get_job_and_cv_optional(
    job_id: int,
    current_user: User,
    db: AsyncSession,
) -> tuple[JobApplication, str]:
    """Fetch job and extract CV text if attachment exists (optional)."""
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

    # Optional CV extraction
    att_result = await db.execute(
        select(Attachment)
        .where(Attachment.job_id == job_id)
        .order_by(Attachment.created_at.desc())
    )
    attachments = att_result.scalars().all()

    cv_text = ""
    for att in attachments:
        rel = att.file_url.lstrip("/")
        candidates = [
            Path(rel),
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

        extracted = extract_text_from_file(disk_path)
        if extracted and extracted.strip():
            cv_text = extracted
            break

    return job, cv_text


@router.post(
    "/{job_id}/mock-interview/start",
    response_model=MockInterviewStartResponse,
    summary="Bắt đầu phiên phỏng vấn thử: tạo 5 câu hỏi phỏng vấn chuẩn theo JD",
)
async def start_mock_interview(
    job_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_ai_quota),
):
    """
    Generate 5 tailored interview questions for this job application.
    Checks and deducts AI quota for FREE tier accounts.
    """
    job, cv_text = await _get_job_and_cv_optional(job_id, current_user, db)

    jd_text = job.notes or f"Vị trí: {job.position_title} tại {job.company_name}."

    try:
        raw_questions = await generate_mock_interview_questions(
            job_title=job.position_title,
            company_name=job.company_name,
            job_description=jd_text,
            cv_text=cv_text,
        )
    except Exception as exc:
        logger.error("Failed to generate mock interview questions: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Dịch vụ AI không khả dụng: {exc}",
        )

    questions: List[MockInterviewQuestion] = []
    for q in raw_questions:
        questions.append(
            MockInterviewQuestion(
                id=int(q.get("id", len(questions) + 1)),
                question=q.get("question", ""),
                category=q.get("category", "Kỹ thuật"),
                hint=q.get("hint"),
            )
        )

    return MockInterviewStartResponse(
        job_id=job.id,
        company_name=job.company_name,
        position_title=job.position_title,
        questions=questions,
    )


@router.post(
    "/{job_id}/mock-interview/evaluate",
    response_model=MockInterviewEvaluationResponse,
    summary="Chấm điểm và phân tích kết quả phỏng vấn thử",
)
async def evaluate_interview_session(
    job_id: int,
    body: MockInterviewEvaluateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Analyze user's answers and return in-depth score, strengths, improvements, and critique.
    """
    job, _ = await _get_job_and_cv_optional(job_id, current_user, db)

    if not body.answers:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vui lòng cung cấp ít nhất một câu trả lời để đánh giá.",
        )

    answers_dicts = [a.model_dump() for a in body.answers]

    try:
        eval_result = await evaluate_mock_interview(
            job_title=job.position_title,
            company_name=job.company_name,
            job_description=job.notes or "",
            answers=answers_dicts,
        )
    except Exception as exc:
        logger.error("Failed to evaluate mock interview: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Lỗi khi đánh giá câu trả lời: {exc}",
        )

    return MockInterviewEvaluationResponse(**eval_result)
