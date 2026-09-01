import { expect, test } from "@playwright/test";

import {
  E2E_ADMIN_EMPLOYEE_ID,
  E2E_EXECUTIVE_EMPLOYEE_ID,
  E2E_FORCE_CHANGE_EMPLOYEE_ID,
  E2E_PASSWORD,
  E2E_REPLACEMENT_PASSWORD,
} from "./test-credentials";

test("unauthenticated users are redirected to login", async ({ page }) => {
  await page.goto("/workspace/support-desk");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel("Employee ID")).toBeVisible();
});

test("Admin can open Assignment while Executive is denied", async ({ page }) => {
  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);
  await expect(page.getByRole("banner").getByText("E2E Admin", { exact: true })).toBeVisible();
  await expect(page.getByRole("banner").getByText("EA", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("banner").getByText("Administrator", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("banner").getByText("9001", { exact: true })).toBeVisible();
  const nav = page.getByLabel("Primary navigation");
  await expect(nav.getByRole("link", { name: "Assignment" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Ticket Management" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Notice" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Email Ingest" })).toHaveCount(0);
  await page.goto("/notice");
  await expect(page).toHaveURL(/\/workspace\/support-desk\?notice=forbidden$/);
  await page.goto("/admin/email-events");
  await expect(page).toHaveURL(/\/admin\/email-events$/);
  await page.goto("/workspace/assignment");
  await expect(page).toHaveURL(/\/workspace\/assignment$/);
  await expect(page.getByRole("heading", { name: "Assignment" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Queue" })).toBeVisible();
  await logout(page);

  await signIn(page, E2E_EXECUTIVE_EMPLOYEE_ID);
  await page.goto("/workspace/assignment");
  await expect(page).toHaveURL(/\/workspace\/support-desk\?notice=forbidden$/);
  await expect(page.getByRole("link", { name: "Assignment" })).toHaveCount(0);
});

test("Executive Support Desk has no Assignment navigation", async ({ page }) => {
  await signIn(page, E2E_EXECUTIVE_EMPLOYEE_ID);
  await expect(
    page.getByRole("banner").getByText("E2E Executive", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("banner").getByText("CS Executive", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("banner").getByText("9002", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Support Desk" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ticket Management" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Assigned Task" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Assignment" })).toHaveCount(0);
});

test("Out-of-shift executive is Idle and Admin has no availability control", async ({
  page,
}) => {
  await signIn(page, E2E_EXECUTIVE_EMPLOYEE_ID);
  await expect(
    page.getByRole("banner").getByRole("img", { name: "Idle" }),
  ).toBeVisible();
  await page.context().clearCookies();

  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);
  await expect(
    page.getByRole("button", { name: /Availability / }),
  ).toHaveCount(0);
});

test("logout invalidates the authenticated session", async ({ page }) => {
  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);
  await logout(page);
  await page.goto("/workspace/support-desk");
  await expect(page).toHaveURL(/\/login$/);
});

test("forced password change is required and persists securely", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Employee ID").fill(E2E_FORCE_CHANGE_EMPLOYEE_ID);
  await page.getByLabel("Password").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/login$/);
  const sessionResponse = await page.request.get("/api/auth/session");
  const session = (await sessionResponse.json()) as {
    user?: { mustChangePassword?: boolean };
  };
  expect(session.user?.mustChangePassword).toBe(true);
  await expect(page).toHaveURL(/\/change-password$/);

  await page.getByLabel("Current password").fill(E2E_PASSWORD);
  await page.getByLabel("New password", { exact: true }).fill(E2E_REPLACEMENT_PASSWORD);
  await page
    .getByLabel("Confirm new password")
    .fill(E2E_REPLACEMENT_PASSWORD);
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page).toHaveURL(/\/workspace\/support-desk$/);

  await logout(page);
  await page.getByLabel("Employee ID").fill(E2E_FORCE_CHANGE_EMPLOYEE_ID);
  await page.getByLabel("Password").fill(E2E_REPLACEMENT_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/workspace\/support-desk$/);
});

async function signIn(
  page: import("@playwright/test").Page,
  employeeId: string,
) {
  await page.goto("/login");
  await page.getByLabel("Employee ID").fill(employeeId);
  await page.getByLabel("Password").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/workspace\/support-desk$/);
}

async function logout(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: /Account menu for / }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
}
