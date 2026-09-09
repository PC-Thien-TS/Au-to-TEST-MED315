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

export async function grantMed315Permissions(page: Page): Promise<void> {
  await page.context().grantPermissions(
    ['local-network-access'],
    { origin: new URL(med315Config.baseUrl).origin }
  );
}

export async function loginMed315(page: Page): Promise<void> {
  if (!med315Config.password) {
    throw new Error('MED315_PASSWORD is required for MED315 smoke tests.');
  }
  if (!med315Config.username) {
    throw new Error('MED315_USERNAME is required for MED315 smoke tests.');
  }

  // The application hides its desktop layout below the lg breakpoint.
  // Maximizing a headless browser does not guarantee a desktop viewport.
  await page.setViewportSize({ width: 1440, height: 900 });
  await grantMed315Permissions(page);
  await page.goto(`${med315Config.baseUrl}/login`);
  await page.getByRole('textbox', { name: 'Tên tài khoản' }).fill(med315Config.username);
  await page.getByRole('textbox', { name: 'Mật khẩu' }).fill(med315Config.password);
  await page.getByRole('combobox', { name: 'Chọn công ty' }).click();
  await page.getByRole('option', { name: med315Config.company }).click();
  await page.getByRole('combobox', { name: 'Chọn phòng khám' }).click();
  await page.getByRole('option', { name: med315Config.branch }).click();
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page).not.toHaveURL(/\/login/i);
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeHidden();
  await expect(page.getByRole('menuitem', { name: 'Hệ thống', exact: true })).toBeVisible({ timeout: 20_000 });
}
