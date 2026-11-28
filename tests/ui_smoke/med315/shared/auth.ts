import { expect, Page } from '@playwright/test';
import { retryInitialReadiness } from './auth-readiness.cjs';

function environment(name: string): string | undefined {
  return (globalThis as typeof globalThis & {
    process?: { env?: Record<string, string | undefined> };
  }).process?.env?.[name];
}

export const med315Config = {
  baseUrl: environment('MED315_BASE_URL') || environment('BASE_URL') || 'https://phongkham-stag.315healthcare.com',
  username: environment('MED315_USERNAME') || environment('MED315_USER') || environment('API_USER'),
  password: environment('MED315_PASSWORD') || environment('MED315_PASS') || environment('API_PASS'),
  company: environment('MED315_COMPANY') || 'Công ty Cổ phần Y tế Chấn Văn',
  branch: environment('MED315_BRANCH') || 'Lý Thường Kiệt - Nhi Full'
};

export function validateMed315Credentials(): { username: string; password: string } {
  const missing: string[] = [];
  if (!med315Config.username?.trim()) {
    missing.push('MED315_USERNAME (aliases: MED315_USER, API_USER)');
  }
  if (!med315Config.password?.trim()) {
    missing.push('MED315_PASSWORD (aliases: MED315_PASS, API_PASS)');
  }
  if (missing.length > 0) {
    throw new Error(`Missing required MED315 credential variables: ${missing.join(', ')}`);
  }
  return {
    username: med315Config.username as string,
    password: med315Config.password as string
  };
}

export async function grantMed315Permissions(page: Page): Promise<void> {
  await page.context().grantPermissions(
    ['local-network-access'],
    { origin: new URL(med315Config.baseUrl).origin }
  );
}

export async function assertMed315Authenticated(page: Page): Promise<void> {
  try {
    await expect(page.getByRole('menuitem', { name: 'Hệ thống', exact: true })).toBeVisible({ timeout: 20_000 });
  } catch (error) {
    const loginVisible = await page.getByRole('button', { name: 'Đăng nhập', exact: true }).isVisible().catch(() => false);
    if (loginVisible) throw new Error('BLOCKED_AUTHENTICATION: login UI remains visible after authentication.');
    throw error;
  }
  await expect(page).not.toHaveURL(/\/login/i);
}

async function navigateAndWaitForUi(page: Page, url: string, ready: () => Promise<void>): Promise<void> {
  const diagnostics = { failedScripts: 0, failedOther: 0, consoleErrors: 0, scriptsRequested: 0, scriptsResponded: 0 };
  let attempts = 0;
  const onRequest = (request: { resourceType(): string }) => { if (request.resourceType() === 'script') diagnostics.scriptsRequested++; };
  const onResponse = (response: { request(): { resourceType(): string } }) => {
    if (response.request().resourceType() === 'script') diagnostics.scriptsResponded++;
  };
  const onFailed = (request: { resourceType(): string }) => {
    if (request.resourceType() === 'script') diagnostics.failedScripts++;
    else diagnostics.failedOther++;
  };
  const onConsole = (message: { type(): string }) => { if (message.type() === 'error') diagnostics.consoleErrors++; };
  page.on('request', onRequest);
  page.on('response', onResponse);
  page.on('requestfailed', onFailed);
  page.on('console', onConsole);
  try {
    await retryInitialReadiness(
      async number => {
        attempts = number;
        const response = await page.goto(url, { waitUntil: 'commit', timeout: 25_000 });
        if (response && [401, 403].includes(response.status())) {
          throw new Error(`BLOCKED_AUTHORIZATION: navigation returned HTTP ${response.status()}`);
        }
        await ready();
      },
      async error => {
        if (error instanceof Error && error.message.includes('BLOCKED_AUTHORIZATION:')) return 'PERMISSION_DENIED';
        const loginVisible = await page.getByRole('button', { name: 'Đăng nhập', exact: true }).isVisible().catch(() => false);
        return loginVisible && !url.endsWith('/login') ? 'AUTH_EXPIRED' : 'ENVIRONMENT_TRANSIENT';
      },
      (attempt, classification) => {
        if (classification !== 'READY') {
          console.warn(`MED315_READINESS attempt=${attempt} classification=${classification} host=${new URL(url).hostname} failedRequests=${diagnostics.failedScripts + diagnostics.failedOther} consoleErrors=${diagnostics.consoleErrors}`);
        }
      }
    );
  } catch (error) {
    const state = await page.evaluate(() => document.readyState).catch(() => 'unavailable');
    const loginVisible = await page.getByRole('button', { name: 'Đăng nhập', exact: true }).isVisible().catch(() => false);
    const menuVisible = await page.getByRole('menuitem', { name: 'Hệ thống', exact: true }).isVisible().catch(() => false);
    const category = error instanceof Error && error.message.includes('BLOCKED_AUTHORIZATION:') ? 'BLOCKED_AUTHORIZATION' :
      loginVisible && !url.endsWith('/login') ? 'AUTH_EXPIRED' : 'BLOCKED_ENVIRONMENT';
    const currentUrl = page.url() === 'about:blank' ? url : page.url();
    const safeUrl = new URL(currentUrl);
    throw new Error(`${category}: initial MED315 UI readiness failed (url=${safeUrl.origin}${safeUrl.pathname}, readyState=${state}, loginVisible=${loginVisible}, menuVisible=${menuVisible}, attempts=${attempts}, diagnostics=${JSON.stringify(diagnostics)}): ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    page.off('request', onRequest);
    page.off('response', onResponse);
    page.off('requestfailed', onFailed);
    page.off('console', onConsole);
  }
}

export async function authenticateMed315(page: Page): Promise<void> {
  const credentials = validateMed315Credentials();

  await page.setViewportSize({ width: 1440, height: 900 });
  await grantMed315Permissions(page);
  await navigateAndWaitForUi(page, `${med315Config.baseUrl}/login`, async () => {
    await expect(page.getByRole('textbox', { name: 'Tên tài khoản' })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByRole('textbox', { name: 'Mật khẩu' })).toBeEnabled();
  });
  await page.getByRole('textbox', { name: 'Tên tài khoản' }).fill(credentials.username);
  await page.getByRole('textbox', { name: 'Mật khẩu' }).fill(credentials.password);
  await page.getByRole('combobox', { name: 'Chọn công ty' }).click();
  await page.getByRole('option', { name: med315Config.company }).click();
  await page.getByRole('combobox', { name: 'Chọn phòng khám' }).click();
  await page.getByRole('option', { name: med315Config.branch }).click();
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await assertMed315Authenticated(page);
}

export async function loginMed315(page: Page): Promise<void> {
  // Each test context starts with the environment-specific storageState created
  // by global setup. Keep this helper name so all existing smoke cases retain
  // their current structure while avoiding a repeated full UI login.
  await page.setViewportSize({ width: 1440, height: 900 });
  await grantMed315Permissions(page);
  await navigateAndWaitForUi(page, med315Config.baseUrl, async () => {
    await expect(page.getByRole('menuitem', { name: 'Hệ thống', exact: true })).toBeVisible({ timeout: 25_000 });
  });
  await assertMed315Authenticated(page);
}
