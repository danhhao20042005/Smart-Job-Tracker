import { test, expect } from "@playwright/test";

const MOCK_USER = {
  id: "11111111-1111-1111-1111-111111111111",
  email: "e2e_candidate@example.com",
  full_name: "E2E Candidate",
  avatar_url: null,
  provider: "LOCAL",
  tier: "PRO",
  role: "CANDIDATE",
  is_active: true,
  is_open_to_work: false,
  recruiter_credits: 0,
  ai_usage_count: 1,
  ai_usage_reset_at: null,
  telegram_chat_id: null,
  telegram_linked: false,
  google_calendar_connected: false,
  created_at: new Date().toISOString(),
};

test.describe("Job & AI Flow (Create Job -> Upload CV -> AI Match Score)", () => {
  test("creates a job, uploads a CV, and runs AI Match Score", async ({ page }) => {
    const jobs: Array<Record<string, unknown>> = [];
    const attachments: Array<Record<string, unknown>> = [];

    await page.addInitScript(() => {
      window.localStorage.setItem("access_token", "mock-jwt-token");
    });

    await page.route("**/api/v1/auth/me", async (route) => {
      await route.fulfill({ status: 200, json: MOCK_USER });
    });
    await page.route("**/api/v1/notifications**", async (route) => {
      await route.fulfill({ status: 200, json: { items: [], unread_count: 0 } });
    });

    await page.route("**/api/v1/jobs", async (route) => {
      if (route.request().method() === "POST") {
        const body = route.request().postDataJSON() as Record<string, unknown>;
        const created = {
          id: 101,
          user_id: MOCK_USER.id,
          company_name: body.company_name,
          position_title: body.position_title,
          job_url: body.job_url || null,
          location: body.location || null,
          salary_range: body.salary_range || null,
          status: body.status || "APPLIED",
          notes: body.notes || null,
          applied_date: new Date().toISOString(),
          interview_date: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        jobs.unshift(created);
        await route.fulfill({ status: 201, json: created });
        return;
      }
      await route.fulfill({
        status: 200,
        json: { items: jobs, total: jobs.length, page: 1, limit: 10, total_pages: 1 },
      });
    });

    await page.route("**/api/v1/jobs?**", async (route) => {
      await route.fulfill({
        status: 200,
        json: { items: jobs, total: jobs.length, page: 1, limit: 10, total_pages: 1 },
      });
    });

    await page.route("**/api/v1/jobs/101/attachments", async (route) => {
      if (route.request().method() === "POST") {
        const att = {
          id: "22222222-2222-2222-2222-222222222222",
          job_id: 101,
          filename: "sample_cv.pdf",
          file_url: "/uploads/attachments/101/sample_cv.pdf",
          file_type: "pdf",
          file_size: 1024,
          created_at: new Date().toISOString(),
        };
        attachments.push(att);
        await route.fulfill({ status: 201, json: att });
        return;
      }
      await route.fulfill({ status: 200, json: attachments });
    });

    await page.route("**/api/v1/ai/jobs/101/match-score", async (route) => {
      await route.fulfill({
        status: 200,
        json: {
          match_score: 88,
          strengths: ["Python", "FastAPI", "Next.js"],
          missing_keywords: ["Kubernetes"],
          improvements: ["Bổ sung kinh nghiệm triển khai Docker Swarm hoặc Kubernetes."],
        },
      });
    });

    await page.goto("/dashboard/jobs");

    // 1. Create Job
    await page.getByRole("button", { name: /Thêm đơn ứng tuyển/i }).click();
    await page.locator('input[name="company_name"]').fill("VNG Corporation");
    await page.locator('input[name="position_title"]').fill("Senior Fullstack Engineer");
    await page.locator('textarea[name="notes"]').fill(
      "Build scalable microservices with FastAPI, PostgreSQL, Next.js and TypeScript."
    );
    await page.getByRole("button", { name: /Lưu thông tin/i }).click();

    await expect(page.getByText("VNG Corporation")).toBeVisible();

    // 2. Open Edit Modal -> Attachments tab -> Upload CV
    await page.getByRole("button", { name: /Chỉnh sửa/i }).first().click();
    await page.getByRole("button", { name: /File đính kèm/i }).click();

    await page.locator('input[type="file"]').setInputFiles({
      name: "sample_cv.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4 E2E Mock Resume"),
    });
    await expect(page.getByText("sample_cv.pdf")).toBeVisible();

    // 3. Switch to AI tab -> Run AI Match Score -> Verify 88%
    await page.getByRole("button", { name: /Phân tích hồ sơ/i }).click();
    const jdTextarea = page.locator("textarea").first();
    await jdTextarea.fill("Looking for a Senior Fullstack Engineer with Python, FastAPI, Next.js, and Docker.");
    await page.locator("#ai-match-score-btn").click();

    await expect(page.getByText("88", { exact: true })).toBeVisible();
    await expect(page.getByText("/ 100")).toBeVisible();
    await expect(page.getByText("FastAPI", { exact: true })).toBeVisible();
  });
});
