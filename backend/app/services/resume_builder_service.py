"""Create ATS-focused resume content tailored to one job description."""

import asyncio
import json
import logging
import re

import google.generativeai as genai  # type: ignore

from app.services.ai_service import (
    _CANDIDATE_MODELS,
    _extract_skills_from_text,
    _get_api_key,
    _get_model,
)

logger = logging.getLogger(__name__)

_SECTION_HEADERS = {
    "profile", "skills", "technical skills", "education", "projects", "personal projects",
    "experience", "work experience", "employment", "about me", "about", "summary",
    "objective", "career objective", "contact", "contact info", "personal info",
    "languages", "soft skills", "certifications", "awards", "activities", "references",
    "curriculum vitae", "resume", "cv", "học vấn", "kinh nghiệm", "kinh nghiệm làm việc",
    "dự án", "kỹ năng", "giới thiệu", "mục tiêu nghề nghiệp", "thông tin liên hệ",
}

_EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
_PHONE_RE = re.compile(r"(?:\+?84|0)(?:[\s.-]?\d){8,10}\b")
_DATE_RANGE_RE = re.compile(
    r"((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|\d{1,2}/)?\s*20\d{2}\s*[-–]\s*"
    r"(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|\d{1,2}/)?\s*20\d{2}|now|present|hiện tại))",
    re.IGNORECASE,
)
_LOCATION_HINTS = (
    "ha noi", "hà nội", "hanoi", "ho chi minh", "hồ chí minh", "hcm", "da nang", "đà nẵng",
    "district", "quận", "huyện", "tp.", "city", "vietnam", "việt nam", "can tho", "hai phong",
)
_ROLE_TITLE_HINTS = (
    "intern", "engineer", "developer", "designer", "analyst", "manager", "tester", "qa",
    "fullstack", "full-stack", "frontend", "front-end", "backend", "back-end", "devops",
    "data", "software", "mobile", "lập trình", "kỹ sư", "thực tập",
)


def _decode_json(text: str) -> dict:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", cleaned, flags=re.IGNORECASE)
    data = json.loads(cleaned)
    required = {"summary", "experience", "projects", "skills"}
    if not isinstance(data, dict) or not required.issubset(data):
        raise ValueError("Gemini returned an incomplete resume structure")
    return data


def _is_section_header(line: str) -> bool:
    normalized = re.sub(r"[:\-\s]+$", "", line.strip()).lower()
    return normalized in _SECTION_HEADERS


def _extract_personal_info(lines: list[str], raw_text: str) -> dict[str, str]:
    email_match = _EMAIL_RE.search(raw_text)
    phone_match = _PHONE_RE.search(raw_text)
    email = email_match.group(0) if email_match else ""
    phone = phone_match.group(0).strip() if phone_match else ""

    location = ""
    for line in lines:
        low = line.lower()
        if any(h in low for h in _LOCATION_HINTS) and len(line) <= 90 and "university" not in low:
            if not _EMAIL_RE.search(line) and "http" not in low:
                location = line.strip("•- ")
                break

    name = ""
    # Priority 1: a clean 2-4 word name line immediately followed by a role/title line
    for i in range(len(lines) - 1):
        cand = lines[i].strip()
        nxt = lines[i + 1].strip().lower()
        if (
            2 <= len(cand.split()) <= 5
            and len(cand) <= 45
            and not _is_section_header(cand)
            and not _EMAIL_RE.search(cand)
            and not _PHONE_RE.search(cand)
            and not any(ch.isdigit() for ch in cand)
            and ":" not in cand
            and any(h in nxt for h in _ROLE_TITLE_HINTS)
        ):
            name = cand
            break

    # Priority 2: earliest clean name-like line (Title Case, 2-4 words, no punctuation/digits)
    if not name:
        for line in lines[:25]:
            cand = line.strip()
            words = cand.split()
            if (
                2 <= len(words) <= 4
                and len(cand) <= 40
                and not _is_section_header(cand)
                and not _EMAIL_RE.search(cand)
                and not _PHONE_RE.search(cand)
                and not any(ch.isdigit() for ch in cand)
                and ":" not in cand
                and not cand.startswith(("•", "-", "*"))
                and all(w[0].isupper() for w in words if w.isalpha())
                and not any(h in cand.lower() for h in _LOCATION_HINTS)
            ):
                name = cand
                break

    return {"name": name, "email": email, "phone": phone, "location": location}


def _extract_extended_skills(cv_text: str) -> list[str]:
    found = list(_extract_skills_from_text(cv_text))
    extra_patterns = [
        "ReactJS", "React", "Next.js", "Vite", "TailwindCSS", "Tailwind CSS", "Shadcn",
        "Express", "Node.js", "NodeJS", "TypeScript", "JavaScript", "Python", "FastAPI",
        "Django", "Flask", "Spring Boot", "Java", "C#", ".NET", "Go", "Rust", "SQL",
        "PostgreSQL", "MySQL", "MongoDB", "Mongoose", "Redis", "Docker", "Kubernetes",
        "AWS", "GCP", "Azure", "Linux", "Ubuntu", "Git", "GitHub", "RESTful API",
        "GraphQL", "HTML", "CSS", "Figma", "Machine Learning", "CI/CD", "Playwright",
    ]
    seen = {s.lower() for s in found}
    for skill in extra_patterns:
        pattern = rf"(?<![a-zA-Z0-9]){re.escape(skill)}(?![a-zA-Z0-9])"
        if re.search(pattern, cv_text, re.IGNORECASE) and skill.lower() not in seen:
            found.append(skill)
            seen.add(skill.lower())

    # Capture comma-separated items after "Key Technologies:" / "Front-End:" / "Back-End:" / "UI/UX:"
    # including 1 wrapped continuation line if the line ends with a comma
    raw_lines = [ln.strip() for ln in cv_text.splitlines() if ln.strip()]
    for i, line in enumerate(raw_lines):
        m = re.search(
            r"(?:Key\s*Technologies|Front-?End|Back-?End|UI/UX|Database|Programming\s*Languages)\s*:\s*(.+)$",
            line,
            re.IGNORECASE,
        )
        if m:
            chunk = m.group(1)
            if chunk.endswith(",") and i + 1 < len(raw_lines):
                chunk = f"{chunk} {raw_lines[i + 1]}"
            for item in re.split(r"[,;/]", chunk):
                clean = item.strip(" •-.")
                if 2 <= len(clean) <= 30 and clean.lower() not in seen:
                    found.append(clean)
                    seen.add(clean.lower())
    return found[:20]


def _extract_about_summary(lines: list[str]) -> str:
    summary_headers = {
        "about me", "about", "summary", "objective",
        "career objective", "giới thiệu", "mục tiêu nghề nghiệp",
    }
    stop_prefixes = ("user function:", "backend function:", "key technologies:", "github:", "responsibilities:")
    for idx, line in enumerate(lines):
        if re.sub(r"[:\-\s]+$", "", line.strip()).lower() in summary_headers:
            collected: list[str] = []
            for nxt in lines[idx + 1:]:
                low = nxt.lower()
                if _is_section_header(nxt) or low.startswith(stop_prefixes) or _DATE_RANGE_RE.search(nxt):
                    break
                collected.append(nxt.strip())
                if len(" ".join(collected)) >= 650:
                    break
            if collected:
                return re.sub(r"\s+", " ", " ".join(collected)).strip()
    return ""


def _extract_projects(lines: list[str]) -> list[dict]:
    projects: list[dict] = []
    # Find lines with "Project Name   2024 - now" that are not Education/University lines
    edu_words = ("computer science", "university", "college", "bachelor", "master", "học vấn", "đại học", "school")
    tech_lists: list[list[str]] = []
    github_links: list[str] = []

    for idx, line in enumerate(lines):
        tm = re.search(r"Key\s*Technologies\s*:\s*(.+)$", line, re.IGNORECASE)
        if tm:
            chunk = tm.group(1)
            if chunk.endswith(",") and idx + 1 < len(lines):
                chunk = f"{chunk} {lines[idx + 1]}"
            techs = [t.strip(" •-.") for t in re.split(r"[,;/]", chunk) if t.strip(" •-.")]
            tech_lists.append(techs)
        gm = re.search(r"https?://github\.com/\S+", line, re.IGNORECASE)
        if gm:
            github_links.append(gm.group(0))

    used_indices: set[int] = set()
    for idx, line in enumerate(lines):
        dm = _DATE_RANGE_RE.search(line)
        if not dm:
            continue
        title = line[:dm.start()].strip(" -–•|")
        low_title = title.lower()
        if not title or len(title) > 80 or any(w in low_title for w in edu_words) or _is_section_header(title):
            continue
        used_indices.add(idx)

        desc_parts: list[str] = []
        techs: list[str] = []
        for nxt in lines[idx + 1: idx + 8]:
            if _is_section_header(nxt) or _DATE_RANGE_RE.search(nxt):
                break
            tm = re.search(r"Key\s*Technologies\s*:\s*(.+)$", nxt, re.IGNORECASE)
            if tm:
                techs = [t.strip(" •-.") for t in re.split(r"[,;/]", tm.group(1)) if t.strip(" •-.")]
                continue
            desc_parts.append(nxt.strip())

        # Pair extracted tech list / GitHub URL when 2-column PDF splits them
        proj_idx = len(projects)
        if not techs and proj_idx < len(tech_lists):
            techs = tech_lists[proj_idx]
        if proj_idx < len(github_links) and github_links[proj_idx] not in " ".join(desc_parts):
            desc_parts.append(f"GitHub: {github_links[proj_idx]}")

        projects.append({
            "name": f"{title} ({dm.group(1).strip()})",
            "description": re.sub(r"\s+", " ", " ".join(desc_parts)).strip()
            or f"Designed and developed {title}.",
            "technologies": techs[:10],
        })

    return projects[:5]


def _extract_experience_or_education(lines: list[str], raw_text: str) -> list[dict]:
    entries: list[dict] = []

    # 1. Try explicit Experience section
    exp_headers = {"experience", "work experience", "employment", "kinh nghiệm", "kinh nghiệm làm việc"}
    for idx, line in enumerate(lines):
        if re.sub(r"[:\-\s]+$", "", line.strip()).lower() in exp_headers:
            bullets: list[str] = []
            role = ""
            company = ""
            dates = ""
            for nxt in lines[idx + 1: idx + 15]:
                if _is_section_header(nxt):
                    break
                dm = _DATE_RANGE_RE.search(nxt)
                if dm and not role:
                    dates = dm.group(1).strip()
                    role = nxt[:dm.start()].strip(" -–|")
                elif not company and len(nxt) <= 80 and not nxt.startswith(("•", "-")):
                    company = nxt
                else:
                    bullets.append(nxt.lstrip("•-* "))
            if role or bullets:
                entries.append({
                    "role": role or "Software Developer",
                    "company": company,
                    "dates": dates,
                    "bullets": bullets[:6],
                })
            break

    # 2. Extract Education block cleanly (especially helpful for students/interns)
    edu_headers = {"education", "học vấn"}
    for idx, line in enumerate(lines):
        if re.sub(r"[:\-\s]+$", "", line.strip()).lower() in edu_headers:
            major = ""
            school = ""
            dates = ""
            extras: list[str] = []
            for nxt in lines[idx + 1: idx + 8]:
                if _is_section_header(nxt):
                    break
                if any(h in nxt.lower() for h in _ROLE_TITLE_HINTS) and len(nxt.split()) <= 5:
                    break
                dm = _DATE_RANGE_RE.search(nxt)
                if dm and not major:
                    dates = dm.group(1).strip()
                    major = nxt[:dm.start()].strip(" -–|")
                elif "university" in nxt.lower() or "đại học" in nxt.lower() or "vietnam national" in nxt.lower():
                    school = f"{school} {nxt}".strip(" -")
                elif nxt.lower().startswith(("languages:", "gpa:", "toefl", "ielts")):
                    extras.append(nxt.strip())
            if major or school:
                bullets = [f"Chuyên ngành / Major: {major.title()}"] if major else []
                bullets.extend(extras)
                entries.append({
                    "role": f"Education — {major.title()}" if major else "Education",
                    "company": school,
                    "dates": dates,
                    "bullets": bullets,
                })
            break

    # 3. Also pull Responsibilities / Backend / User Function bullets (joining wrapped lines)
    if len(entries) <= 1:
        func_bullets: list[str] = []
        prefix_re = re.compile(r"^(?:Responsibilities|Backend Function|User Function)\s*:", re.IGNORECASE)
        stop_re = re.compile(r"^(?:Key Technologies|GitHub)\s*:", re.IGNORECASE)
        for idx, line in enumerate(lines):
            if prefix_re.match(line):
                merged = line.strip()
                if idx + 1 < len(lines):
                    nxt = lines[idx + 1].strip()
                    if (
                        nxt
                        and not prefix_re.match(nxt)
                        and not stop_re.match(nxt)
                        and not _is_section_header(nxt)
                        and not _DATE_RANGE_RE.search(nxt)
                    ):
                        merged = f"{merged} {nxt}"
                func_bullets.append(re.sub(r"\s+", " ", merged))
        if func_bullets:
            entries.insert(0, {
                "role": "Full-Stack / Software Engineering Intern (Project Experience)",
                "company": "Personal & Academic Projects",
                "dates": "2024 - Present",
                "bullets": func_bullets[:5],
            })

    return entries


def _compute_match_score(cv_skills: list[str], jd_skills: list[str], cv_text: str, jd_text: str) -> int:
    cv_set = {s.lower() for s in cv_skills}
    jd_set = {s.lower() for s in jd_skills}
    if jd_set:
        matched = len(cv_set & jd_set)
        ratio = matched / len(jd_set)
        return max(48, min(95, int(round(52 + ratio * 42))))
    # Word-overlap fallback when JD has general text
    jd_tokens = {w for w in re.findall(r"[a-zA-Z0-9+#.]{3,}", jd_text.lower())}
    cv_tokens = {w for w in re.findall(r"[a-zA-Z0-9+#.]{3,}", cv_text.lower())}
    if not jd_tokens:
        return 72
    overlap = len(jd_tokens & cv_tokens) / max(len(jd_tokens), 1)
    return max(50, min(92, int(round(55 + overlap * 40))))


def _fallback_resume(cv_text: str, job_description: str) -> dict:
    """Parse real CV structure and tailor priority & summary to the JD when Gemini is unavailable."""
    lines = [line.strip() for line in cv_text.splitlines() if line.strip()]
    personal_info = _extract_personal_info(lines, cv_text)
    cv_skills = _extract_extended_skills(cv_text)
    jd_skills = _extract_extended_skills(job_description)

    jd_lower = {s.lower() for s in jd_skills}
    matched_skills = [s for s in cv_skills if s.lower() in jd_lower]
    other_skills = [s for s in cv_skills if s.lower() not in jd_lower]
    ordered_skills = matched_skills + other_skills

    raw_summary = _extract_about_summary(lines)
    top_highlight = ", ".join((matched_skills or ordered_skills)[:6])
    if raw_summary:
        summary = raw_summary
        if matched_skills:
            summary = f"{raw_summary} Trọng tâm kỹ năng phù hợp JD: {', '.join(matched_skills[:6])}."
    else:
        summary = (
            f"Ứng viên có nền tảng thực tế về {top_highlight or 'phát triển phần mềm'}, "
            "được tối ưu hóa nội dung tập trung vào các kỹ năng trọng yếu của vị trí tuyển dụng."
        )

    projects = _extract_projects(lines)
    experience = _extract_experience_or_education(lines, cv_text)
    score = _compute_match_score(cv_skills, jd_skills, cv_text, job_description)

    return {
        "personal_info": personal_info,
        "summary": summary,
        "experience": experience,
        "projects": projects,
        "skills": ordered_skills,
        "match_score": score,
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

    last_error: Exception | None = None
    for model_name in _CANDIDATE_MODELS:
        try:
            response = _get_model(json_output=True, model_name=model_name).generate_content(prompt)
            return _decode_json(response.text)
        except Exception as exc:
            last_error = exc
            err_msg = str(exc)
            # Fail fast on invalid/unsupported API key instead of retrying 7 models
            if any(
                token in err_msg
                for token in ("API key not valid", "UNAUTHENTICATED", "ACCESS_TOKEN_TYPE_UNSUPPORTED")
            ):
                break
            continue

    raise last_error or RuntimeError("No Gemini model succeeded")


async def tailor_resume(cv_text: str, job_description: str) -> dict:
    """Run the synchronous Gemini client outside the async event loop."""
    try:
        return await asyncio.to_thread(_generate, cv_text, job_description)
    except Exception as exc:
        logger.warning("Gemini resume tailoring unavailable (%s); using structured CV parser fallback", exc)
        return _fallback_resume(cv_text, job_description)
