import { test } from '@playwright/test';
import { loginMed315 } from '../shared/auth';
import { openScreen } from '../shared/helpers';
import { systemScreens } from '../shared/smoke-data';

test.describe('MED315 System smoke', () => {
  for (const screen of systemScreens) {
    test(`opens ${screen}`, async ({ page }) => {
      await loginMed315(page);
      await openScreen(page, 'Hệ thống', screen);
    });
  }
});
