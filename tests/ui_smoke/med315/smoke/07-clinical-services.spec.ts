import { test } from '@playwright/test';
import { loginMed315 } from '../shared/auth';
import { openScreen } from '../shared/helpers';
import { clinicalScreens } from '../shared/smoke-data';

test.describe('MED315 Clinical services smoke', () => {
  for (const screen of clinicalScreens) {
    test(`opens ${screen}`, async ({ page }) => {
      await loginMed315(page);
      await openScreen(page, 'Cận lâm sàng', screen);
    });
  }
});
