import { expect, test } from "@playwright/test";

const PROD_API_KEY = "ff_prod_acme_demo_key_2026";

test.describe("FlagForge RBAC and Cache Invalidation E2E", () => {
  test("1. Viewer role is blocked by Server Action RBAC and logged to Audit Trail", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: /Login as Read-Only Auditor/i }).click();

    await expect(page).toHaveURL(/\/acme-corp\/production\/flags/);
    await expect(page.getByText("viewer", { exact: true }).first()).toBeVisible();

    const toggle = page.getByTestId("toggle-ai-checkout-v2");
    await expect(toggle).toBeVisible();
    const initialState = await toggle.getAttribute("aria-checked");

    // Attempt unauthorized mutation as viewer
    await toggle.click();

    // Server Action rejects with typed RBAC error toast and rolls back optimistic UI
    await expect(page.getByText(/Role "viewer" cannot perform this action/i)).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-checked", initialState ?? "true");

    // Navigate to Audit Log and verify denied attempt + intact SHA-256 chain
    await page.getByRole("link", { name: /Audit Log/i }).click();
    await expect(page).toHaveURL(/\/acme-corp\/production\/audit/);
    await expect(page.getByTestId("chain-integrity-badge")).toContainText(
      "Chain Integrity: Verified (SHA-256)",
    );
    await expect(page.getByText("authz.denied").first()).toBeVisible();
  });

  test("2. Owner toggles flag and updateTag() invalidates /api/v1/evaluate immediately", async ({
    page,
    request,
  }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: /Login as Production Owner/i }).click();

    await expect(page).toHaveURL(/\/acme-corp\/production\/flags/);

    // Read current cached SDK evaluation before toggle
    const beforeResponse = await request.get(
      "/api/v1/evaluate?userId=e2e-user-1&plan=enterprise&flagKey=ai-checkout-v2",
      {
        headers: { "x-api-key": PROD_API_KEY },
      },
    );
    expect(beforeResponse.ok()).toBeTruthy();
    const beforeJson = (await beforeResponse.json()) as {
      flags: Record<string, boolean>;
    };
    const initialFlagValue = beforeJson.flags["ai-checkout-v2"];
    expect(typeof initialFlagValue).toBe("boolean");

    // Owner toggles the kill-switch in UI
    const toggle = page.getByTestId("toggle-ai-checkout-v2");
    await toggle.click();
    await expect(page.getByText(/Cache invalidated/i)).toBeVisible();

    // Immediate read-your-own-writes verification against /api/v1/evaluate
    const afterResponse = await request.get(
      "/api/v1/evaluate?userId=e2e-user-1&plan=enterprise&flagKey=ai-checkout-v2",
      {
        headers: { "x-api-key": PROD_API_KEY },
      },
    );
    expect(afterResponse.ok()).toBeTruthy();
    const afterJson = (await afterResponse.json()) as {
      flags: Record<string, boolean>;
    };
    expect(afterJson.flags["ai-checkout-v2"]).toBe(!initialFlagValue);

    // Restore original flag state so test runs stay idempotent
    await toggle.click();
    await expect(page.getByText(/Cache invalidated/i).last()).toBeVisible();
  });
});
