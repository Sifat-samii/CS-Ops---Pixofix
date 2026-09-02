import { expect, test, type Page } from "@playwright/test";

import {
  E2E_ADMIN_EMPLOYEE_ID,
  E2E_EXECUTIVE_EMPLOYEE_ID,
  E2E_PASSWORD,
} from "./test-credentials";

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

test("Admin manages Ticket Views, pagination semantics, and tag bulk actions", async ({
  page,
}) => {
  page.on("dialog", (dialog) => dialog.accept());
  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);
  await page.goto("/workspace/tickets");

  await expect(page.getByRole("heading", { name: "Ticket Management" })).toBeVisible();
  const viewsRail = page.getByRole("navigation", { name: "Ticket views", exact: true });
  await expect(viewsRail).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ticket Views" })).toBeVisible();
  await expect(viewsRail.getByRole("link", { name: /^All open/i })).toBeVisible();
  await expect(viewsRail.getByRole("link", { name: /^Unassigned/i })).toBeVisible();
  await expect(viewsRail.getByRole("link", { name: /^Client mail/i })).toBeVisible();
  await expect(viewsRail.getByRole("link", { name: /^Portal mail/i })).toBeVisible();
  await expect(viewsRail.getByRole("link", { name: /^New Clients/i })).toBeVisible();
  await expect(viewsRail.getByRole("link", { name: /^New tickets/i })).toHaveCount(0);
  await expect(viewsRail.getByRole("link", { name: /^Resolved/i })).toBeVisible();
  await expect(viewsRail.getByRole("link", { name: /^Released/i })).toBeVisible();
  await expect(viewsRail.getByRole("link", { name: /^My Resolved/i })).toBeVisible();
  await expect(viewsRail.getByRole("link", { name: /^Noise emails/i })).toHaveCount(0);
  const noiseRail = page.getByRole("navigation", { name: "Noise emails", exact: true });
  await expect(noiseRail.getByRole("link", { name: /^Noise emails/i })).toBeVisible();
  await expect(page.getByText(/\d+ total/)).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Requested" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Last activity" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Tags" })).toHaveCount(0);
  await expect(page.getByRole("columnheader", { name: "Followers" })).toHaveCount(0);

  await viewsRail.getByRole("link", { name: /^Unassigned/i }).click();
  await expect(page).toHaveURL(/v=unassigned/);
  const filters = page.getByRole("form", { name: "Filter this view" });
  await filters.locator("select[name='status']").selectOption("NEW");
  await filters.getByRole("button", { name: "Apply" }).click();
  await expect(page).toHaveURL(/v=unassigned/);
  await expect(page).toHaveURL(/status=NEW/);
  await page.getByRole("link", { name: "Oldest first" }).click();
  await expect(page).toHaveURL(/sort=OLDEST/);

  const next = page.getByRole("link", { name: "Next" });
  await expect(next).toBeVisible();
  const nextHref = await next.getAttribute("href");
  expect(nextHref).toContain("v=unassigned");
  expect(nextHref).toContain("status=NEW");
  expect(nextHref).toContain("sort=OLDEST");
  await next.click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page).toHaveURL(/v=unassigned/);
  await expect(page).toHaveURL(/status=NEW/);
  await expect(page).toHaveURL(/sort=OLDEST/);

  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/v=unassigned/);
  await expect(page).not.toHaveURL(/status=/);
  await expect(page).not.toHaveURL(/sort=/);

  await page.getByRole("button", { name: "Manage", exact: true }).click();
  const manager = page.locator("#ticket-views-manager");
  const createForm = manager.locator("form").first();
  await expect(manager.getByRole("heading", { name: "Manage custom views" })).toBeVisible();
  await createForm.getByRole("textbox", { name: "Name" }).fill("E2E Team Followup");
  await expect(createForm.getByRole("textbox", { name: "Slug" })).toHaveCount(0);
  await createForm.getByRole("button", { name: "Create view" }).click();
  await expect(manager.getByText("Ticket view created.")).toBeVisible();
  await expect(viewsRail.getByRole("link", { name: /^E2E Team Followup/i })).toBeVisible();
  const customViewsTab = manager.getByRole("button", { name: "Custom views" });
  if ((await customViewsTab.getAttribute("aria-expanded")) !== "true") {
    await customViewsTab.click();
  }
  await expect(customViewsTab).toHaveAttribute("aria-expanded", "true");
  await expect(manager.getByText("E2E Team Followup").first()).toBeVisible();
  await expect(viewsRail.getByRole("link", { name: /^Noise emails/i })).toHaveCount(0);
  await expect(noiseRail.getByRole("link", { name: /^Noise emails/i })).toBeVisible();

  await createForm.getByRole("textbox", { name: "Name" }).fill("E2E Team Due Soon");
  await createForm.getByRole("button", { name: "Create view" }).click();
  await expect(manager.getByText("Ticket view created.")).toBeVisible();
  await expect(viewsRail.getByRole("link", { name: /^E2E Team Due Soon/i })).toBeVisible();

  await createForm.getByRole("textbox", { name: "Name" }).fill("E2E Team Due Soon");
  await createForm.getByRole("button", { name: "Create view" }).click();
  await expect(
    manager.getByText("A view with this name already exists. Try a different one."),
  ).toBeVisible();

  const dueSoonCard = manager.getByRole("group", { name: "E2E Team Due Soon" });
  await dueSoonCard.getByRole("button", { name: "Move up" }).click();
  await manager.getByRole("button", { name: "Save order" }).click();
  await expect(manager.getByText("Ticket views reordered.")).toBeVisible();

  await dueSoonCard.getByRole("button", { name: "E2E Team Due Soon" }).click();
  await dueSoonCard.getByRole("textbox", { name: "Name" }).fill("E2E Team Due Soon Updated");
  await dueSoonCard.getByRole("button", { name: "Save view" }).click();
  await expect(dueSoonCard.getByText("Ticket view updated.")).toBeVisible();
  await expect(viewsRail.getByRole("link", { name: /^E2E Team Due Soon Updated/i })).toBeVisible();

  await dueSoonCard.getByRole("button", { name: "Delete view" }).click();
  await expect(
    viewsRail.getByRole("link", { name: /^E2E Team Due Soon Updated/i }),
  ).toHaveCount(0);
  await expect(manager.getByText("E2E Team Due Soon Updated")).toHaveCount(0);

  await viewsRail.getByRole("link", { name: /^All open/i }).click();
  await expect(viewsRail.getByRole("link", { name: /^All open/i })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const firstTicket = page.getByRole("checkbox", { name: /^Select ticket / }).first();
  const ticketLabel = await firstTicket.getAttribute("aria-label");
  expect(ticketLabel).toBeTruthy();
  await firstTicket.check();
  const bulkBar = page.getByRole("region", { name: "Bulk actions" });
  await expect(bulkBar).toBeVisible();
  await expect(bulkBar.getByLabel("Tag for selected tickets")).toBeVisible();
  await bulkBar.getByLabel("Tag for selected tickets").fill("views-e2e");
  await bulkBar.getByRole("button", { name: "Add tag" }).click();
  await expect(bulkBar.getByText("1 of 1 updated")).toBeVisible();
  await expect(bulkBar.getByText("1 selected")).toHaveCount(0);

  await filters.locator("input[name='tag']").fill("views-e2e");
  await filters.getByRole("button", { name: "Apply" }).click();
  await expect(page).toHaveURL(/tag=views-e2e/);
  await expect(page.getByRole("checkbox", { name: ticketLabel! })).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL(/tag=views-e2e/);
  await expect(page.getByRole("checkbox", { name: ticketLabel! })).toBeVisible();

  await page.goto("/workspace/tickets?v=noise-emails");
  await expect(page).toHaveURL(/v=noise-emails/);
  await expect(page).not.toHaveURL(/tag=/);
  const manageButton = page.getByRole("button", { name: "Manage", exact: true });
  if ((await manageButton.getAttribute("aria-pressed")) === "true") {
    await manageButton.click();
  }
  const noiseSubject = page.locator("table").getByRole("link", { name: "Out of office" });
  await expect(noiseSubject).toBeVisible();
  await noiseSubject.click();
  await expect(page).toHaveURL(/\/workspace\/tickets\/[^/?]+/);
  await expect(page.getByText("Noise").first()).toBeVisible();

  await page.goto("/workspace/support-desk");
  await expect(page.getByRole("region", { name: "Bulk actions" })).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: /^Select ticket / })).toHaveCount(0);
});

test("CS Executive sees assignment-scoped views and no management controls", async ({
  page,
}) => {
  await signIn(page, E2E_EXECUTIVE_EMPLOYEE_ID);
  await page.goto("/workspace/tickets");

  await expect(page.getByRole("heading", { name: "Ticket Management" })).toBeVisible();
  const viewsPanel = page.locator("aside").filter({
    has: page.getByRole("heading", { name: "Ticket Views" }),
  });
  const viewsRail = page.getByRole("navigation", { name: "Ticket views", exact: true });
  await expect(viewsRail.getByRole("link", { name: /^My open/i })).toBeVisible();
  await expect(viewsRail.getByRole("link", { name: /^My pending customer/i })).toBeVisible();
  await expect(viewsRail.getByRole("link", { name: /^Following/i })).toBeVisible();
  await expect(viewsRail.getByRole("link", { name: /^New Clients/i })).toBeVisible();
  await expect(viewsRail.getByRole("link", { name: /^New tickets/i })).toHaveCount(0);
  await expect(viewsRail.getByRole("link", { name: /^My Resolved/i })).toBeVisible();
  await expect(viewsRail.getByRole("link", { name: /^All open/i })).toHaveCount(0);
  await expect(viewsRail.getByRole("link", { name: /^Unassigned/i })).toHaveCount(0);
  await expect(viewsRail.getByRole("link", { name: /^Client mail/i })).toHaveCount(0);
  await expect(viewsRail.getByRole("link", { name: /^Portal mail/i })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Noise emails", exact: true })).toHaveCount(0);
  await expect(viewsPanel.getByRole("heading", { name: "Noise" })).toHaveCount(0);
  await expect(viewsPanel.getByRole("button", { name: "Manage" })).toHaveCount(0);
  await expect(page.locator("#ticket-views-manager")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Invoice copy" }).first()).toBeVisible();
  await expect(page.getByText("VPN access request")).toHaveCount(0);

  const firstTicket = page.getByRole("checkbox", { name: /^Select ticket / }).first();
  await firstTicket.check();
  const bulkBar = page.getByRole("region", { name: "Bulk actions" });
  await expect(bulkBar).toBeVisible();
  await expect(bulkBar.getByRole("button", { name: "Claim" })).toHaveCount(0);
  await expect(bulkBar.getByRole("button", { name: "Release" })).toHaveCount(0);

  await page.goto("/workspace/tickets?v=all-open");
  await expect(page).not.toHaveURL(/v=all-open/);
  await expect(page.getByText("VPN access request")).toHaveCount(0);
});

test("Ticket Views lists portal mail on All open and Portal mail, not Client mail", async ({
  page,
}) => {
  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);
  await page.goto("/workspace/tickets");
  await expect(page.getByRole("link", { name: /Client mail/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Portal mail/ })).toBeVisible();
  const allOpenFilters = page.getByRole("form", { name: "Filter this view" });
  await allOpenFilters.getByRole("textbox", { name: "Search tickets in this view" }).fill("Order desk seed ticket");
  await allOpenFilters.getByRole("button", { name: "Apply" }).click();
  await expect(
    page.getByRole("table").getByRole("link", { name: "Order desk seed ticket" }).first(),
  ).toBeVisible();

  await page.getByRole("link", { name: /Client mail/ }).click();
  await expect(page).toHaveURL(/v=client-mail/);
  await expect(page.getByRole("link", { name: "Order desk seed ticket" })).toHaveCount(0);

  await page.getByRole("link", { name: /Portal mail/ }).click();
  await expect(page).toHaveURL(/v=portal-mail/);
  await expect(
    page.getByRole("table").getByRole("link", { name: "Order desk seed ticket" }).first(),
  ).toBeVisible();

  await page.goto("/workspace/tickets");
  const invoiceFilters = page.getByRole("form", { name: "Filter this view" });
  await invoiceFilters.getByRole("textbox", { name: "Search tickets in this view" }).fill("Invoice copy");
  await invoiceFilters.getByRole("button", { name: "Apply" }).click();
  await expect(page).toHaveURL(/q=Invoice(\+|%20)copy/);
  await page.getByRole("table").getByRole("link", { name: "Invoice copy" }).click();
  await expect(page).toHaveURL(/\/workspace\/tickets\/[^/]+$/);
  await expect(page.getByText("Please send the latest invoice.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ticket Details" })).toBeVisible();
});

async function signIn(page: Page, employeeId: string) {
  await page.goto("/login");
  await page.getByLabel("Employee ID").fill(employeeId);
  await page.getByLabel("Password").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/workspace\/support-desk$/);
}
