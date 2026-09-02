import { expect, test, type Page } from "@playwright/test";

import {
  E2E_HANDOVER_INCOMING_EMPLOYEE_ID,
  E2E_HANDOVER_OUTGOING_EMPLOYEE_ID,
  E2E_PASSWORD,
} from "./test-credentials";

test("handover blocks sign-off until the incoming executive accepts", async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const outgoingContext = await browser.newContext();
  const incomingContext = await browser.newContext();
  const outgoing = await outgoingContext.newPage();
  const incoming = await incomingContext.newPage();

  await signIn(outgoing, E2E_HANDOVER_OUTGOING_EMPLOYEE_ID);
  await outgoing
    .getByRole("button", {
      name: `E2E Outgoing Executive, CS Executive, ${E2E_HANDOVER_OUTGOING_EMPLOYEE_ID}`,
    })
    .click();
  await outgoing.getByRole("menuitem", { name: "Sign off" }).click();
  await expect(outgoing.getByRole("heading", { name: "Cannot sign off" })).toBeVisible();
  await outgoing.getByRole("link", { name: "Open handover" }).click();

  await expect(outgoing.getByRole("heading", { name: "Handover" }).first()).toBeVisible();
  await expect(outgoing.getByText("Handover acceptance test")).toBeVisible();
  await outgoing.locator("select[name='toUserId']").selectOption("e2e-handover-incoming");
  await outgoing.getByLabel("Still needs action").fill("Confirm the customer request and reply.");
  await outgoing.getByRole("button", { name: "Send for acknowledgment" }).click();
  await expect(outgoing.getByText(/Handover sent/)).toBeVisible();
  await expect(outgoing.getByText("Waiting for acknowledgment").first()).toBeVisible();

  await signIn(incoming, E2E_HANDOVER_INCOMING_EMPLOYEE_ID);
  await incoming.goto("/workspace/handover");
  await expect(incoming.getByText("Handover acceptance test").first()).toBeVisible();
  await incoming.getByRole("button", { name: "Accept handover" }).click();
  await expect(incoming.getByText("No handovers are waiting")).toBeVisible();
  await incoming.goto("/workspace/support-desk");
  await expect(incoming.getByText("Handover acceptance test").first()).toBeVisible();

  await outgoing.goto("/workspace/support-desk");
  await outgoing
    .getByRole("button", {
      name: `E2E Outgoing Executive, CS Executive, ${E2E_HANDOVER_OUTGOING_EMPLOYEE_ID}`,
    })
    .click();
  await outgoing.getByRole("menuitem", { name: "Sign off" }).click();
  await expect(outgoing.getByRole("heading", { name: "Sign off?" })).toBeVisible();
  await outgoing.getByRole("dialog").getByRole("button", { name: "Sign off" }).click();
  await expect(outgoing.getByRole("heading", { name: "Sign off?" })).toHaveCount(0);

  await outgoingContext.close();
  await incomingContext.close();
});

async function signIn(page: Page, employeeId: string) {
  await page.goto("/login");
  await page.getByLabel("Employee ID").fill(employeeId);
  await page.getByLabel("Password").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/workspace\/support-desk$/);
}
