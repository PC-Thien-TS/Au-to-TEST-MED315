import { expect, Page } from '@playwright/test';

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
  await expect(page).not.toHaveURL(/\/login/i);
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeHidden();
  await expect(page.getByRole('menuitem', { name: 'Hệ thống', exact: true })).toBeVisible({ timeout: 20_000 });
}

export async function authenticateMed315(page: Page): Promise<void> {
  const credentials = validateMed315Credentials();

  await page.setViewportSize({ width: 1440, height: 900 });
  await grantMed315Permissions(page);
  await page.goto(`${med315Config.baseUrl}/login`);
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
  await page.goto(med315Config.baseUrl);
  await assertMed315Authenticated(page);
}
