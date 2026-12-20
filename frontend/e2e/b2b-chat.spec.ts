import { test, expect } from "@playwright/test";

const MOCK_RECRUITER = {
  id: "22222222-2222-2222-2222-222222222222",
  email: "recruiter_e2e@example.com",
  full_name: "Tech Recruiter",
  avatar_url: null,
  provider: "LOCAL",
  tier: "FREE",
  role: "RECRUITER",
  is_active: true,
  is_open_to_work: false,
  recruiter_credits: 5,
  ai_usage_count: 0,
  ai_usage_reset_at: null,
  telegram_chat_id: null,
  telegram_linked: false,
  google_calendar_connected: false,
  created_at: new Date().toISOString(),
};

test.describe("B2B Talent Pool & Real-time Chat Flow", () => {
  test("renders Talent Pool candidates and sends a message on /dashboard/messages", async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem("access_token", "mock-recruiter-jwt");
    });

    await page.route("**/api/v1/auth/me", async (route) => {
      await route.fulfill({ status: 200, json: MOCK_RECRUITER });
    });
    await page.route("**/api/v1/notifications**", async (route) => {
      await route.fulfill({ status: 200, json: { items: [], unread_count: 0 } });
    });
    await page.route("**/api/v1/recruiter/candidates**", async (route) => {
      await route.fulfill({
        status: 200,
        json: {
          total: 1,
          items: [
            {
              candidate_id: "33333333-3333-3333-3333-333333333333",
              display_name: "Candidate • 33333333",
              headline: "Senior Python & Next.js Developer",
              skills: ["Python", "FastAPI", "Next.js"],
              match_score: 92,
              experience: [{ role: "Backend Lead", company: "TechCorp", dates: "2023-2026" }],
              projects: [],
            },
          ],
        },
      });
    });

    await page.goto("/recruiter/talent-pool");
    await expect(page.getByText("Talent Pool")).toBeVisible();
    await expect(page.getByText("Candidate • 33333333")).toBeVisible();
    await expect(page.getByText("FastAPI")).toBeVisible();

    // Now verify /dashboard/messages flow
    const convId = "44444444-4444-4444-4444-444444444444";
    const messages = [
      {
        id: "55555555-5555-5555-5555-555555555555",
        conversation_id: convId,
        sender_id: "33333333-3333-3333-3333-333333333333",
        content: "Xin chào, tôi rất quan tâm đến vị trí Backend Engineer!",
        is_read: true,
        created_at: new Date().toISOString(),
      },
    ];

    await page.route("**/api/v1/chat/conversations", async (route) => {
      await route.fulfill({
        status: 200,
        json: {
          total: 1,
          items: [
            {
              id: convId,
              recruiter_id: MOCK_RECRUITER.id,
              candidate_id: "33333333-3333-3333-3333-333333333333",
              job_id: 10,
              participant_name: "Candidate • 33333333",
              company_name: "TechCorp",
              position_title: "Backend Engineer",
              last_message: messages[messages.length - 1].content,
              unread_count: 0,
              created_at: new Date().toISOString(),
            },
          ],
        },
      });
    });

    await page.route(`**/api/v1/chat/conversations/${convId}/messages**`, async (route) => {
      if (route.request().method() === "POST") {
        const body = route.request().postDataJSON() as { content: string };
        const created = {
          id: "66666666-6666-6666-6666-666666666666",
          conversation_id: convId,
          sender_id: MOCK_RECRUITER.id,
          content: body.content,
          is_read: false,
          created_at: new Date().toISOString(),
        };
        messages.push(created);
        await route.fulfill({ status: 201, json: created });
        return;
      }
      await route.fulfill({
        status: 200,
        json: { items: messages, total: messages.length, page: 1, limit: 100, total_pages: 1 },
      });
    });

    await page.goto("/dashboard/messages");
    await expect(page.getByText("Xin chào, tôi rất quan tâm đến vị trí Backend Engineer!")).toBeVisible();

    await page.getByPlaceholder(/Nhập tin nhắn|Write a message/i).fill("Chào bạn, thứ 5 lúc 10h bạn rảnh phỏng vấn nhé?");
    await page.getByRole("button", { name: /Gửi|Send/i }).click();

    await expect(page.getByText("Chào bạn, thứ 5 lúc 10h bạn rảnh phỏng vấn nhé?")).toBeVisible();
  });
});
