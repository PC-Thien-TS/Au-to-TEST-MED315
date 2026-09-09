import { test } from '@playwright/test';
import { loginMed315 } from '../shared/auth';
import { openScreen } from '../shared/helpers';
import { cashierScreens } from '../shared/smoke-data';

test.describe('MED315 Cashier smoke', () => {
  for (const screen of cashierScreens) {
    test(`opens ${screen}`, async ({ page }) => {
      await loginMed315(page);
      await openScreen(page, 'Tiếp nhận', screen);
    });
  }
});
