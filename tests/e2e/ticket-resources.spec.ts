import { expect, test, type Page } from "@playwright/test";

import { E2E_ADMIN_EMPLOYEE_ID, E2E_PASSWORD } from "./test-credentials";

const resourceUrl = "https://files.example.com/review?token=client-secret&version=2";

async function openResources(page: Page, ticketId = "e2e-resource-ticket") {
  await page.goto("/login");
  await page.getByLabel("Employee ID").fill(E2E_ADMIN_EMPLOYEE_ID);
  await page.getByLabel("Password").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/workspace\/support-desk$/);
  await page.goto(`/workspace/tickets/${ticketId}`);
  await page.getByRole("button", { name: "Attachments", exact: true }).click();
  return page.locator("#ticket-customer-context");
}

test("resources separate client mail, held replies and unverified originals", async ({ page }, testInfo) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.addInitScript(() => localStorage.setItem("tuuo-theme", "light"));
  const context = await openResources(page);
  const client = context.getByRole("tab", { name: "Client 3", exact: true });
  const ours = context.getByRole("tab", { name: "Our side 2", exact: true });
  await expect(client).toHaveAttribute("aria-selected", "true");
  await expect(context.getByText("body-screenshot.png", { exact: true })).toBeVisible();
  await expect(context.getByText("gmail-signature-logo.png", { exact: true })).toHaveCount(0);
  await expect(context.getByRole("link", { name: "Open Client reference" })).toHaveAttribute("href", resourceUrl);
  await expect(context.getByRole("link", { name: "Open Client reference" })).toHaveAttribute("rel", "noopener noreferrer");
  await expect(context.getByText("signature.example.com")).toHaveCount(0);
  await expect(context.getByText("blocked-resource.pdf", { exact: true })).toBeVisible();
  await expect(context.getByRole("link", { name: "Download blocked-resource.pdf" })).toHaveCount(0);
  await expect(context.getByRole("button", { name: "Preview blocked-resource.pdf" })).toHaveCount(0);

  const search = context.getByRole("searchbox", { name: "Search files and links" });
  await search.fill("client-secret");
  await expect(context.getByRole("link", { name: "Open Client reference" })).toBeVisible();
  await expect(context.getByText("body-screenshot.png", { exact: true })).toHaveCount(0);
  await expect(client).toHaveText("Client 3");
  await search.fill("NO SUCH RESOURCE");
  await expect(context.getByText("No files or links match your search.")).toBeVisible();
  await search.fill("BODY-SCREENSHOT");
  await expect(context.getByRole("button", { name: "Preview body-screenshot.png" })).toBeVisible();
  await search.clear();

  await client.focus();
  await page.keyboard.press("ArrowRight");
  await expect(ours).toBeFocused();
  await expect(ours).toHaveAttribute("aria-selected", "true");
  await expect(context.getByText("held-proof.pdf", { exact: true })).toBeVisible();
  await expect(context.getByText(/Not sent/)).toHaveCount(2);
  await expect(context.getByText("internal-only.pdf", { exact: true })).toHaveCount(0);
  await expect(context.getByText("internal.example.com")).toHaveCount(0);
  await page.keyboard.press("Home");
  await expect(client).toBeFocused();
  await page.keyboard.press("End");
  await expect(ours).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(client).toBeFocused();

  const older = context.getByText(/Older files — source unverified/);
  await expect(context.getByText("older-unverified.pdf", { exact: true })).toBeHidden();
  await older.click();
  await expect(context.getByRole("link", { name: "Download older-unverified.pdf" })).toHaveAttribute("href", /\/api\/tickets\/attachments\/.+\?download=1$/);
  const historical = context.locator("details").filter({ has: page.getByText(/Older files — source unverified/) });
  await expect(historical).toHaveCount(1);
  await expect(historical.getByRole("img")).toHaveCount(0);
  await expect(historical.getByRole("button", { name: /View email/ })).toHaveCount(0);
  await client.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("resources-desktop.png") });

  await ours.click();
  await page.reload();
  await page.getByRole("button", { name: "Attachments", exact: true }).click();
  await expect(context.getByRole("tab", { name: "Our side 2", exact: true })).toHaveAttribute("aria-selected", "true");
});

test("resource links copy their full token URL and navigate to each source email", async ({ page, context: browserContext }) => {
  await browserContext.grantPermissions(["clipboard-read", "clipboard-write"]);
  const context = await openResources(page);
  await context.getByRole("button", { name: "Copy link to Client reference" }).click();
  await expect(context.getByRole("status")).toHaveText("Link copied.");
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(resourceUrl);
  const linkRow = context.getByRole("listitem").filter({ has: page.getByRole("link", { name: "Open Client reference" }) });
  await linkRow.getByRole("button", { name: /View email from reviewer@example.com/ }).click();
  await expect(page.locator("#ticket-message-e2e-resource-second-inbound")).toBeFocused();
  await linkRow.getByText("1 more email", { exact: true }).click();
  await linkRow.getByRole("button", { name: /View email from resources@example.com/ }).click();
  await expect(page.locator("#ticket-message-e2e-resource-inbound")).toBeFocused();
});

test("failed clipboard access gives useful accessible feedback", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => { throw new Error("Clipboard unavailable"); } } });
  });
  const context = await openResources(page);
  await context.getByRole("button", { name: "Copy link to Client reference" }).click();
  await expect(context.getByRole("status")).toHaveText("Could not copy. Open the link and copy its address.");
});

test("empty sides stay usable when session storage is unavailable", async ({ page }) => {
  await page.addInitScript(() => {
    const originalGet = Storage.prototype.getItem;
    const originalSet = Storage.prototype.setItem;
    Storage.prototype.getItem = function (key) {
      if (key.startsWith("ticket-resources:")) throw new Error("Storage unavailable");
      return originalGet.call(this, key);
    };
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("ticket-resources:")) throw new Error("Storage unavailable");
      return originalSet.call(this, key, value);
    };
  });
  const context = await openResources(page, "e2e-resource-empty");
  await expect(context.getByRole("tab", { name: "Client 0", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(context.getByText("No client files or links yet.")).toBeVisible();
  const ours = context.getByRole("tab", { name: "Our side 0", exact: true });
  await ours.click();
  await expect(ours).toHaveAttribute("aria-selected", "true");
  await expect(context.getByText("No files or links from our side yet.")).toBeVisible();
});

test("image preview traps focus, closes with Escape and fits narrow dark layout", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  await page.addInitScript(() => localStorage.setItem("tuuo-theme", "dark"));
  const context = await openResources(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const preview = context.getByRole("button", { name: "Preview body-screenshot.png" });
  const thumbnail = context.locator('img[src*="/api/tickets/attachments/"]');
  await expect(thumbnail).toHaveCount(1);
  await expect(thumbnail).toHaveAttribute("loading", "lazy");
  await expect(thumbnail).toHaveAttribute("width", "40");
  await preview.click();
  const dialog = page.getByRole("dialog", { name: "Preview body-screenshot.png" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("img", { name: "body-screenshot.png", exact: true })).toBeVisible();
  const close = dialog.getByRole("button", { name: "Close image preview" });
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("link", { name: "Download body-screenshot.png" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(preview).toBeFocused();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Client context", exact: true }).click();
  await context.getByRole("tab", { name: "Client 3", exact: true }).scrollIntoViewIfNeeded();
  await expect(context.getByRole("searchbox", { name: "Search files and links" })).toBeVisible();
  expect(await context.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("resources-narrow-dark.png"), fullPage: true });
  await preview.click();
  await expect(dialog).toBeVisible();
  const bounds = await dialog.boundingBox();
  expect(bounds?.width).toBeLessThanOrEqual(390);
  await page.keyboard.press("Escape");
  await context.getByRole("button", { name: /View email from resources@example.com/ }).first().click();
  await expect(page.getByRole("button", { name: "Conversation", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#ticket-message-e2e-resource-inbound")).toBeFocused();
});
