"""Privacy-preserving recruiter search and candidate invitations."""

import uuid
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import UPLOAD_DIR
from app.core.security import get_current_user
from app.database import get_db
from app.models import (
    Attachment,
    ContactUnlock,
    Conversation,
    GeneratedResume,
    JobApplication,
    JobStatus,
    Notification,
    User,
    UserRole,
)
from app.schemas import (
    CandidateListOut,
    CandidateOut,
    ContactUnlockOut,
    NotificationOut,
    RecruiterInviteOut,
    RecruiterInviteRequest,
)
from app.services.ai_service import _extract_skills_from_text
from app.utils.file_parser import extract_text_from_file
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api/v1/recruiter", tags=["Recruiter"])


def _require_recruiter(user: User) -> None:
    if user.role != UserRole.RECRUITER:
        raise HTTPException(status_code=403, detail="Recruiter account required.")


async def _resume_payload(user: User, db: AsyncSession) -> dict:
    result = await db.execute(
        select(GeneratedResume)
        .where(GeneratedResume.user_id == user.id)
        .order_by(GeneratedResume.created_at.desc())
        .limit(1)
    )
    saved = result.scalars().first()
    if saved:
        return saved.tailored_content_json

    attachments = await db.scalars(
        select(Attachment).join(JobApplication).where(JobApplication.user_id == user.id)
        .order_by(Attachment.created_at.desc())
    )
    for attachment in attachments:
        filename = Path(attachment.file_url).name
        candidates = [
            Path(UPLOAD_DIR) / str(attachment.job_id) / filename,
            Path("backend") / UPLOAD_DIR / str(attachment.job_id) / filename,
        ]
        for path in candidates:
            text = extract_text_from_file(str(path))
            if text:
                return {"skills": _extract_skills_from_text(text), "summary": "", "experience": [], "projects": []}
    return {}


@router.get("/candidates", response_model=CandidateListOut)
async def search_candidates(
    search: Optional[str] = Query(default=None, max_length=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_recruiter(current_user)
    candidates = (await db.scalars(
        select(User).where(User.is_open_to_work.is_(True), User.is_active.is_(True), User.role == UserRole.CANDIDATE)
        .order_by(User.updated_at.desc())
    )).all()
    matches = []
    for candidate in candidates:
        content = await _resume_payload(candidate, db)
        skills = content.get("skills") or []
        experience = content.get("experience") or []
        projects = content.get("projects") or []
        searchable_parts = [candidate.full_name, content.get("summary", ""), *map(str, skills)]
        searchable_parts.extend(
            f"{item.get('role', '')} {item.get('company', '')}"
            for item in experience if isinstance(item, dict)
        )
        searchable_parts.extend(
            f"{item.get('name', '')} {item.get('description', '')}"
            for item in projects if isinstance(item, dict)
        )
        searchable = " ".join(searchable_parts)
        if search and search.casefold() not in searchable.casefold():
            continue
        matches.append(CandidateOut(
            candidate_id=candidate.id,
            display_name=f"Candidate • {str(candidate.id)[:8]}",
            headline=(content.get("summary") or "")[:180] or None,
            skills=skills,
            match_score=content.get("match_score"),
            experience=experience,
            projects=projects,
        ))
    return CandidateListOut(items=matches, total=len(matches))


@router.post("/candidates/{candidate_id}/invite", response_model=RecruiterInviteOut, status_code=201)
async def invite_candidate(
    candidate_id: uuid.UUID,
    body: RecruiterInviteRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_recruiter(current_user)
    candidate = await db.scalar(
        select(User).where(
            User.id == candidate_id,
            User.role == UserRole.CANDIDATE,
            User.is_open_to_work.is_(True),
            User.is_active.is_(True),
        )
    )
    if not candidate:
        raise HTTPException(status_code=404, detail="Open candidate not found.")
    notes = f"Interview invitation from {current_user.full_name}.\n{body.message or ''}".strip()
    job = JobApplication(
        user_id=candidate.id,
        company_name=body.company_name,
        position_title=body.position_title,
        status=JobStatus.INVITED,
        notes=notes,
    )
    db.add(job)
    await db.flush()
    conversation = Conversation(
        recruiter_id=current_user.id,
        candidate_id=candidate.id,
        job_id=job.id,
    )
    notification = Notification(
        user_id=candidate.id,
        title="Bạn có lời mời phỏng vấn mới",
        message=f"{current_user.full_name} mời bạn trao đổi về vị trí {body.position_title}.",
        type="INVITATION",
    )
    db.add_all([conversation, notification])
    await db.commit()
    await db.refresh(job)
    await db.refresh(conversation)
    await db.refresh(notification)
    await ws_manager.publish(str(candidate.id), {
        "type": "invitation.created",
        "conversation_id": str(conversation.id),
        "notification": NotificationOut.model_validate(notification).model_dump(mode="json"),
    })
    return RecruiterInviteOut(job_id=job.id, candidate_id=candidate.id, status=job.status)


@router.post("/candidates/{candidate_id}/unlock-contact", response_model=ContactUnlockOut)
async def unlock_candidate_contact(
    candidate_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_recruiter(current_user)
    candidate = await db.scalar(select(User).where(
        User.id == candidate_id,
        User.role == UserRole.CANDIDATE,
        User.is_open_to_work.is_(True),
        User.is_active.is_(True),
    ))
    if not candidate:
        raise HTTPException(status_code=404, detail="Open candidate not found.")

    recruiter = await db.scalar(
        select(User).where(User.id == current_user.id).with_for_update()
    )
    existing = await db.scalar(select(ContactUnlock).where(
        ContactUnlock.recruiter_id == current_user.id,
        ContactUnlock.candidate_id == candidate.id,
    ))
    if not existing:
        if not recruiter or recruiter.recruiter_credits < 1:
            raise HTTPException(status_code=402, detail="No recruiter credits left. Buy a 10-credit pack to continue.")
        recruiter.recruiter_credits -= 1
        db.add(ContactUnlock(recruiter_id=recruiter.id, candidate_id=candidate.id))
        await db.commit()
        await db.refresh(recruiter)
    else:
        # The row lock serializes concurrent unlock attempts by this recruiter.
        pass

    credits_remaining = await db.scalar(
        select(User.recruiter_credits).where(User.id == current_user.id)
    )

    return ContactUnlockOut(
        candidate_id=candidate.id,
        email=candidate.email,
        phone_number=candidate.phone_number,
        credits_remaining=credits_remaining if credits_remaining is not None else current_user.recruiter_credits,
    )
