import { test } from '@playwright/test';
import { loginMed315 } from '../shared/auth';
import { openScreen } from '../shared/helpers';
import { smsScreens } from '../shared/smoke-data';

test.describe('MED315 SMS and ZNS smoke', () => {
  for (const screen of smsScreens) {
    test(`opens ${screen}`, async ({ page }) => {
      await loginMed315(page);
      await openScreen(page, 'SMS', screen);
    });
  }
});
