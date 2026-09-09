import { test } from '@playwright/test';
import { loginMed315 } from '../shared/auth';
import { openScreen } from '../shared/helpers';
import { masterDataScreens } from '../shared/smoke-data';

test.describe('MED315 Master data smoke', () => {
  for (const screen of masterDataScreens) {
    test(`opens ${screen}`, async ({ page }) => {
      await loginMed315(page);
      await openScreen(page, 'Danh mục', screen);
    });
  }
});
