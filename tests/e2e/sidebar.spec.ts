import { expect, test } from "@playwright/test";

import {
  E2E_ADMIN_EMPLOYEE_ID,
  E2E_EXECUTIVE_EMPLOYEE_ID,
  E2E_PASSWORD,
} from "./test-credentials";

test("admin workspace body fills the viewport like the executive workspace", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1200 });
  const admin = await measureWorkspaceFill(page, E2E_ADMIN_EMPLOYEE_ID);
  const executive = await measureWorkspaceFill(page, E2E_EXECUTIVE_EMPLOYEE_ID);

  expect(admin.shellHeight).toBeGreaterThanOrEqual(admin.viewport - 1);
  expect(admin.mainBottom).toBeGreaterThanOrEqual(admin.viewport - 8);
  expect(admin.sidebarHeight).toBeGreaterThanOrEqual(admin.viewport - 1);
  expect(executive.shellHeight).toBeGreaterThanOrEqual(executive.viewport - 1);
  expect(executive.mainBottom).toBeGreaterThanOrEqual(executive.viewport - 8);
  expect(admin.mainBottom).toBeGreaterThanOrEqual(executive.mainBottom - 8);
});

test("desktop sidebar collapses to icons and reveals names on hover", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await signIn(page);
  await expect(page.getByRole("banner").getByRole("heading", { name: "Support Desk" })).toBeVisible();
  await expect(
    page.getByText("Triage incoming requests, protect SLAs, and keep every client moving."),
  ).toHaveCount(0);
  const nav = page.getByLabel("Primary navigation");
  await expect(nav.getByText("Ticket Management")).toBeVisible();
  await expect(nav.getByRole("link", { name: "Payroll" })).toHaveCount(0);

  const collapse = page.getByRole("button", { name: "Collapse sidebar" });
  await expect(page.locator(".sidebar-collapse-chip")).toHaveCSS("opacity", "0");
  await nav.getByRole("link", { name: "Ticket Management" }).hover();
  await expect(page.locator(".sidebar-collapse-chip")).toHaveCSS("opacity", "1");
  await collapse.click();
  await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeVisible();
  await expect(nav.getByText("Ticket Management")).not.toBeVisible();
  await expect(nav.getByText("Workspace")).not.toBeVisible();

  await nav.getByRole("link", { name: "Ticket Management" }).hover();
  await expect(page.getByRole("tooltip", { name: "Ticket Management" })).toBeVisible();

  await nav.getByRole("link", { name: "Roster" }).hover();
  await expect(
    page.getByRole("menu").getByRole("menuitem", { name: "Current Roster" }),
  ).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeVisible();
  await expect(nav.getByText("Ticket Management")).not.toBeVisible();

  await page.getByRole("button", { name: "Expand sidebar" }).click();
  await expect(nav.getByText("Ticket Management")).toBeVisible();
});

async function signIn(
  page: import("@playwright/test").Page,
  employeeId: string = E2E_ADMIN_EMPLOYEE_ID,
) {
  await page.goto("/login");
  await page.getByLabel("Employee ID").fill(employeeId);
  await page.getByLabel("Password").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/workspace\/support-desk$/);
}

async function measureWorkspaceFill(
  page: import("@playwright/test").Page,
  employeeId: string,
) {
  await page.context().clearCookies();
  await signIn(page, employeeId);
  await expect(page.getByRole("heading", { name: "Support Desk" })).toBeVisible();
  return page.evaluate(() => {
    const main = document.querySelector("main");
    const shell = document.querySelector(".app-shell-offset");
    const sidebar = document.querySelector(".app-sidebar");
    if (!main || !shell || !sidebar) {
      throw new Error("Workspace shell is missing");
    }
    return {
      mainBottom: Math.round(main.getBoundingClientRect().bottom),
      shellHeight: Math.round(shell.getBoundingClientRect().height),
      sidebarHeight: Math.round(sidebar.getBoundingClientRect().height),
      viewport: window.innerHeight,
    };
  });
}
