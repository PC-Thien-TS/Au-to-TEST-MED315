import { test } from '@playwright/test';
import { loginMed315 } from '../shared/auth';
import { openScreen } from '../shared/helpers';
import { warehouseScreens } from '../shared/smoke-data';

test.describe('MED315 Warehouse smoke', () => {
  for (const screen of warehouseScreens) {
    test(`opens ${screen}`, async ({ page }) => {
      await loginMed315(page);
      await openScreen(page, 'Thu mua - Kho', screen);
    });
  }
});
