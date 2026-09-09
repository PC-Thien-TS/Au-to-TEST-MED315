import { test } from '@playwright/test';
import { loginMed315 } from '../shared/auth';
import { openScreen } from '../shared/helpers';
import { pharmacyScreens } from '../shared/smoke-data';

test.describe('MED315 Pharmacy smoke', () => {
  for (const screen of pharmacyScreens) {
    test(`opens ${screen}`, async ({ page }) => {
      await loginMed315(page);
      await openScreen(page, 'Nhà thuốc', screen);
    });
  }
});
