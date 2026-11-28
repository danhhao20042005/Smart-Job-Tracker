"""Create ATS-focused resume content tailored to one job description."""

import asyncio
import json
import logging
import re

import google.generativeai as genai  # type: ignore

from app.services.ai_service import _get_api_key, _get_model, _extract_skills_from_text

logger = logging.getLogger(__name__)


def _decode_json(text: str) -> dict:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", cleaned, flags=re.IGNORECASE)
    data = json.loads(cleaned)
    required = {"summary", "experience", "projects", "skills"}
    if not isinstance(data, dict) or not required.issubset(data):
        raise ValueError("Gemini returned an incomplete resume structure")
    return data


def _fallback_resume(cv_text: str, job_description: str) -> dict:
    """Provide editable structured content if the Gemini API is unavailable."""
    lines = [line.strip() for line in cv_text.splitlines() if line.strip()]
    skills = _extract_skills_from_text(cv_text)
    wanted = _extract_skills_from_text(job_description)
    ordered_skills = list(dict.fromkeys([s for s in wanted if s in skills] + skills))
    return {
        "personal_info": {"name": lines[0][:100] if lines else "", "email": "", "phone": "", "location": ""},
        "summary": "Professional profile tailored to the target role, highlighting relevant experience in "
        + (", ".join(ordered_skills[:5]) or "the candidate's areas of expertise") + ".",
        "experience": [{"role": "", "company": "", "dates": "", "bullets": lines[:6]}] if lines else [],
        "projects": [],
        "skills": ordered_skills,
        "match_score": None,
    }


def _generate(cv_text: str, job_description: str) -> dict:
    api_key = _get_api_key()
    if not api_key:
        return _fallback_resume(cv_text, job_description)

    genai.configure(api_key=api_key)
    prompt = f"""You are an expert resume writer and ATS specialist. Tailor the candidate resume to the job description.
Return ONLY valid JSON with keys personal_info (object with name,email,phone,location), summary (string),
experience (array of objects with role,company,dates,bullets array), projects (array of objects with
name,description,technologies array), skills (array of strings), match_score (integer 0-100).
Preserve factual information from the source. Never invent employers, dates, education, metrics, contact data,
or skills. You may improve wording and prioritize relevant details. Use keywords from the JD only when supported
by the source. Omit unsupported facts. Keep summary concise and bullet points achievement oriented.

SOURCE RESUME:\n{cv_text[:12000]}

JOB DESCRIPTION:\n{job_description[:8000]}"""

    response = _get_model(json_output=True, model_name="gemini-1.5-flash").generate_content(prompt)
    return _decode_json(response.text)


async def tailor_resume(cv_text: str, job_description: str) -> dict:
    """Run the synchronous Gemini client outside the async event loop."""
    try:
        return await asyncio.to_thread(_generate, cv_text, job_description)
    except Exception:
        logger.exception("Gemini resume tailoring failed; using the editable fallback")
        return _fallback_resume(cv_text, job_description)
