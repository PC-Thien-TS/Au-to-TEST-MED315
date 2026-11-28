import { test, expect } from '@playwright/test';

test('QA login navigation without authentication', async ({ page }, testInfo) => {
  const target = 'https://devmeta.315healthcare.com/login';
  const failed: string[] = [];
  const badStatuses: number[] = [];
  let consoleErrors = 0;
  page.on('requestfailed', request => {
    if (new URL(request.url()).hostname === 'devmeta.315healthcare.com') {
      failed.push(`${request.method()} ${request.resourceType()} ${request.failure()?.errorText || 'unknown'}`);
    }
  });
  page.on('response', response => {
    if (response.status() >= 400 && new URL(response.url()).hostname === 'devmeta.315healthcare.com') {
      badStatuses.push(response.status());
    }
  });
  page.on('console', message => { if (message.type() === 'error') consoleErrors++; });
  const response = await page.goto(target, { waitUntil: 'commit', timeout: 20_000 });
  console.log(`NAV commit status=${response?.status() ?? 'none'} host=${new URL(page.url()).hostname}`);
  let loaded = true;
  try { await page.waitForLoadState('domcontentloaded', { timeout: 20_000 }); }
  catch { loaded = false; }
  const readyState = await page.evaluate(() => document.readyState).catch(() => 'unavailable');
  console.log(`NAV domcontentloaded=${loaded} readyState=${readyState} finalHost=${new URL(page.url()).hostname} failed=${JSON.stringify(failed)} httpErrors=${JSON.stringify(badStatuses)} consoleErrorCount=${consoleErrors}`);
  await expect(page).toHaveURL(/devmeta\.315healthcare\.com/);
  await page.screenshot({ path: testInfo.outputPath('qa-login.png') });
  expect(loaded, 'DOMContentLoaded should fire').toBe(true);
});
