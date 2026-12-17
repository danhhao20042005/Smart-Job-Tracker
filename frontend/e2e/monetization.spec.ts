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

test.describe("Monetization Flow (/pricing & MoMo Checkout)", () => {
  test("displays Free and Pro tiers and triggers MoMo payment redirect", async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem("access_token", "mock-jwt-token");
    });

    await page.route("**/api/v1/auth/me", async (route) => {
      await route.fulfill({ status: 200, json: MOCK_USER });
    });

    let momoCreateCalled = false;
    await page.route("**/api/v1/payment/momo/create", async (route) => {
      momoCreateCalled = true;
      await route.fulfill({
        status: 200,
        json: {
          order_id: "SJT_PRO_123456",
          pay_url: "http://localhost:3000/payment/result?orderId=SJT_PRO_123456&resultCode=0",
          message: "MoMo payment created.",
        },
      });
    });

    await page.route("**/api/v1/payment/momo/confirm-return**", async (route) => {
      await route.fulfill({
        status: 200,
        json: { status: "success", tier: "PRO", credits: 0, plan: "PRO_MONTHLY", message: "Payment confirmed." },
      });
    });

    await page.goto("/pricing");

    await expect(page.getByText(/0đ|0₫/).first()).toBeVisible();
    await expect(page.getByText(/99[.,]000/).first()).toBeVisible();

    const momoButton = page.getByRole("button", { name: /MoMo|Nâng cấp/i }).first();
    await momoButton.click();

    await expect.poll(() => momoCreateCalled).toBe(true);
    await expect(page).toHaveURL(/\/payment\/result/);
  });
});
