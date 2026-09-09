import { test } from '@playwright/test';
import { loginMed315 } from '../shared/auth';
import { expectExcelDownload, openScreen } from '../shared/helpers';
import { reportScreens } from '../shared/smoke-data';

test.describe('MED315 Reports smoke', () => {
  for (const screen of reportScreens) {
    test(`opens ${screen}`, async ({ page }) => {
      await loginMed315(page);
      await openScreen(page, 'Báo cáo', screen);
    });
  }

  test('exports Excel from revenue report when available', async ({ page }) => {
    await loginMed315(page);
    await openScreen(page, 'Báo cáo', 'Doanh thu');
    await expectExcelDownload(page);
  });
});
