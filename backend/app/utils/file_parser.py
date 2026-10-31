"""
file_parser.py – Extract raw text from PDF, DOCX, DOC, and text attachments.

Uses:
  - pypdf  → for .pdf files
  - python-docx → for .docx files
  - utf-8 / errors="ignore" fallback for text-based documents
"""

import logging
from pathlib import Path
from typing import Optional

logger = logging.getLogger(__name__)


def extract_text_from_file(file_path: str) -> Optional[str]:
    """
    Extract all text from a PDF, DOCX, or text file.

    Args:
        file_path: Absolute or relative path to the file on disk.

    Returns:
        Extracted text as a string, or None if extraction fails / file is empty.
    """
    path = Path(file_path)
    suffix = path.suffix.lower()

    if not path.is_file():
        logger.warning("File does not exist: %s", file_path)
        return None

    extracted: Optional[str] = None

    if suffix == ".pdf":
        try:
            extracted = _extract_pdf(path)
        except Exception as exc:
            logger.warning("pypdf extraction failed for %s: %s. Trying text fallback.", path, exc)
    elif suffix in (".docx", ".doc"):
        try:
            extracted = _extract_docx(path)
        except Exception as exc:
            logger.warning("docx extraction failed for %s: %s. Trying text fallback.", path, exc)

    # If successfully extracted non-empty text, return it
    if extracted and extracted.strip():
        return extracted.strip()

    # Fallback: attempt to read file as plain text (handles .txt, .md, and raw text files)
    try:
        with open(path, "r", encoding="utf-8", errors="ignore") as f:
            raw = f.read()
            if raw and raw.strip():
                return raw.strip()
    except Exception as exc:
        logger.error("Failed to read file as text: %s - %s", path, exc)

    return None


def _extract_pdf(path: Path) -> str:
    """Extract text from a PDF file using pypdf."""
    from pypdf import PdfReader  # type: ignore

    reader = PdfReader(str(path))
    pages: list[str] = []
    for page in reader.pages:
        text = page.extract_text()
        if text:
            pages.append(text)
    return "\n".join(pages)


def _extract_docx(path: Path) -> str:
    """Extract text from a DOCX file using python-docx."""
    import docx  # type: ignore

    doc = docx.Document(str(path))
    paragraphs: list[str] = [para.text for para in doc.paragraphs if para.text.strip()]
    return "\n".join(paragraphs)
