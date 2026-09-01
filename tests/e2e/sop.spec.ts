import { expect, test, type Page } from "@playwright/test";

import {
  E2E_ADMIN_EMPLOYEE_ID,
  E2E_EXECUTIVE_EMPLOYEE_ID,
  E2E_PASSWORD,
} from "./test-credentials";

test.describe.configure({ mode: "serial" });

test("Admin can open the SOP editor", async ({ page }) => {
  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);
  await page.goto("/sop");

  await expect(page.getByRole("heading", { name: "SOP library" })).toBeVisible();
  await expect(page.getByText("SOP-CS-01")).toBeVisible();
  await expect(page.getByRole("button", { name: "New procedure" })).toBeVisible();
  await page.getByRole("link", { name: "Edit New ticket intake" }).click();
  await expect(page.getByRole("heading", { name: "Edit procedure" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Procedure title" })).toHaveValue(
    "New ticket intake",
  );
  await expect(page.getByRole("heading", { name: "Scenarios and steps" })).toBeVisible();
});

test("Executive completes the SOP-CS-01 checklist wizard", async ({ page }) => {
  await signIn(page, E2E_EXECUTIVE_EMPLOYEE_ID);
  await page.goto("/sop");
  await page.getByRole("link", { name: "Start New ticket intake" }).click();

  await expect(page.getByText("Step 1 of 9")).toBeVisible();
  for (let step = 1; step <= 9; step += 1) {
    await page.getByRole("checkbox").check();
    if (step < 9) {
      await page.getByRole("button", { name: "Next step" }).click();
    } else {
      await page.getByRole("button", { name: "Complete SOP" }).click();
    }
  }
  await expect(page.getByRole("heading", { name: "Procedure complete" })).toBeVisible();
  await expect(page.getByText(/own follow-through until the ticket is CLOSED/i)).toBeVisible();
});

test("revision ticket shows delivery guidance but not shift handover", async ({ page }) => {
  await signIn(page, E2E_EXECUTIVE_EMPLOYEE_ID);
  await page.goto("/workspace/tickets");
  const filters = page.getByRole("form", { name: "Filter this view" });
  await filters.getByRole("textbox", { name: "Search tickets in this view" }).fill("Invoice copy");
  await filters.getByRole("button", { name: "Apply" }).click();
  await page.getByRole("table").getByRole("link", { name: "Invoice copy" }).click();

  await page.getByRole("button", { name: "Knowledge base", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Knowledge base" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Delivery and close/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Shift handover in CS Ops/ })).toHaveCount(0);
});

async function signIn(page: Page, employeeId: string) {
  await page.goto("/login");
  await page.getByLabel("Employee ID").fill(employeeId);
  await page.getByLabel("Password").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/workspace\/support-desk$/);
}
