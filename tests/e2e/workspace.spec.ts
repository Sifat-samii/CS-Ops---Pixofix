import { expect, test } from "@playwright/test";

import {
  calendarDateInTimeZone,
  weekBoundsContaining,
} from "../../lib/hr/calendar";
import { BASE_SHIFTS } from "../../lib/roster/domain/base-shifts";
import { liveShiftWindows } from "../../lib/roster/domain/shift-clock";
import {
  E2E_ADMIN_EMPLOYEE_ID,
  E2E_EXECUTIVE_EMPLOYEE_ID,
  E2E_FORCE_CHANGE_EMPLOYEE_ID,
  E2E_PASSWORD,
} from "./test-credentials";

test.describe.configure({ mode: "serial" });

test("Executive sees only assigned tickets, can reply, and gets AI/attachment fallbacks", async ({
  page,
}) => {
  await signIn(page, E2E_EXECUTIVE_EMPLOYEE_ID);
  const invoice = page.getByRole("article").filter({ hasText: "Invoice copy" });
  await expect(invoice).toBeVisible();
  await expect(invoice.getByRole("link", { name: "Open ticket" })).toBeVisible();
  const queue = page.getByRole("region", { name: "Queue" });
  await expect(queue).toBeVisible();
  await expect(queue.getByRole("article").first()).toBeVisible();
  await expect(queue.getByRole("article").getByRole("link")).toHaveCount(0);
  await expect(queue.getByRole("button", { name: "Claim" }).first()).toBeVisible();

  await invoice.getByRole("link", { name: "Open ticket" }).click();
  await expect(page.getByText("Please send the latest invoice.")).toBeVisible();
  const thread = page.getByLabel("Ticket messages");
  await expect(
    thread.getByRole("img", { name: "invoice.png" }).or(thread.getByText(/invoice\.png/)),
  ).toBeVisible();
  await expect(thread.getByText("*Book a meeting")).toHaveCount(0);
  await expect(thread.getByText("<https://calendly.com")).toHaveCount(0);
  const meetingLink = thread.getByRole("link", { name: "Here", exact: true });
  await expect(meetingLink).toHaveAttribute(
    "href",
    "https://calendly.com/aimee-vintage-threads/",
  );
  await expect(meetingLink).toHaveAttribute("target", "_blank");
  await expect(
    thread.getByRole("link", { name: "https://vintage-threads.com" }),
  ).toHaveAttribute("href", "https://vintage-threads.com/");
  await expect(thread.getByText("Studio Operations Manager")).toBeVisible();
  await expect(page.getByText("First response needed")).toHaveCount(0);
  await expect(
    page.getByText("Nothing is sent automatically."),
  ).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("link", { name: "BG" }).first()).toBeVisible();
  await expect(
    page.locator("#ticket-customer-context").getByRole("link", { name: "BG" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Client details", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Requester" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Followers" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Interaction history" })).toBeVisible();
  const context = page.locator("#ticket-customer-context");
  await expect(page.getByRole("button", { name: "AI assist", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Knowledge base", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Attachments", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Activity", exact: true })).toBeVisible();
  await expect(context.getByRole("heading", { name: "AI assist" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Email attachments" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "External assets" })).toHaveCount(0);
  await page.getByRole("button", { name: "AI assist", exact: true }).click();
  await expect(context.getByRole("heading", { name: "AI assist" })).toBeVisible();
  await expect(
    context.getByText("Advisory AI is unavailable. Ticketing continues without it."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Attachments", exact: true }).click();
  await expect(context.getByRole("heading", { name: "Attachments" })).toBeVisible();
  await context.locator("summary").filter({ hasText: "Older files" }).click();
  await expect(context.getByText("payload.pdf")).toBeVisible();
  await expect(context.getByText("Download blocked until the file is clean.")).toBeVisible();
  await expect(context.getByRole("link", { name: /payload\.pdf/ })).toHaveCount(0);
  await expect(context.locator('a[href*="/api/tickets/attachments/"]')).toBeVisible();
  await expect(
    page.locator("#ticket-reply-form").getByText("ben@example.com"),
  ).toBeVisible();
  await expect(page.locator('input[name="to"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Activity", exact: true }).click();
  await expect(context.getByRole("heading", { name: "Activity" })).toBeVisible();
  await page.getByRole("button", { name: "Client details", exact: true }).click();
  await expect(context.getByRole("heading", { name: "Interaction history" })).toBeVisible();
  await expect(page.getByLabel("Search assignees")).toHaveCount(0);
  await expect(page.getByPlaceholder("Add tag")).toBeVisible();

  await expect(page.getByText("Please send the latest invoice.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Requester" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add CC" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Attach files" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Minimize reply" })).toBeVisible();
  await page.getByRole("button", { name: "Minimize reply" }).click();
  await expect(page.getByLabel("Reply message")).toBeHidden();
  await expect(page.getByRole("button", { name: /^(Send|Save) reply/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add CC" })).toHaveCount(0);
  await page.getByRole("button", { name: "Expand reply" }).click();
  await expect(page.getByLabel("Reply message")).toBeVisible();
  await expect(page.getByRole("button", { name: /^(Send|Save) reply/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add CC" })).toBeVisible();
  await expect(page.getByText("E2E Executive", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("CS Executive").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Facebook" })).toBeVisible();
  await expect(page.getByRole("link", { name: "LinkedIn" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Web" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Book a call" })).toBeVisible();
  await expect(page.getByLabel("Reply message")).toBeVisible();
  await expect(page.getByRole("button", { name: "Newest first" })).toHaveCount(0);
  await expect(page.getByText("Email 1 of 1", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Apply macro")).toBeVisible();
  await page.getByLabel("Apply macro").selectOption({ label: "Files received" });
  await expect(page.getByLabel("Reply message")).toHaveValue(
    "Well noted. We have received the files.",
  );
  await page.getByLabel("Public reply or Internal note").selectOption("Internal note");
  await expect(page.getByRole("button", { name: "Add note" })).toBeVisible();
  await expect(page.getByLabel("Submit as")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Invoice copy" })).toBeVisible();
  await expect(page.getByText(/Ticket ID S-/)).toBeVisible();
  await expect(page.getByText(/Thread ID th-assigned/)).toBeVisible();
  await expect(page.getByText(/Via support@pixofix\.test/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Ticket context" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: /Open #S-\S+ BG/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Requester" })).toBeVisible();
  await expect(page.getByRole("button", { name: "take it" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Release" })).toHaveCount(0);
  const type = page.getByRole("combobox", { name: "Type" });
  await expect(type.getByRole("option", { name: "Internal communication" })).toHaveCount(1);
  await expect(type.getByRole("option", { name: "New order", exact: true })).toHaveCount(1);
  await expect(type.getByRole("option", { name: "Revision", exact: true })).toHaveCount(1);
  await expect(type.getByRole("option", { name: "System notification" })).toHaveCount(0);
  await expect(type.getByRole("option", { name: "OOO / Bounce" })).toHaveCount(0);
  await page.getByLabel("Public reply or Internal note").selectOption("Public reply");

  await page.getByLabel("Reply message").fill("We will send the invoice shortly.");
  await page.getByRole("button", { name: /^(Send|Save) reply/ }).click();
  await expect(page.getByText("We will send the invoice shortly.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Facebook" })).toHaveCount(2);
  await expect(page.getByText("https://www.facebook.com/pixofix/")).toHaveCount(0);

  await expect(page.getByLabel("Submit as")).toHaveValue("OPEN");
  await expect(page.getByRole("button", { name: "Submit", exact: true })).toBeDisabled();
  await page.getByLabel("Submit as").selectOption("PENDING_CUSTOMER");
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(page.getByRole("tab", { name: /Pending #S-\S+ BG/ })).toBeVisible();
});

test("Admin Support Desk shows Assignment and coverage, not grouped tables", async ({
  page,
}) => {
  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);

  await expect(page.getByRole("heading", { name: "Support Desk" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Assignment" }).first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Desk coverage" })).toBeVisible();
  await expect(page.getByText("Queue", { exact: false }).first()).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Desk coverage" }).getByText("No active executives to show."),
  ).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Desk coverage" }).locator("li").first(),
  ).toBeVisible();

  await expect(page.getByText("New and open")).toHaveCount(0);
  await expect(page.getByText("Live queue")).toHaveCount(0);
  const peek = page.getByRole("region", { name: "Queue peek" });
  await expect(peek.getByRole("tab")).toHaveCount(0);
  await expect(peek.getByText("Order desk seed ticket")).toHaveCount(0);
  await expect(page.locator("summary").filter({ hasText: "New" })).toHaveCount(0);
});

test("Admin bulk-edits a selected ticket and sees per-ticket failures", async ({
  page,
}) => {
  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);
  await page.goto("/workspace/tickets");
  await expect(page.getByRole("heading", { name: "Ticket Management" })).toBeVisible();
  const filters = page.getByRole("form", { name: "Filter this view" });
  await filters.getByLabel("Search tickets in this view").fill("Bulk edit sample");
  await filters.getByRole("button", { name: "Apply" }).click();

  const bulkBar = page.getByRole("region", { name: "Bulk actions" });
  await expect(bulkBar).toHaveCount(0);

  const row = page.getByRole("row").filter({ hasText: "Bulk edit sample" });
  await row.getByRole("checkbox").check();
  await expect(bulkBar).toBeVisible();
  await expect(bulkBar.getByText("1 selected")).toBeVisible();

  // Releasing queued work is rejected per ticket, with the number reported.
  await bulkBar.getByRole("button", { name: "Release" }).click();
  await expect(
    bulkBar.getByText("This ticket is already in the queue"),
  ).toBeVisible();
  await expect(bulkBar.getByText("1 selected")).toBeVisible();

  await bulkBar
    .getByLabel("Set priority for selected tickets")
    .selectOption("CRITICAL");
  await expect(bulkBar.getByText("1 of 1 updated")).toBeVisible();

  await expect(
    page
      .getByRole("row")
      .filter({ hasText: "Bulk edit sample" })
      .getByText("CRITICAL"),
  ).toBeVisible();
});

test("Executive Support Desk is Shift Play with a client-mail-only queue, not grouped tables", async ({ page }) => {
  await signIn(page, E2E_EXECUTIVE_EMPLOYEE_ID);

  await expect(page.getByRole("heading", { name: "Support Desk" })).toBeVisible();
  const queue = page.getByRole("region", { name: "Queue" });
  await expect(queue).toBeVisible();
  await expect(queue.getByRole("tab")).toHaveCount(0);
  await expect(page.getByText("Live queue")).toHaveCount(0);
  await expect(page.locator("summary").filter({ hasText: "New" })).toHaveCount(0);
});

test("Executive peek shows unassigned tickets as Claim-first, not as dead links", async ({
  page,
}) => {
  await signIn(page, E2E_EXECUTIVE_EMPLOYEE_ID);
  await page.goto("/workspace/support-desk?view=unassigned");

  const queue = page.getByRole("region", { name: "Queue" });
  await expect(queue).toBeVisible();
  const peek = queue.getByRole("article").first();
  await expect(queue).toContainText(/Claim this ticket to open it|Claim is available during your assigned shift/);
  await expect(peek.getByRole("link")).toHaveCount(0);
  await expect(peek.getByRole("button", { name: "Claim" })).toBeVisible();

  await page.goto("/workspace/support-desk");
  await expect(page.getByRole("heading", { name: "Support Desk" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Queue" })).toBeVisible();
  await expect(page.locator("summary").filter({ hasText: "New" })).toHaveCount(0);
});

test("Admin sees email-created tickets and can assign one", async ({ page }) => {
  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);
  await expect(page.getByRole("heading", { name: "Support Desk" })).toBeVisible();
  const peek = page.getByRole("region", { name: "Queue peek" });
  await expect(peek).toBeVisible();
  await expect(peek.getByRole("link", { name: "Open ticket" }).first()).toBeVisible();
  await expect(peek.getByRole("tab", { name: /Portal mail/ })).toHaveCount(0);
  await expect(
    page.getByLabel("Primary navigation").getByRole("link", { name: "Assignment" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Ticket Management" })).toBeVisible();

  await page.goto("/workspace/assignment");
  await expect(page).toHaveURL(/\/workspace\/assignment$/);
  await expect(page.getByRole("heading", { name: "Assignment" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Shift" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Current shift" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const queue = page.getByRole("region", { name: "Queue" });
  await expect(queue.getByText("Printer jam")).toBeVisible();
  await queue.getByRole("link", { name: "Printer jam" }).click();
  await expect(page).toHaveURL(/\/workspace\/tickets\/.+/);
  await expect(page.getByRole("heading", { name: /Printer jam/ })).toBeVisible();
  await page.goto("/workspace/assignment");
  const printerCard = queue.locator("li").filter({ hasText: "Printer jam" });
  await printerCard.getByText("Client mail").click();
  const dispatcher = page.getByRole("region", { name: "Assign selected ticket" });
  await dispatcher.locator("select[name='assigneeId']").selectOption({
    label: "E2E Busy Executive",
  });
  await dispatcher.getByRole("button", { name: "Assign" }).click();
  await expect(queue.getByText("Printer jam")).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: /E2E Busy Executive/ }),
  ).toContainText("Printer jam");

  await page.goto("/workspace/tickets");
  await expect(page.getByRole("heading", { name: "Ticket Management" })).toBeVisible();
  const filters = page.getByRole("form", { name: "Filter this view" });
  await filters.getByRole("textbox", { name: "Search tickets in this view" }).fill("Printer jam");
  await filters.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByRole("table").getByText("Printer jam")).toBeVisible();
});

test("File manager states that selected files remain in the local browser", async ({
  page,
}) => {
  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);
  await page.goto("/workspace/files");
  await expect(
    page.getByRole("heading", { name: "Upload / Download Manager" }),
  ).toBeVisible();
  await expect(
    page.getByText("Local browser only — files are not stored on the server."),
  ).toBeVisible();
  await expect(page.getByText("No local files selected yet.")).toBeVisible();
});

test("account menu opens the live SOP knowledge base", async ({ page }) => {
  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);
  await page.getByRole("button", { name: "Account menu for E2E Admin" }).click();
  await page.getByRole("menuitem", { name: "SOP" }).click();
  await expect(page).toHaveURL(/\/sop$/);
  await expect(page.getByRole("heading", { name: "SOP library" })).toBeVisible();
  await expect(page.getByText("SOP-CS-01")).toBeVisible();
});

test("Admin can open Roster, Leave inbox, and Attendance", async ({ page }) => {
  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);
  await page.goto("/roster");
  await expect(page.getByRole("heading", { name: "Current Roster" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reset" })).toHaveCount(0);
  const startThisWeek = page.getByRole("button", { name: "Start this week" });
  if (await startThisWeek.isVisible()) {
    await startThisWeek.click();
  }
  await expect(page.getByRole("heading", { name: "People" })).toBeVisible();
  const rosterNow = new Date();
  const rosterToday = calendarDateInTimeZone(rosterNow);
  const rosterWeek = weekBoundsContaining(rosterToday);
  const runningShiftBelongsToDisplayedWeek = liveShiftWindows(
    [...BASE_SHIFTS],
    rosterNow,
  ).current.some(
    (window) =>
      window.workDate.getTime() >= rosterWeek.weekStart.getTime() &&
      window.workDate.getTime() <= rosterWeek.weekEnd.getTime(),
  );
  if (runningShiftBelongsToDisplayedWeek) {
    await expect(page.getByText("Now", { exact: true }).first()).toBeVisible();
  } else {
    await expect(page.getByText("Now", { exact: true })).toHaveCount(0);
  }
  await expect(page.getByRole("link", { name: "Next week" })).toBeVisible();
  await page.getByRole("link", { name: "Next week" }).click();
  await expect(page.getByText("Now", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Next Week" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Import roster" })).toBeVisible();
  await expect(page.getByLabel("Choose Excel or CSV file")).toHaveCount(0);
  await page.getByRole("button", { name: "Import roster" }).click();
  await expect(page.getByRole("dialog", { name: "Import roster" })).toBeVisible();
  await expect(page.getByText("Choose Excel or CSV file")).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm import" })).toHaveCount(0);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("dialog", { name: "Import roster" })).toHaveCount(0);
  await page.getByRole("link", { name: "This week" }).click();

  await page.goto("/roster/overtime");
  await expect(page.getByRole("heading", { name: "Overtime", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Assign overtime" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Review overtime" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "No overtime recorded yet" })).toBeVisible();
  await page.getByRole("button", { name: "Assign overtime" }).click();
  await expect(page.getByRole("heading", { name: "Assign overtime" })).toBeVisible();
  await expect(page.getByLabel("Executive")).toBeVisible();
  await expect(page.getByLabel("Extra hours")).toHaveCount(0);
  await page.getByLabel("Executive").selectOption({
    label: `E2E Executive · ${E2E_EXECUTIVE_EMPLOYEE_ID}`,
  });
  await expect(
    page.getByText("This executive is not assigned to a shift this week."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();

  await page.goto("/leave");
  await expect(page.getByRole("heading", { name: "Review Requests" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Submit request" })).toHaveCount(0);
  await page.goto("/leave/balances");
  await expect(page.getByRole("heading", { name: "Balance + Holidays" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Holidays", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create holiday" })).toBeVisible();
  await page.getByRole("button", { name: "Create holiday" }).click();
  await page.getByRole("dialog").getByLabel("Date").fill("2026-11-04");
  await page.getByRole("dialog").getByLabel("Name").fill("E2E office closed");
  await page.getByRole("dialog").getByRole("button", { name: "Create holiday" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("E2E office closed")).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Remove E2E office closed" }).click();
  await expect(page.getByText("E2E office closed")).toHaveCount(0);
  await expect(page.getByRole("columnheader", { name: "Casual Leave" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Early Leave" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Edit leave limits for / }).first()).toBeVisible();
  await page.goto("/leave/history");
  await expect(page.getByRole("heading", { name: "Leave History" })).toBeVisible();

  await page.goto("/attendance");
  await expect(page.getByRole("heading", { name: "Day board" })).toBeVisible();
  await expect(
    page.getByRole("main").getByRole("article", { name: /^Present \d+$/ }),
  ).toBeVisible();
});

test("CS Executive can view roster and request leave, but not attendance", async ({
  page,
}) => {
  await signIn(page, E2E_EXECUTIVE_EMPLOYEE_ID);
  await page.goto("/roster/current");
  await expect(page.getByRole("heading", { name: "Current Roster" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reset" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Import roster" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "People" })).toHaveCount(0);
  await expect(page.getByText("Drop here to unassign")).toHaveCount(0);
  await page.getByRole("link", { name: "Next week" }).click();
  await expect(page.getByRole("button", { name: "Import roster" })).toHaveCount(0);
  await page.goto("/leave/requests");
  await expect(page.getByRole("heading", { name: "My requests" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Submit request" })).toBeVisible();
  await expect(page.getByRole("link", { name: "History", exact: true })).toBeVisible();
  await page.goto("/leave/history");
  await expect(page.getByRole("heading", { name: "Leave History" })).toBeVisible();
  await expect(page.locator("table").getByRole("cell", { name: "E2E Executive" })).toBeVisible();
  await expect(page.locator("table").getByRole("cell", { name: "E2E Password Change" })).toHaveCount(0);
  await page.goto("/leave/balances");
  await expect(page.getByRole("heading", { name: "Balance + Holidays" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Holidays", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create holiday" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Remove / })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Edit leave limits for / })).toHaveCount(0);
  await expect(
    page.locator("table").getByText(E2E_EXECUTIVE_EMPLOYEE_ID).first(),
  ).toBeVisible();
  await expect(page.locator("table").getByText(E2E_FORCE_CHANGE_EMPLOYEE_ID)).toHaveCount(0);
  await expect(page.getByRole("columnheader", { name: "Casual Leave" })).toBeVisible();
  await page.goto("/attendance");
  await expect(page).toHaveURL(/\/workspace\/support-desk\?notice=forbidden/);
  await page.goto("/roster/overtime");
  await expect(page).toHaveURL(/\/workspace\/support-desk\?notice=forbidden/);
});

test("Admin can browse Team profiles and open User Management", async ({
  page,
}) => {
  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);
  await page.goto("/team/profile");
  await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();
  const executiveButton = page.getByRole("button", {
    name: new RegExp(`E2E Executive #${E2E_EXECUTIVE_EMPLOYEE_ID}`),
  });
  await expect(executiveButton).toBeVisible();
  await executiveButton.click();
  await expect(page).toHaveURL(
    new RegExp(`/team/profile\\?member=${E2E_EXECUTIVE_EMPLOYEE_ID}$`),
  );
  await expect(page.getByRole("heading", { name: "E2E Executive" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Personal Information" })).toBeVisible();
  await expect(page.getByText("Security Settings")).toHaveCount(0);
  await expect(
    page.getByRole("main").getByText(E2E_EXECUTIVE_EMPLOYEE_ID, {
      exact: true,
    }),
  ).toBeVisible();

  await page.goto("/team/user-management");
  await expect(page.getByRole("heading", { name: "User Management" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add New User" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Active sessions" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Last active" })).toBeVisible();
  await expect(
    page.getByRole("table", { name: "User accounts" }).getByText(/^\d+ sessions?$/).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Change role" }).first().click();
  await expect(page.getByRole("heading", { name: "Change role" })).toBeVisible();
  await expect(page.getByLabel("New role")).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Reset password" }).first().click();
  await expect(page.getByRole("heading", { name: "Reset password" })).toBeVisible();
  await expect(page.getByLabel("New password", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Confirm new password")).toBeVisible();
  await expect(page.getByText(/Last changed|Never changed/)).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("button", { name: "Deactivate" }).first()).toBeVisible();
  await page.getByRole("button", { name: "Deactivate" }).first().click();
  await expect(page.getByRole("heading", { name: "Deactivate account" })).toBeVisible();
  await expect(
    page.getByLabel("Type Deactivate to confirm"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Deactivate this account" }),
  ).toBeDisabled();
  await page.getByLabel("Type Deactivate to confirm").fill("Deactivate");
  await expect(
    page.getByRole("button", { name: "Deactivate this account" }),
  ).toBeEnabled();
});

test("CS Executive cannot open Team", async ({ page }) => {
  await signIn(page, E2E_EXECUTIVE_EMPLOYEE_ID);
  await page.goto("/team/profile");
  await expect(page).toHaveURL(/\/workspace\/support-desk\?notice=forbidden/);
  await page.goto(`/team/profile/${E2E_ADMIN_EMPLOYEE_ID}`);
  await expect(page).toHaveURL(/\/workspace\/support-desk\?notice=forbidden/);
});

test("CS Executive sees only their own profile", async ({ page }) => {
  await signIn(page, E2E_EXECUTIVE_EMPLOYEE_ID);
  await page.goto("/profile");
  await expect(page.getByRole("heading", { name: "Profile", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "E2E Executive" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Personal Information" })).toBeVisible();
  await expect(page.getByRole("main").getByText(E2E_EXECUTIVE_EMPLOYEE_ID)).toBeVisible();
  await expect(page.getByText("Coming later")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit profile photo" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Edit Profile", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Edit Profile", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Request profile edit" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to list" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "E2E Admin" })).toHaveCount(0);
});

test("Admin cannot open the executive profile route", async ({ page }) => {
  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);
  await page.goto("/profile");
  await expect(page).toHaveURL(/\/workspace\/support-desk\?notice=forbidden/);
});

test("Admin can browse Clients and add an account", async ({ page }) => {
  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);
  await page.goto("/clients");
  await expect(page.getByRole("heading", { name: "Clients" })).toBeVisible();
  await expect(page.getByRole("link", { name: "BG" })).toBeVisible();
  await expect(page.getByText("Incomplete 1")).toBeVisible();
  await page.getByRole("link", { name: "Incomplete 1" }).click();
  await expect(page.getByRole("link", { name: "Hunny" })).toBeVisible();
  await expect(page.getByRole("link", { name: "BG" })).toHaveCount(0);

  await page.goto("/clients");
  await page.getByRole("link", { name: "BG" }).click();
  await expect(page.getByRole("heading", { name: "BG", level: 1 })).toBeVisible();
  await expect(page.getByText("Eve O'Connor")).toBeVisible();
  await expect(page.getByRole("link", { name: "eve.oconnor@birdygrey.com" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit client" })).toBeVisible();

  await page.goto("/clients/new");
  await page.getByLabel("Internal name").fill("E2E Studio");
  await page.getByLabel("Company name").fill("E2E Studio Ltd");
  await page.getByPlaceholder("Name").fill("Ada Example");
  await page.getByPlaceholder("Email").fill("ada@e2estudio.test");
  await page.getByRole("button", { name: "Create client" }).click();
  await expect(page.getByRole("heading", { name: "E2E Studio", level: 1 })).toBeVisible();
  await expect(page.getByText("Ada Example")).toBeVisible();
});

test("CS Executive can browse Clients but cannot add or edit", async ({ page }) => {
  await signIn(page, E2E_EXECUTIVE_EMPLOYEE_ID);
  await page.goto("/clients");
  await expect(page.getByRole("heading", { name: "Clients" })).toBeVisible();
  await expect(page.getByRole("link", { name: "BG" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Add client" })).toHaveCount(0);
  await page.getByRole("link", { name: "BG" }).click();
  await expect(page.getByRole("heading", { name: "BG", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit client" })).toHaveCount(0);
  await page.goto("/clients/new");
  await expect(page).toHaveURL(/\/workspace\/support-desk\?notice=forbidden/);
});

test("header Time zones groups clients by clock and links to the account card", async ({
  page,
}) => {
  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);
  await page.getByRole("button", { name: "Client time zones" }).click();
  const dialog = page.getByRole("dialog", { name: "Client time zones" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Bangladesh", { exact: true }).first()).toBeVisible();
  await expect(dialog.getByText("Los Angeles")).toBeVisible();
  await expect(dialog.getByText("Timezone not set")).toBeVisible();
  await expect(
    dialog.getByText("Open", { exact: true }).or(dialog.getByText("Sleeping", { exact: true })),
  ).toBeVisible();
  await expect(dialog.getByText("Unknown", { exact: true })).toBeVisible();
  await expect(dialog.getByText(/\d{1,2}:\d{2}:\d{2} (AM|PM)/).first()).toBeVisible();
  await expect(
    dialog.getByLabel("Day").or(dialog.getByLabel("Night")).first(),
  ).toBeVisible();
  await expect(dialog.getByRole("link", { name: "BG" })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Hunny" })).toBeVisible();
  await dialog.getByRole("link", { name: "BG" }).click();
  await expect(page).toHaveURL(/\/clients\/e2e-client-bg$/);
  await expect(page.getByRole("heading", { name: "BG", level: 1 })).toBeVisible();
});

test("CS Executive clocks in from the header identity chip when not rostered shows no shift", async ({
  page,
}) => {
  await signIn(page, E2E_EXECUTIVE_EMPLOYEE_ID);
  await page
    .getByRole("button", {
      name: `E2E Executive, CS Executive, ${E2E_EXECUTIVE_EMPLOYEE_ID}`,
    })
    .click();
  await expect(page.getByText("No shift to clock in.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Present" })).toHaveCount(0);
});

test("Admin header identity is not a clock control", async ({ page }) => {
  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);
  await expect(
    page.getByRole("button", {
      name: `E2E Admin, Administrator, ${E2E_ADMIN_EMPLOYEE_ID}`,
    }),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Present" })).toHaveCount(0);
});

test("Executive sees notification bell and list after seed assignment", async ({
  page,
}) => {
  await signIn(page, E2E_EXECUTIVE_EMPLOYEE_ID);
  const notificationsButton = page.getByRole("button", {
    name: /^Notifications(?:, \d+ unread)?$/,
  });
  await expect(notificationsButton).toBeVisible();
  await notificationsButton.click();
  const recentNotifications = page.getByRole("region", {
    name: "Recent notifications",
  });
  await expect(recentNotifications).toBeVisible();
  await recentNotifications.getByRole("link", { name: "View all" }).click();
  await expect(page).toHaveURL(/\/notifications$/);
  await expect(
    page.getByRole("heading", { name: "Notifications", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/Ticket assigned to you/i)).toBeVisible();
  await expect(page.getByText(/Invoice copy/)).toBeVisible();
});

test("Admin can open notifications", async ({ page }) => {
  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);
  await page.goto("/notifications");
  await expect(page).toHaveURL(/\/notifications$/);
  await expect(
    page.getByRole("heading", { name: "Notifications", exact: true }),
  ).toBeVisible();
});

test("Admin sees reply collision banner when executive is drafting", async ({
  browser,
}) => {
  const adminContext = await browser.newContext();
  const execContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  const execPage = await execContext.newPage();

  await signIn(adminPage, E2E_ADMIN_EMPLOYEE_ID);
  await signIn(execPage, E2E_EXECUTIVE_EMPLOYEE_ID);

  await openSeedTicket(execPage, "Invoice copy");
  await openSeedTicket(adminPage, "Invoice copy");

  await execPage.getByLabel("Reply message").fill("Drafting a reply for the client.");
  await expect(
    adminPage.getByText("E2E Executive is drafting a reply"),
  ).toBeVisible({ timeout: 10_000 });
  await expect(adminPage.getByRole("button", { name: /^(Send|Save) reply/ })).toBeDisabled();

  await adminContext.close();
  await execContext.close();
});

/** Shift Play is not a ticket browser; open seed tickets from Views search. */
async function openSeedTicket(
  page: import("@playwright/test").Page,
  subject: string,
) {
  await page.goto("/workspace/tickets");
  const filters = page.getByRole("form", { name: "Filter this view" });
  await filters.getByRole("textbox", { name: "Search tickets in this view" }).fill(subject);
  await filters.getByRole("button", { name: "Apply" }).click();
  await page.getByRole("table").getByRole("link", { name: subject }).click();
  await expect(page).toHaveURL(/\/workspace\/tickets\/.+/);
}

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
