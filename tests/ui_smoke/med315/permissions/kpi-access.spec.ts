import { expect } from '@playwright/test';
import { test } from '../shared/test';
import { KPI_FEATURE_RUNTIME, evaluateDeniedBackendProbe, generateKpiAccessCases } from '../../../../registry/kpi-permission-runtime';
import { loginMed315 } from '../shared/auth';

const personaValue = process.env.MED315_PERMISSION_PERSONA ?? '';
const dashboardPath = process.env.MED315_QA_KPI_DASHBOARD_PATH ?? '';

test.describe('KPI permission access', () => {
  for (const { personaId, featureId, expected } of generateKpiAccessCases()) {
    const contract = KPI_FEATURE_RUNTIME[featureId];
    test(`[${personaId}][${featureId}][${expected}] UI access`, async ({ page }, testInfo) => {
      test.skip(personaValue !== personaId, 'Runs only for the selected QA permission profile.');
      await loginMed315(page);
      await page.goto(dashboardPath);
      const actionable = page.getByRole('tab', { name: contract.accessibleName, exact: true })
        .or(page.getByRole('link', { name: contract.accessibleName, exact: true }))
        .or(page.getByRole('button', { name: contract.accessibleName, exact: true }));
      if (expected === 'ALLOW') {
        await expect(actionable.first()).toBeVisible();
        await expect(actionable.first()).toBeEnabled();
        await actionable.first().click();
        await expect(actionable.first()).toBeVisible();
      } else {
        await expect(actionable).toHaveCount(0);
        testInfo.annotations.push({ type: 'backend', description: evaluateDeniedBackendProbe({ performed: false }) });
      }
    });
  }
});
