import { expect, test } from "@playwright/test";

import {
  calendarDateInTimeZone,
  clockTimeInTimeZone,
  weekBoundsContaining,
} from "../../lib/hr/calendar";
import { BASE_SHIFTS } from "../../lib/roster/domain/base-shifts";
import { liveShiftWorkDate } from "../../lib/roster/domain/shift-clock";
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
  await expect(page.getByText("Invoice copy")).toBeVisible();
  await expect(page.getByText("VPN access request")).toHaveCount(0);

  await page.getByRole("row").filter({ hasText: "Invoice copy" }).getByRole("link").click();
  await expect(page.getByText("Please send the latest invoice.")).toBeVisible();
  await expect(page.getByText("First response needed")).toBeVisible();
  await expect(
    page.getByText("Nothing is sent automatically."),
  ).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "BG" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Regenerate" })).toBeVisible();
  await expect(
    page.getByText("Advisory AI is unavailable. Ticketing continues without it."),
  ).toBeVisible();
  await expect(page.getByText("payload.pdf · INFECTED")).toBeVisible();
  await expect(page.getByText("Download denied until the file is clean.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Download" })).toHaveCount(0);

  await expect(page.getByRole("button", { name: "Files received" })).toBeVisible();
  await page.getByRole("button", { name: "Files received" }).click();
  await expect(page.getByPlaceholder("Write a reply")).toHaveValue(
    "Well noted. We have received the files.",
  );
  await expect(page.getByRole("button", { name: "Add note" })).toBeVisible();

  await page.getByPlaceholder("Write a reply").fill("We will send the invoice shortly.");
  await page.getByRole("button", { name: "Send reply" }).click();
  await expect(page.getByText("We will send the invoice shortly.")).toBeVisible();
});

test("Admin sees email-created tickets and can assign one", async ({ page }) => {
  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);
  await expect(page.getByRole("heading", { name: "Support Desk" })).toBeVisible();
  await expect(page.getByText("Needs first response").first()).toBeVisible();
  await expect(page.getByText("VPN access request")).toBeVisible();
  await expect(page.getByText("Invoice copy")).toBeVisible();
  await expect(page.getByText("Printer jam")).toBeVisible();

  await expect(page.getByRole("link", { name: "Client mail" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Portal mail" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Assignment" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ticket Management" })).toBeVisible();

  await page.getByRole("link", { name: "Unassigned" }).click();
  await expect(page.getByRole("link", { name: "Open Assignment" })).toBeVisible();
  await expect(page.locator("select[name='assigneeId']")).toHaveCount(0);

  await page.goto("/workspace/assignment");
  await expect(page).toHaveURL(/\/workspace\/assignment$/);
  await expect(page.getByRole("heading", { name: "Assignment" })).toBeVisible();
  const queue = page.getByRole("region", { name: "Queue" });
  await expect(queue.getByText("Printer jam")).toBeVisible();
  const printerCard = queue.locator("li").filter({ hasText: "Printer jam" });
  await printerCard.locator("select[name='assigneeId']").selectOption({
    label: "E2E Busy Executive",
  });
  await printerCard.getByRole("button", { name: "Assign" }).click();
  await expect(queue.getByText("Printer jam")).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: /E2E Busy Executive/ }),
  ).toContainText("Printer jam");

  await page.goto("/workspace/tickets");
  await expect(page.getByRole("heading", { name: "Ticket Management" })).toBeVisible();
  await expect(page.getByText("Printer jam")).toBeVisible();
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
  await expect(page.getByRole("button", { name: "Reset" })).toBeVisible();
  const startThisWeek = page.getByRole("button", { name: "Start this week" });
  if (await startThisWeek.isVisible()) {
    await startThisWeek.click();
  }
  await expect(page.getByRole("heading", { name: "People" })).toBeVisible();
  const rosterNow = new Date();
  const rosterToday = calendarDateInTimeZone(rosterNow);
  const rosterWeek = weekBoundsContaining(rosterToday);
  const rosterClock = clockTimeInTimeZone(rosterNow);
  const runningShiftBelongsToDisplayedWeek = BASE_SHIFTS.some((shift) => {
    const workDate = liveShiftWorkDate(
      rosterToday,
      shift.startTime,
      shift.endTime,
      rosterClock,
    );
    return (
      workDate !== null &&
      workDate.getTime() >= rosterWeek.weekStart.getTime() &&
      workDate.getTime() <= rosterWeek.weekEnd.getTime()
    );
  });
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
  await expect(page.locator("table").getByRole("cell", { name: "E2E Executive" })).toBeVisible();
  await expect(page.locator("table").getByRole("cell", { name: "E2E Password Change" })).toBeVisible();
  await expect(page.getByRole("link", { name: "History", exact: true })).toBeVisible();

  await page.goto("/attendance");
  await expect(page.getByRole("heading", { name: "Attendance" })).toBeVisible();
  await expect(page.getByText(/Present \d+/)).toBeVisible();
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
  await expect(page.locator("table").getByText(E2E_EXECUTIVE_EMPLOYEE_ID)).toBeVisible();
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
  await expect(page.getByRole("link", { name: "E2E Executive" })).toBeVisible();
  await page.getByRole("link", { name: "E2E Executive" }).click();
  await expect(page).toHaveURL(new RegExp(`/team/profile/${E2E_EXECUTIVE_EMPLOYEE_ID}$`));
  await expect(page.getByRole("heading", { name: "E2E Executive" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Personal Information" })).toBeVisible();
  await expect(page.getByText("Security Settings")).toHaveCount(0);
  await expect(page.getByText(E2E_EXECUTIVE_EMPLOYEE_ID)).toBeVisible();

  await page.goto("/team/user-management");
  await expect(page.getByRole("heading", { name: "User Management" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add New User" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Active sessions" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Last active" })).toBeVisible();
  await expect(page.getByText("1 session").first()).toBeVisible();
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
  await expect(page.getByRole("button", { name: "Edit Profile" })).toHaveCount(0);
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
  await expect(
    page.getByRole("link", { name: /Notifications, \d+ unread/ }),
  ).toBeVisible();
  await page.getByRole("link", { name: /Notifications/ }).first().click();
  await expect(page).toHaveURL(/\/notifications$/);
  await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible();
  await expect(page.getByText(/Ticket assigned to you/i)).toBeVisible();
  await expect(page.getByText(/Invoice copy/)).toBeVisible();
});

test("Admin can open notifications", async ({ page }) => {
  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);
  await page.goto("/notifications");
  await expect(page).toHaveURL(/\/notifications$/);
  await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible();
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

  await execPage.getByRole("row").filter({ hasText: "Invoice copy" }).getByRole("link").click();
  await adminPage.getByRole("row").filter({ hasText: "Invoice copy" }).getByRole("link").click();

  await execPage.getByPlaceholder("Write a reply").fill("Drafting a reply for the client.");
  await expect(
    adminPage.getByText("E2E Executive is drafting a reply"),
  ).toBeVisible({ timeout: 10_000 });
  await expect(adminPage.getByRole("button", { name: "Send reply" })).toBeDisabled();

  await adminContext.close();
  await execContext.close();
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
