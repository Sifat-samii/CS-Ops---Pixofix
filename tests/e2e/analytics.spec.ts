import { expect, test, type Page } from "@playwright/test";

import { E2E_ADMIN_EMPLOYEE_ID, E2E_PASSWORD } from "./test-credentials";

test("Admin can review the support analytics dashboard", async ({ page }) => {
  await signIn(page);
  await page.goto("/analytics");

  await expect(page.getByRole("heading", { name: "Support analytics" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Last 7 days" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Last 30 days" })).toBeVisible();
  await expect(page.getByText("Open tickets", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("First-response compliance", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Executive performance" })).toBeVisible();
});

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Employee ID").fill(E2E_ADMIN_EMPLOYEE_ID);
  await page.getByLabel("Password").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/workspace\/support-desk$/);
}
