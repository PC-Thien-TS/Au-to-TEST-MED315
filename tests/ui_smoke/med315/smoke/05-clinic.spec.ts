import { test } from '@playwright/test';
import { loginMed315 } from '../shared/auth';
import { openScreen } from '../shared/helpers';
import { clinicScreens } from '../shared/smoke-data';

test.describe('MED315 Clinic smoke', () => {
  for (const screen of clinicScreens) {
    test(`opens ${screen}`, async ({ page }) => {
      await loginMed315(page);
      await openScreen(page, 'Phòng khám', screen);
    });
  }
});
