import { expect, type Locator, type Page } from '@playwright/test';

export type ReceiptVerificationStatus = 'VERIFIED' | 'AMBIGUOUS' | 'NOT_VERIFIED';
export type ExpectedReceipt = {
  patientName: string;
  patientCode?: string;
  branch: string;
  submittedAt: Date;
  totalPayable: number;
  totalDiscount: number;
};
export type ReceiptVerification = {
  status: ReceiptVerificationStatus;
  receiptCode?: string;
  patientCode?: string;
  matchedRows: number;
  pagesChecked: number;
  reason?: string;
};

const requiredHeaders = ['Mã PT', 'Ngày thu', 'Chi nhánh', 'Tên BN', 'Mã BN',
  'Tiền mặt', 'Thanh toán', 'Tổng giảm'] as const;

function vnd(text: string): number {
  const digits = text.replace(/[^\d]/g, '');
  const amount = Number(digits);
  if (!digits || !Number.isSafeInteger(amount)) throw new Error('BLOCKED_DOM: invalid receipt VND value.');
  return amount;
}

function receiptDate(text: string): Date | undefined {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?/.exec(text.trim());
  if (!match) return undefined;
  const [, day, month, year, hour, minute, second] = match;
  const date = new Date(+year, +month - 1, +day, +hour, +minute, +(second || 0));
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export async function inspectReceiptTable(panel: Locator): Promise<{ table: Locator; headers: string[] }> {
  const table = panel.locator('.ant-table').filter({ hasText: 'Mã PT' });
  if (await table.count() !== 1) throw new Error(`BLOCKED_DOM: receipt table count=${await table.count()}.`);
  const headerRow = table.locator('.ant-table-header thead tr').filter({ hasText: 'Mã PT' });
  if (await headerRow.count() !== 1) throw new Error(`BLOCKED_DOM: receipt header row count=${await headerRow.count()}.`);
  const headers = (await headerRow.locator('th').allTextContents()).map(text => text.trim().replace(/\s+/g, ' '));
  for (const header of requiredHeaders) {
    if (headers.filter(text => text === header).length !== 1) {
      throw new Error(`BLOCKED_DOM: receipt header ${header} is missing or duplicated.`);
    }
  }
  return { table, headers };
}

export async function verifyReceiptInCashier(page: Page, expected: ExpectedReceipt): Promise<ReceiptVerification> {
  const tab = page.getByRole('tab', { name: 'Phiếu thu', exact: true });
  if (await tab.count() !== 1) throw new Error(`BLOCKED_DOM: Phiếu thu tab count=${await tab.count()}.`);
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  const panelId = await tab.getAttribute('aria-controls');
  if (!panelId) throw new Error('BLOCKED_DOM: Phiếu thu tab has no panel association.');
  const panel = page.locator(`[id="${panelId}"]`);
  await expect(panel).toBeVisible();
  const { table, headers } = await inspectReceiptTable(panel);
  const dateInputs = panel.locator('.ant-picker input[placeholder="Chọn thời điểm"]');
  if (await dateInputs.count() !== 2) throw new Error(`BLOCKED_DOM: receipt date filter count=${await dateInputs.count()}.`);
  const dateText = `${String(expected.submittedAt.getDate()).padStart(2, '0')}-${String(expected.submittedAt.getMonth() + 1).padStart(2, '0')}-${expected.submittedAt.getFullYear()}`;
  const [fromDate, toDate] = await dateInputs.all();
  for (const input of [fromDate, toDate]) {
    if ((await input.inputValue()).trim() !== dateText) {
      await input.fill(dateText);
      await input.press('Enter');
      await expect(input).toHaveValue(dateText);
    }
  }
  const search = panel.getByPlaceholder('Tìm mã phiếu, tên bệnh nhân...', { exact: true });
  if (await search.count() !== 1) throw new Error(`BLOCKED_DOM: receipt search count=${await search.count()}.`);
  await search.fill(expected.patientName);
  const responsePromise = page.waitForResponse(response =>
    new URL(response.url()).pathname === '/api/BenhNhanThongTinChung/GetDanhSachPhieuDaThuPage' &&
    response.request().method() === 'GET');
  await search.press('Enter');
  const response = await responsePromise;
  if (response.status() !== 200 || new URL(response.url()).searchParams.get('keyword') !== expected.patientName) {
    return { status: 'NOT_VERIFIED', matchedRows: 0, pagesChecked: 0, reason: 'Receipt search request was not confirmed.' };
  }
  // The GET response can arrive before Ant Table has rendered its new rows.
  // Wait for this run's visible row; a genuine absence remains NOT_VERIFIED.
  const dataRows = table.locator('.ant-table-body tbody tr.ant-table-row');
  await expect.poll(() => dataRows.filter({ hasText: expected.patientName }).count(), {
    timeout: 15_000, message: 'Waiting for receipt search results to render'
  }).toBeGreaterThan(0).catch(() => undefined);
  const column = (name: string) => headers.indexOf(name);
  const matches: Array<{ receiptCode: string; patientCode: string }> = [];
  let pagesChecked = 0;
  while (pagesChecked < 50) {
    pagesChecked++;
    const rows = await table.locator('.ant-table-body tbody tr.ant-table-row').all();
    for (const row of rows) {
      const cells = (await row.locator('td').allTextContents()).map(text => text.trim());
      if (cells.length < headers.length) throw new Error('BLOCKED_DOM: receipt cells do not match column headers.');
      if (cells[column('Tên BN')] !== expected.patientName || cells[column('Chi nhánh')] !== expected.branch) continue;
      const paidAt = receiptDate(cells[column('Ngày thu')]);
      if (!paidAt || paidAt.getTime() < expected.submittedAt.getTime() - 120_000 ||
          paidAt.getTime() > Date.now() + 120_000) continue;
      if (vnd(cells[column('Tiền mặt')]) !== expected.totalPayable ||
          vnd(cells[column('Thanh toán')]) !== expected.totalPayable ||
          vnd(cells[column('Tổng giảm')]) !== expected.totalDiscount) continue;
      const receiptCode = cells[column('Mã PT')];
      const patientCode = cells[column('Mã BN')];
      if (!receiptCode || !patientCode || (expected.patientCode && patientCode !== expected.patientCode)) continue;
      matches.push({ receiptCode, patientCode });
    }
    const next = panel.locator('.ant-pagination-next');
    if (await next.count() === 0) break;
    if (await next.count() !== 1) throw new Error(`BLOCKED_DOM: receipt next-page control count=${await next.count()}.`);
    const nextButton = next.locator('button');
    if (await next.getAttribute('aria-disabled') === 'true' ||
        (await next.getAttribute('class'))?.includes('ant-pagination-disabled') ||
        (await nextButton.count() === 1 && await nextButton.isDisabled())) break;
    const activePage = panel.locator('.ant-pagination-item-active');
    const previousPage = await activePage.textContent();
    const pageChange = page.waitForResponse(item => new URL(item.url()).pathname ===
      '/api/BenhNhanThongTinChung/GetDanhSachPhieuDaThuPage' && item.request().method() === 'GET');
    await next.click();
    await pageChange;
    if (previousPage) await expect.poll(() => activePage.textContent()).not.toBe(previousPage);
  }
  if (pagesChecked >= 50) return { status: 'NOT_VERIFIED', matchedRows: matches.length, pagesChecked,
    reason: 'Receipt search exceeded the page audit limit.' };
  if (matches.length > 1) return { status: 'AMBIGUOUS', matchedRows: matches.length, pagesChecked };
  if (matches.length === 0) return { status: 'NOT_VERIFIED', matchedRows: 0, pagesChecked,
    reason: 'No receipt matched the synthetic patient, branch, time and amounts.' };
  return { status: 'VERIFIED', matchedRows: 1, pagesChecked,
    receiptCode: matches[0].receiptCode, patientCode: matches[0].patientCode };
}
