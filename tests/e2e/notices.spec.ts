import { expect, test, type Page } from "@playwright/test";

import { E2E_ADMIN_EMPLOYEE_ID, E2E_PASSWORD } from "./test-credentials";

test("Admin creates a pinned in-app notice for the Support Desk", async ({ page }) => {
  await signIn(page);
  await page.goto("/notice");

  await expect(page.getByRole("heading", { name: "Notice board" })).toBeVisible();
  await page.getByRole("button", { name: "New notice" }).click();
  await page.getByLabel("Notice title").fill("E2E shift coverage");
  await page.getByLabel("Notice details").fill("Evening coverage begins at 15:00.");
  await page.getByLabel("Pin to Support Desk").check();
  await page.getByRole("button", { name: "Publish notice" }).click();

  await expect(page.getByText("Notice published.")).toBeVisible();
  await page.goto("/workspace/support-desk");
  await expect(page.getByRole("heading", { name: "E2E shift coverage" })).toBeVisible();
  await expect(page.getByText("Evening coverage begins at 15:00.")).toBeVisible();
});

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Employee ID").fill(E2E_ADMIN_EMPLOYEE_ID);
  await page.getByLabel("Password").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/workspace\/support-desk$/);
}
