import { test } from '@playwright/test';
import { loginMed315 } from '../shared/auth';
import { openScreen } from '../shared/helpers';
import { customerScreens } from '../shared/smoke-data';

test.describe('MED315 Customer and reception smoke', () => {
  for (const screen of customerScreens) {
    test(`opens ${screen}`, async ({ page }) => {
      await loginMed315(page);
      await openScreen(page, 'Khách hàng', screen);
    });
  }
});
