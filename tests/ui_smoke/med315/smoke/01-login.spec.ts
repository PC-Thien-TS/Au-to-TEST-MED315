import { test, expect } from '@playwright/test';
import { loginMed315 } from '../shared/auth';

test('MED315 login opens and authenticates', async ({ page }) => {
  await loginMed315(page);
  await expect(page.getByText('Hệ thống', { exact: true })).toBeVisible();
});
