import { test, expect } from '../shared/test';
import { loginMed315, med315Config } from '../shared/auth';
import { verifyReceiptInCashier } from './reception-receipt-ui-fixed';

// READ-ONLY recovery of a previously submitted receipt. No CASH/F4/payment click.
test('RECEIPT_RECOVERY_READONLY - verify existing receipt by run ID', async ({ page }) => {
  test.setTimeout(180_000);
  test.skip(process.env.MED315_RECEPTION_MODE !== 'RECEIPT_RECOVERY_READONLY', 'Explicit recovery mode required');
  if (new URL(med315Config.baseUrl).hostname !== 'devmeta.315healthcare.com') {
    throw new Error('BLOCKED_ENVIRONMENT: QA host only');
  }
  const runId = process.env.MED315_RECEIPT_RECOVERY_RUN_ID?.trim().toUpperCase();
  if (!runId || !/^[0-9A-F]{8}$/.test(runId)) throw new Error('BLOCKED_TEST_DATA: set 8-character run ID');
  const date = process.env.MED315_RECEIPT_RECOVERY_DATE || '2026-11-20';
  const totalPayable = Number(process.env.MED315_RECEIPT_RECOVERY_TOTAL || '45000');
  const totalDiscount = Number(process.env.MED315_RECEIPT_RECOVERY_DISCOUNT || '5000');
  const branch = process.env.MED315_RECEIPT_RECOVERY_BRANCH || med315Config.branch;
  await loginMed315(page);
  // Authentication is completed before blocking any business mutation.
  await page.route('**/*', route => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(route.request().method())) return route.continue();
    return route.abort('blockedbyclient');
  });
  await page.getByRole('menuitem', { name: 'Tiếp nhận' }).click();
  await page.getByRole('link', { name: 'Thu ngân' }).click();
  // SPA navigation is asynchronous; do not query Phiếu thu immediately.
  await expect(page.getByRole('button', { name: 'Thanh toán (F4)' })).toBeVisible({ timeout: 30_000 });
  const result = await verifyReceiptInCashier(page, {
    patientName: `QA TEST ${runId}`, branch,
    submittedAt: new Date(`${date}T12:00:00+07:00`), totalPayable, totalDiscount
  });
  console.log('RECEIPT_RECOVERY_RESULT=' + JSON.stringify(result));
  if (result.status !== 'VERIFIED') throw new Error(`RECEIPT_${result.status}: no new payment submitted`);
});
