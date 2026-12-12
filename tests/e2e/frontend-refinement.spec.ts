import { expect, test, type Page } from '@playwright/test';
import { E2E_PASSWORD } from './test-credentials';

test.setTimeout(60000);

async function signIn(page: Page, employeeId = '9001') {
  await page.goto('/login');
  await page.getByLabel('Employee ID', { exact: true }).fill(employeeId);
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/support-desk$/, { timeout: 45000 });
  await expect(page.getByRole('heading', { name: 'Support Desk', exact: true })).toBeVisible();
}

test('mobile ticket keeps the editor reachable and its draft across pane changes', async ({ page }) => {
  await signIn(page, '9002');
  await page.getByRole('article').filter({ hasText: 'Invoice copy' }).getByRole('link', { name: 'Open ticket' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  const conversation = page.getByRole('button', { name: 'Conversation', exact: true });
  await expect(conversation).toBeVisible();
  const editor = page.getByRole('textbox', { name: /Reply body|Message|Reply/i }).first();
  await editor.fill('A draft that survives changing panes');
  await expect(editor).toBeInViewport({ ratio: 0.95 });
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  await expect(page.getByText('Requester', { exact: true }).first()).toBeInViewport();
  await conversation.click();
  await expect(editor).toHaveValue('A draft that survives changing panes');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

for (const viewport of [{ width: 720, height: 450 }, { width: 640, height: 360 }]) {
  test(`ticket reply remains usable in a short ${viewport.width}x${viewport.height} window`, async ({ page }) => {
    await signIn(page, '9002');
    await page.getByRole('article').filter({ hasText: 'Invoice copy' }).getByRole('link', { name: 'Open ticket' }).click();
    await page.setViewportSize(viewport);
    const editor = page.getByRole('textbox', { name: 'Reply message', exact: true });
    await editor.fill('A reply written in a short window');
    await expect(editor).toBeInViewport({ ratio: 0.95 });
    await expect(editor).toBeFocused();
    await page.getByRole('button', { name: 'Properties', exact: true }).click();
    await page.getByRole('button', { name: 'Conversation', exact: true }).click();
    await expect(editor).toHaveValue('A reply written in a short window');
    const footer = page.locator('#ticket-workspace-footer');
    await expect(footer.getByRole('button', { name: /Save reply|Send reply/ })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
  });
}

test('account dialog enters and contains focus then restores its trigger', async ({ page }) => {
  await signIn(page);
  await page.goto('/team/user-management');
  const trigger = page.getByRole('button', { name: 'Add New User' });
  await trigger.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect.poll(() => dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
  for (let index = 0; index < 18; index++) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('mobile navigation closes with Escape and restores focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  const trigger = page.getByRole('button', { name: 'Open navigation' });
  await trigger.click();
  await expect(page.getByRole('dialog', { name: 'Navigation' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('assignment card selection works with the keyboard', async ({ page }) => {
  await signIn(page);
  await page.goto('/workspace/assignment');
  const card = page.getByRole('option').first();
  await card.focus();
  await page.keyboard.press('Space');
  await expect(card).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('region', { name: 'Assign selected ticket' })).toContainText(/#S-\d+\s+selected/);
});

test('roster has a usable phone calendar and a labeled non-drag assignment path', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await page.goto('/roster/current');
  const form = page.getByRole('form', { name: 'Assign roster shift' });
  await expect(form).toBeVisible();
  await expect(form.getByLabel('Executive', { exact: true })).toBeVisible();
  await expect(form.getByLabel('Work date', { exact: true })).toBeVisible();
  await expect(form.getByLabel('Shift', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('leave fields have persistent names and the queue explains eligibility', async ({ page }) => {
  await signIn(page, '9002');
  await expect(page.getByRole('region', { name: 'Queue', exact: true })).toContainText(/assigned shift|approved overtime/i);
  await page.goto('/leave/requests');
  const form = page.getByRole('form', { name: 'New leave request' });
  await expect(form.getByLabel('Leave type', { exact: true })).toBeVisible();
  await expect(form.getByLabel('Start date', { exact: true })).toBeVisible();
  await expect(form.getByLabel('End date', { exact: true })).toBeVisible();
  await expect(form.getByLabel('Reason', { exact: true })).toBeVisible();
});

test('Views filters and contact rows expose their purposes', async ({ page }) => {
  await signIn(page);
  await page.goto('/workspace/tickets');
  const filters = page.getByRole('form', { name: 'Filter this view' });
  for (const name of ['Status', 'Priority', 'Mailbox', 'Tag']) await expect(filters.getByLabel(name, { exact: true })).toBeVisible();
  await page.goto('/clients/new');
  await expect(page.getByLabel('Contact name 1', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Contact email 1', { exact: true })).toBeVisible();
});

test('document titles describe the current workspace and skip link reaches main', async ({ page }) => {
  await signIn(page);
  await expect(page).toHaveTitle(/Support Desk.*TUUO/);
  await page.goto('/clients');
  await expect(page).toHaveTitle(/Clients.*TUUO/);
  const skip = page.getByRole('link', { name: 'Skip to main content' });
  await skip.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
});

test('a slow message sync stays single-flight and refreshes after completion', async ({ page }) => {
  await signIn(page);
  await page.goto('/workspace/messages');
  await page.getByRole('button', { name: 'Add channels' }).click();
  await page.getByLabel('Channel name').fill(`ui-refinement-${Date.now()}`);
  await page.getByRole('button', { name: 'Create channel', exact: true }).click();
  await expect(page.getByPlaceholder(/Message #channel/)).toBeVisible();
  let active = 0;
  let maximum = 0;
  let completed = 0;
  await page.route('**/api/messages/sync?**', async route => {
    active += 1;
    maximum = Math.max(maximum, active);
    try {
      const response = await route.fetch();
      await new Promise(resolve => setTimeout(resolve, 1400));
      await route.fulfill({ response });
      completed += 1;
    } finally { active -= 1; }
  });
  await expect.poll(() => completed, { timeout: 10000 }).toBeGreaterThanOrEqual(2);
  expect(maximum).toBe(1);
  await page.unrouteAll({ behavior: 'wait' });
});

test('search discards a response for an edited query and clears pending state', async ({ page }) => {
  await signIn(page);
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/global-search?**', async route => {
    await held;
    await route.fulfill({ json: { results: [{ id: 'stale', category: 'Page', title: 'Old result', subtitle: '', href: '/clients' }] } });
  });
  await page.getByRole('button', { name: 'Open system search' }).click();
  const input = page.getByRole('searchbox', { name: 'Search across the system' });
  await input.fill('old');
  const requested = page.waitForRequest('**/api/global-search?**');
  await input.press('Enter');
  await requested;
  await input.fill('new');
  release();
  await expect(page.getByRole('status').filter({ hasText: 'Searching' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Old result' })).toHaveCount(0);
  await input.press('Escape');
  await expect(page.getByRole('button', { name: 'Open system search' })).toBeFocused();
  await page.unrouteAll({ behavior: 'wait' });
});

test('Add New User creates the default CS executive role', async ({ page }) => {
  await signIn(page);
  await page.goto('/team/user-management');
  await page.getByRole('button', { name: 'Add New User', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const employeeId = `91${Date.now().toString().slice(-5)}`;
  await dialog.getByLabel('Name', { exact: true }).fill('UI Refinement Executive');
  await dialog.getByLabel('Employee ID', { exact: true }).fill(employeeId);
  await dialog.getByLabel('Designation', { exact: true }).fill('CS Executive');
  await dialog.getByLabel('Temporary password', { exact: true }).fill(E2E_PASSWORD);
  await dialog.getByLabel('Confirm password', { exact: true }).fill(E2E_PASSWORD);
  await dialog.getByRole('button', { name: 'Create User', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('row').filter({ hasText: employeeId })).toContainText('CS Executive');
});

test('roster assigns and removes a shift through the non-drag controls', async ({ page }) => {
  await signIn(page);
  await page.goto('/roster/current');
  const form = page.getByRole('form', { name: 'Assign roster shift' });
  const date = await form.getByLabel('Work date', { exact: true }).getAttribute('min');
  if (!date) throw new Error('No assignment start date');
  await form.getByLabel('Executive', { exact: true }).selectOption('e2e-executive');
  await form.getByLabel('Work date', { exact: true }).fill(date);
  await form.getByLabel('Shift', { exact: true }).selectOption({ label: 'Morning' });
  await form.getByRole('button', { name: 'Assign shift', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Shift assigned.' })).toBeVisible();
  const remove = page.getByRole('button', { name: `Remove E2E Executive from ${date}`, exact: true });
  await expect(remove).toBeVisible();
  await remove.click();
  await expect(page.getByRole('status').filter({ hasText: 'Assignment removed.' })).toBeVisible();
  await expect(remove).toHaveCount(0);
});
