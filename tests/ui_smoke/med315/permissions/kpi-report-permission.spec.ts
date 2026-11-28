import { expect, type Page, type TestInfo } from '@playwright/test';
import { test } from '../shared/test';
import { KPI_REPORT_MENU, generateKpiReportTabCases } from '../../../../registry/kpi-report-permission';
import { loginMed315 } from '../shared/auth';

const persona = process.env.MED315_PERMISSION_PERSONA ?? '';

async function openKpiReport(page: Page): Promise<boolean> {
  await loginMed315(page);
  const reportMenu = page.getByText(KPI_REPORT_MENU.parent, { exact: true }).first();
  await expect(reportMenu).toBeVisible();
  await reportMenu.click();
  const target = page.getByText(KPI_REPORT_MENU.item, { exact: true }).first();
  if (!await target.isVisible().catch(() => false)) return false;
  await target.click();
  await expect(page).not.toHaveURL(/\/login/i);
  return true;
}

function blocked(testInfo: TestInfo, reason: string): void {
  testInfo.annotations.push({ type: 'result', description: `BLOCKED:${reason}` });
  test.skip(true, `BLOCKED: ${reason}`);
}

test.describe('KPI-PERMISSION-REPORT', () => {
  test('TC01 login and menu access', async ({ page }) => {
    const opened = await openKpiReport(page);
    expect(opened, 'Expected KPI report menu is unavailable for an authorized profile.').toBe(true);
  });

  for (const item of generateKpiReportTabCases()) {
    test(`TC02 [${item.personaId}][${item.featureId}][${item.expected}]`, async ({ page }, testInfo) => {
      test.skip(persona !== item.personaId, 'Runs only for the selected profile.');
      if (!await openKpiReport(page)) blocked(testInfo, 'MENU_ACCESS');
      const control = page.getByRole('tab', { name: item.accessibleName, exact: true })
        .or(page.getByRole('button', { name: item.accessibleName, exact: true }))
        .or(page.getByRole('link', { name: item.accessibleName, exact: true }));
      if (item.expected === 'ALLOW') {
        await expect(control.first()).toBeVisible();
        await expect(control.first()).toBeEnabled();
        await control.first().click();
      } else {
        await expect(control).toHaveCount(0);
      }
    });
  }

  for (const testCase of ['TC03 DATA_SCOPE', 'TC04 FILTER_SCOPE', 'TC05 BACKEND_ACCESS', 'TC06 EXPORT_SCOPE', 'TC07 SESSION_ISOLATION']) {
    test(testCase, async ({ page }, testInfo) => {
      if (!await openKpiReport(page)) blocked(testInfo, 'MENU_ACCESS');
      blocked(testInfo, testCase === 'TC07 SESSION_ISOLATION' ? 'SECOND_PROFILE_NOT_CONFIGURED' : 'TEST_DATA_OR_ENDPOINT_CONTRACT_NOT_CONFIRMED');
    });
  }
});
