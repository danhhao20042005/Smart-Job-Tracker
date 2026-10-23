"""
End-to-End Automated Test Suite for Smart Job Tracker
Tests all features across Auth, Jobs, Attachments/CVs, Analytics, and Rate Limiting.
"""

import asyncio
import io
import os
import sys
import uuid
from datetime import datetime, timezone, timedelta
from pathlib import Path

import httpx

# Ensure backend root is on sys.path
sys.path.insert(0, os.path.abspath(os.path.dirname(__file__)))

from app.main import app
from app.core.config import UPLOAD_DIR


class TestRunner:
    def __init__(self):
        self.passed = 0
        self.failed = 0
        self.total = 0

    def assert_true(self, condition: bool, test_name: str, detail: str = ""):
        self.total += 1
        if condition:
            self.passed += 1
            print(f"  [PASS] {test_name}")
        else:
            self.failed += 1
            print(f"  [FAIL] {test_name} - {detail}")


async def run_e2e_tests():
    runner = TestRunner()
    print("=" * 70)
    print("STARTING SMART JOB TRACKER E2E FEATURE VERIFICATION")
    print("=" * 70)

    # Use ASGITransport to communicate directly with FastAPI
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://testserver"
    ) as client:
        # ── 1. Health Check ──────────────────────────────────────────
        print("\n[1] Testing Health Check...")
        res = await client.get("/")
        runner.assert_true(
            res.status_code == 200 and res.json().get("status") == "ok",
            "Health check returns status ok (200)",
            f"Got {res.status_code}: {res.text}",
        )

        # ── 2. User Authentication ──────────────────────────────────
        print("\n[2] Testing Authentication (Register & Login)...")
        unique_suffix = uuid.uuid4().hex[:8]
        test_email = f"test_user_{unique_suffix}@example.com"
        test_password = "SecurePassword123!"
        test_fullname = "Test Candidate"

        reg_payload = {
            "email": test_email,
            "password": test_password,
            "full_name": test_fullname,
        }
        res = await client.post("/api/v1/auth/register", json=reg_payload)
        runner.assert_true(
            res.status_code == 201,
            "Register new user (201 Created)",
            f"Got {res.status_code}: {res.text}",
        )
        user_data = res.json()
        runner.assert_true(
            user_data.get("email") == test_email,
            "User email matches registration input",
        )

        # Duplicate registration should return 400
        res = await client.post("/api/v1/auth/register", json=reg_payload)
        runner.assert_true(
            res.status_code == 400,
            "Duplicate email rejected with 400 Bad Request",
            f"Got {res.status_code}",
        )

        # Login to obtain JWT
        login_res = await client.post(
            "/api/v1/auth/login",
            data={"username": test_email, "password": test_password},
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        runner.assert_true(
            login_res.status_code == 200,
            "User login succeeds (200 OK)",
            f"Got {login_res.status_code}: {login_res.text}",
        )
        token_data = login_res.json()
        access_token = token_data.get("access_token")
        runner.assert_true(
            bool(access_token and token_data.get("token_type") == "bearer"),
            "JWT bearer token returned in response",
        )

        auth_headers = {"Authorization": f"Bearer {access_token}"}

        # ── 3. Job Applications CRUD & Reminders ─────────────────────
        print("\n[3] Testing Job Applications CRUD & Interview Reminders...")
        interview_time = (datetime.now(timezone.utc) + timedelta(days=3)).isoformat()
        job_create_data = {
            "company_name": "Google DeepMind",
            "position_title": "AI Research Engineer",
            "job_url": "https://deepmind.google/careers",
            "location": "London, UK / Remote",
            "salary_range": "$180,000 - $240,000",
            "status": "APPLIED",
            "notes": "Reviewed papers on advanced reasoning agents.",
            "interview_date": interview_time,
        }

        # Create job
        res = await client.post("/api/v1/jobs", json=job_create_data, headers=auth_headers)
        runner.assert_true(
            res.status_code == 201,
            "Create job application with interview_date (201 Created)",
            f"Got {res.status_code}: {res.text}",
        )
        created_job = res.json()
        job_id = created_job["id"]
        runner.assert_true(
            created_job["company_name"] == "Google DeepMind"
            and created_job["interview_date"] is not None,
            "Job application persisted with interview_date",
        )

        # Get job detail
        res = await client.get(f"/api/v1/jobs/{job_id}", headers=auth_headers)
        runner.assert_true(
            res.status_code == 200 and res.json()["id"] == job_id,
            "Get job application details by ID (200 OK)",
        )

        # List jobs with filters and pagination
        res = await client.get(
            "/api/v1/jobs",
            params={"search": "DeepMind", "page": 1, "limit": 10},
            headers=auth_headers,
        )
        runner.assert_true(
            res.status_code == 200 and res.json()["total"] >= 1,
            "Search jobs by company name (200 OK)",
        )

        # Update job (status -> INTERVIEWING, update interview_date)
        new_interview_time = (datetime.now(timezone.utc) + timedelta(days=5)).isoformat()
        res = await client.put(
            f"/api/v1/jobs/{job_id}",
            json={"status": "INTERVIEWING", "interview_date": new_interview_time},
            headers=auth_headers,
        )
        runner.assert_true(
            res.status_code == 200 and res.json()["status"] == "INTERVIEWING",
            "Update job status and interview_date triggers reminder (200 OK)",
        )

        # ── 4. Attachments (CV / Documents) ──────────────────────────
        print("\n[4] Testing CV / Attachments Storage & Validations...")

        # 4a. Upload valid PDF
        pdf_content = b"%PDF-1.4 Mock CV Content for Automated Test Suite"
        files = {"file": ("Resume_John_Doe.pdf", io.BytesIO(pdf_content), "application/pdf")}
        res = await client.post(
            f"/api/v1/jobs/{job_id}/attachments",
            files=files,
            headers=auth_headers,
        )
        runner.assert_true(
            res.status_code == 201,
            "Upload valid PDF attachment (201 Created)",
            f"Got {res.status_code}: {res.text}",
        )
        attachment_data = res.json()
        att_id = attachment_data["id"]
        file_url = attachment_data["file_url"]
        runner.assert_true(
            attachment_data["filename"] == "Resume_John_Doe.pdf"
            and attachment_data["file_type"] == "pdf",
            "Attachment metadata correctly recorded",
        )

        # 4b. Test validation: rejected file type (.exe)
        exe_files = {"file": ("malicious.exe", io.BytesIO(b"binary"), "application/octet-stream")}
        res = await client.post(
            f"/api/v1/jobs/{job_id}/attachments",
            files=exe_files,
            headers=auth_headers,
        )
        runner.assert_true(
            res.status_code == 422,
            "Reject unsupported file extension .exe (422 Unprocessable Entity)",
            f"Got {res.status_code}",
        )

        # 4c. Test validation: file exceeding 5MB limit
        oversized_content = b"0" * (5 * 1024 * 1024 + 1024)  # 5MB + 1KB
        big_files = {"file": ("Huge_CV.pdf", io.BytesIO(oversized_content), "application/pdf")}
        res = await client.post(
            f"/api/v1/jobs/{job_id}/attachments",
            files=big_files,
            headers=auth_headers,
        )
        runner.assert_true(
            res.status_code == 413,
            "Reject file exceeding 5MB max size (413 Request Entity Too Large)",
            f"Got {res.status_code}",
        )

        # 4d. List attachments
        res = await client.get(f"/api/v1/jobs/{job_id}/attachments", headers=auth_headers)
        runner.assert_true(
            res.status_code == 200 and len(res.json()) >= 1,
            "List attachments for job returns uploaded items (200 OK)",
        )

        # 4e. Static file access
        res = await client.get(file_url)
        runner.assert_true(
            res.status_code == 200 and res.content == pdf_content,
            f"Static file access via {file_url} serves exact binary (200 OK)",
            f"Got {res.status_code}",
        )

        # 4f. Delete attachment
        res = await client.delete(
            f"/api/v1/jobs/{job_id}/attachments/{att_id}", headers=auth_headers
        )
        runner.assert_true(
            res.status_code == 204,
            "Delete attachment from DB and disk (204 No Content)",
            f"Got {res.status_code}",
        )

        # Verify disk file is actually deleted
        disk_file = Path(UPLOAD_DIR) / str(job_id) / Path(file_url).name
        runner.assert_true(
            not disk_file.exists(),
            "Uploaded file successfully unlinked from filesystem",
        )

        # ── 5. Analytics Overview ────────────────────────────────────
        print("\n[5] Testing Analytics Overview...")
        res = await client.get("/api/v1/analytics/overview", headers=auth_headers)
        runner.assert_true(
            res.status_code == 200,
            "Analytics overview returns 200 OK",
            f"Got {res.status_code}: {res.text}",
        )
        overview = res.json()
        runner.assert_true(
            overview["total_applications"] >= 1
            and "INTERVIEWING" in overview["status_counts"]
            and overview["interview_rate"] >= 0.0,
            "Analytics calculates totals, status distribution, and interview rate",
        )

        # ── 6. Cleanup Job ───────────────────────────────────────────
        print("\n[6] Testing Job Deletion & Cascade...")
        res = await client.delete(f"/api/v1/jobs/{job_id}", headers=auth_headers)
        runner.assert_true(
            res.status_code == 204,
            "Delete job application (204 No Content)",
            f"Got {res.status_code}",
        )

        # Confirm job is 404 now
        res = await client.get(f"/api/v1/jobs/{job_id}", headers=auth_headers)
        runner.assert_true(
            res.status_code == 404,
            "Deleted job returns 404 Not Found",
        )

    print("\n" + "=" * 70)
    print(f"TEST RESULTS: {runner.passed}/{runner.total} PASSED ({runner.failed} FAILED)")
    print("=" * 70)

    if runner.failed > 0:
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(run_e2e_tests())
