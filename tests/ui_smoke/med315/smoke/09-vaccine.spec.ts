import { test } from '@playwright/test';
import { loginMed315 } from '../shared/auth';
import { openScreen } from '../shared/helpers';
import { vaccineScreens } from '../shared/smoke-data';

test.describe('MED315 Vaccine smoke', () => {
  for (const screen of vaccineScreens) {
    test(`opens ${screen}`, async ({ page }) => {
      await loginMed315(page);
      await openScreen(page, 'Tiêm chủng', screen);
    });
  }
});
