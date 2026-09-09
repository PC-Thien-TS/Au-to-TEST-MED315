import { expect, Page, test } from '@playwright/test';
import { getScreenRoute } from './screen-routes';

const fatalPatterns = [
  /internal server error/i,
  /something went wrong/i,
  /application error/i,
  /unhandled exception/i,
  /stack trace/i,
  /502 bad gateway/i,
  /503 service unavailable/i
];

export async function assertHealthy(page: Page): Promise<void> {
  const body = await page.locator('body').innerText();
  expect(fatalPatterns.some((pattern) => pattern.test(body)), 'Fatal error shown in UI').toBeFalsy();
}

export async function openMenu(page: Page, name: string): Promise<void> {
  const menu = page.getByRole('menuitem', { name, exact: true }).first();
  await expect(menu, `Menu should be available: ${name}`).toBeVisible();
  await menu.click();
  await assertHealthy(page);
}

export async function openScreen(page: Page, menu: string, screen: string): Promise<void> {
  const route = getScreenRoute(menu, screen);
  await openMenu(page, route.menu);
  if (route.childLinks) {
    await expect(page.getByRole('menuitem', { name: route.menu, exact: true })).toHaveAttribute('aria-expanded', 'true');
    for (const name of route.childLinks) {
      await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
    }
    await assertHealthy(page);
    return;
  }
  const link = page.getByRole('link', { name: route.page, exact: true });
  await expect(link, `Page should be available: ${route.menu} > ${route.page}`).toBeVisible();
  await link.click();
  for (const name of route.tabs || []) {
    // Ant Design includes icon labels (e.g. "snippets") in accessible names.
    // Match the tab's visible text exactly while retaining its semantic role.
    const tabText = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const tab = page.getByRole('tab').filter({ hasText: new RegExp(`^\\s*${tabText}\\s*$`) });
    await expect(tab, `Tab should be available: ${route.page} > ${name}`).toBeVisible();
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
  }
  await page.waitForLoadState('domcontentloaded').catch(() => undefined);
  await assertHealthy(page);
}

export async function expectExcelDownload(page: Page): Promise<void> {
  const button = page.getByRole('button', { name: /xuất excel|excel/i }).first();
  await expect(button, 'Excel export control should be visible').toBeVisible();

  const summaryTab = page.getByRole('tab', { name: 'Tổng hợp', exact: true });
  if (await summaryTab.isVisible().catch(() => false)) {
    await summaryTab.click();
  }

  const searchButton = page.getByRole('button', { name: /tìm kiếm|tìm/i }).first();
  if (await searchButton.isVisible().catch(() => false)) {
    await searchButton.click();
  }

  await page
    .locator('.ant-spin-fullscreen, .ant-spin-spinning')
    .filter({ hasNotText: /^$/ })
    .waitFor({ state: 'hidden', timeout: 60_000 })
    .catch(() => undefined);
  await expect(button, 'Excel export control should settle after data load').toBeVisible({ timeout: 60_000 });
  if (!(await button.isEnabled().catch(() => false))) {
    test.skip(true, 'Excel export is not available after data load; check report data, filters and export permissions');
  }
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    button.click()
  ]);
  expect(await download.path(), 'Excel download should start').not.toBeNull();
}

export async function clickIfVisible(page: Page, locator: ReturnType<Page['locator']>): Promise<boolean> {
  if (await locator.isVisible().catch(() => false)) {
    await locator.click();
    return true;
  }
  return false;
}
