import { test, expect } from "@playwright/test";

const MOCK_USER = {
  id: "11111111-1111-1111-1111-111111111111",
  email: "e2e_candidate@example.com",
  full_name: "E2E Candidate",
  avatar_url: null,
  provider: "LOCAL",
  tier: "FREE",
  role: "CANDIDATE",
  is_active: true,
  is_open_to_work: false,
  recruiter_credits: 0,
  ai_usage_count: 0,
  ai_usage_reset_at: null,
  telegram_chat_id: null,
  telegram_linked: false,
  google_calendar_connected: false,
  created_at: new Date().toISOString(),
};

test.describe("Auth Flow (Register & Login -> Dashboard)", () => {
  test("registers a new candidate and redirects to /dashboard", async ({ page }) => {
    await page.route("**/api/v1/auth/register", async (route) => {
      await route.fulfill({ status: 201, json: MOCK_USER });
    });
    await page.route("**/api/v1/auth/login", async (route) => {
      await route.fulfill({
        status: 200,
        json: { access_token: "mock-jwt-token", token_type: "bearer", user: MOCK_USER },
      });
    });
    await page.route("**/api/v1/auth/me", async (route) => {
      await route.fulfill({ status: 200, json: MOCK_USER });
    });
    await page.route("**/api/v1/analytics/overview", async (route) => {
      await route.fulfill({
        status: 200,
        json: {
          total_applications: 0,
          status_counts: {},
          interview_rate: 0,
          recent_applications: [],
        },
      });
    });
    await page.route("**/api/v1/notifications**", async (route) => {
      await route.fulfill({ status: 200, json: { items: [], unread_count: 0 } });
    });

    await page.goto("/register");
    await page.locator('input[name="full_name"]').fill("E2E Candidate");
    await page.locator('input[name="email"]').fill("e2e_candidate@example.com");
    await page.locator('input[name="password"]').fill("Password123!");
    await page.locator('input[name="confirmPassword"]').fill("Password123!");
    await page.locator('button[type="submit"]').click();

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText("E2E Candidate")).toBeVisible();
  });

  test("logs in an existing user and redirects to /dashboard", async ({ page }) => {
    await page.route("**/api/v1/auth/login", async (route) => {
      await route.fulfill({
        status: 200,
        json: { access_token: "mock-jwt-token", token_type: "bearer", user: MOCK_USER },
      });
    });
    await page.route("**/api/v1/auth/me", async (route) => {
      await route.fulfill({ status: 200, json: MOCK_USER });
    });
    await page.route("**/api/v1/analytics/overview", async (route) => {
      await route.fulfill({
        status: 200,
        json: {
          total_applications: 2,
          status_counts: { APPLIED: 1, INTERVIEWING: 1 },
          interview_rate: 50,
          recent_applications: [],
        },
      });
    });
    await page.route("**/api/v1/notifications**", async (route) => {
      await route.fulfill({ status: 200, json: { items: [], unread_count: 0 } });
    });

    await page.goto("/login");
    await page.locator('input[type="email"]').fill("e2e_candidate@example.com");
    await page.locator('input[type="password"]').fill("Password123!");
    await page.locator('button[type="submit"]').click();

    await expect(page).toHaveURL(/\/dashboard/);
  });
});
