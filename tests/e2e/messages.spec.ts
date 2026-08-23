import { expect, test } from "@playwright/test";

import {
  E2E_ADMIN_EMPLOYEE_ID,
  E2E_EXECUTIVE_EMPLOYEE_ID,
  E2E_PASSWORD,
} from "./test-credentials";

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

test("Admin creates a channel, executives DM, mention and unread work", async ({
  page,
  browser,
}) => {
  page.on("dialog", (dialog) => dialog.accept());

  await signIn(page, E2E_ADMIN_EMPLOYEE_ID);
  await expect(page.getByRole("link", { name: "Messages" })).toBeVisible();
  await page.getByRole("link", { name: "Messages" }).click();
  await expect(page).toHaveURL(/\/workspace\/messages/);
  await page.getByRole("button", { name: "Add channels" }).click();
  await page.getByLabel("Channel name").fill("shift-handoff");
  await page.getByRole("button", { name: "Create channel" }).click();
  await expect(page.getByRole("heading", { name: "#shift-handoff" })).toBeVisible();
  const composer = page.getByPlaceholder(/Message #channel/);
  await composer.fill("Standup in 10 @all");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Standup in 10")).toBeVisible();

  const execContext = await browser.newContext();
  const execPage = await execContext.newPage();
  execPage.on("dialog", (dialog) => dialog.accept());
  try {
    await signIn(execPage, E2E_EXECUTIVE_EMPLOYEE_ID);
    const unreadResponse = await execPage.request.get(
      "/api/messages/unread-count",
    );
    expect(unreadResponse.ok()).toBeTruthy();
    const unreadBody: unknown = await unreadResponse.json();
    expect(
      typeof unreadBody === "object" &&
        unreadBody !== null &&
        "count" in unreadBody &&
        typeof unreadBody.count === "number" &&
        unreadBody.count > 0,
    ).toBeTruthy();
    const messagesLink = execPage.getByRole("link", { name: "Messages" });
    await expect(messagesLink).toBeVisible();
    await messagesLink.click();
    await expect(execPage).toHaveURL(/\/workspace\/messages/);
    await execPage.getByRole("button", { name: "shift-handoff" }).click();
    await expect(
      execPage.getByRole("heading", { name: "#shift-handoff" }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(execPage.getByText("Standup in 10")).toBeVisible({
      timeout: 20_000,
    });
    await execPage.getByRole("button", { name: "Direct messages" }).hover();
    await execPage
      .getByRole("button", { name: "New direct message" })
      .click({ force: true });
    await execPage
      .getByRole("option", { name: /E2E Admin · 9001/ })
      .click();
    await expect(
      execPage.getByRole("heading", { name: "E2E Admin" }),
    ).toBeVisible({ timeout: 20_000 });
    const execComposer = execPage.getByRole("textbox", { name: "Message text" });
    await execComposer.fill("Need cover tonight");
    await expect(execPage.getByRole("button", { name: "Send" })).toBeEnabled();
    await execPage.getByRole("button", { name: "Send" }).click();
    await expect(execPage.getByText("Need cover tonight")).toBeVisible({
      timeout: 20_000,
    });
  } finally {
    await execContext.close();
  }
});

async function signIn(
  page: import("@playwright/test").Page,
  employeeId: string,
) {
  await page.goto("/login");
  await page.getByLabel("Employee ID").fill(employeeId);
  await page.getByLabel("Password").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/workspace\/support-desk$/, { timeout: 30_000 });
}
