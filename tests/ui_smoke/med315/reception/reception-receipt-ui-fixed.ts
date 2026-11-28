import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Receipt readback on the CASHIER UI only.
 * The patient run ID is unique and is the primary join key; dates are diagnostic,
 * not an exact-minute filter (HIS may round/store receipt time differently).
 * No patient/payment mutation is issued here.
 */
export type ReceiptVerificationStatus = 'VERIFIED' | 'NOT_VERIFIED' | 'AMBIGUOUS';
export interface ReceiptVerificationInput {
  patientName: string;
  branch: string;
  submittedAt: Date;
  totalPayable: number;
  totalDiscount: number;
}
export interface ReceiptVerificationResult {
  status: ReceiptVerificationStatus;
  matchedRows: number;
  receiptCode?: string;
  patientCode?: string;
}

type ReceiptRow = { columns: Record<string, string>; text: string; cellCount: number };
type ReceiptSnapshot = { headers: string[]; rows: ReceiptRow[]; source: string };

const tidy = (value: string): string => value.replace(/\s+/g, ' ').trim();
const key = (value: string): string => tidy(value).normalize('NFC').toLocaleLowerCase('vi');
const amount = (value: string): number | null => {
  const digits = value.replace(/[^0-9]/g, '');
  return digits ? Number(digits) : null;
};
function field(row: ReceiptRow, ...names: string[]): string {
  for (const name of names) {
    const exact = Object.entries(row.columns).find(([header]) => key(header) === key(name));
    if (exact) return tidy(exact[1]);
  }
  return '';
}

/** Read the visible grid without assuming the receipt search box searches patient names.
 * (The QA screen's search box may search receipt codes only.) */
async function snapshot(page: Page): Promise<ReceiptSnapshot> {
  return page.evaluate(() => {
    const visible = (el: Element) => !!(el as HTMLElement).getClientRects().length;
    const clean = (el: Element) => ((el as HTMLElement).innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    const collect = (root: Element, source: string): ReceiptSnapshot => {
      const headerRows = Array.from(root.querySelectorAll('thead tr, [role="rowgroup"] [role="row"]'))
        .filter(visible)
        .map(tr => Array.from(tr.querySelectorAll('th,[role="columnheader"]')).filter(visible).map(clean))
        .filter(h => h.some(v => /Mã PT/i.test(v)) && h.some(v => /Tên BN/i.test(v)));
      const headers = [...(headerRows.sort((a, b) => b.length - a.length)[0] || [])];
      // Ant Table adds blank trailing header cells for scroll/actions while the
      // corresponding data row exposes only the 39 business columns.
      while (headers.length && !headers[headers.length - 1]) headers.pop();
      const rowNodes = Array.from(root.querySelectorAll('tbody tr, [role="row"]')).filter(visible);
      const rows = rowNodes.map(tr => {
        const cells = Array.from(tr.querySelectorAll(':scope > td, :scope > [role="gridcell"]')).filter(visible);
        if (!cells.length) return null;
        const values = cells.map(clean);
        const columns: Record<string, string> = {};
        // Ant Table may append an action cell without a visible column header.
        // Match visible named headers and require all receipt values to agree.
        if (headers.length && values.length >= headers.length) {
          headers.forEach((header, i) => { if (header) columns[header] = values[i]; });
        }
        return { columns, text: clean(tr), cellCount: cells.length };
      }).filter((r): r is ReceiptRow => r !== null);
      return { headers, rows, source };
    };
    // Ant Design tables may use separate header/body tables. Read their common root.
    const roots = Array.from(document.querySelectorAll('.ant-table, [role="grid"], table'))
      .filter(visible)
      .filter(root => /Mã PT/i.test(root.textContent || '') && /Tên BN/i.test(root.textContent || ''));
    const results = roots.map(root => collect(root, root.tagName + '.' + (root.getAttribute('class') || '').slice(0, 100)));
    results.sort((a, b) => (b.headers.length ? 1000 : 0) + b.rows.length - ((a.headers.length ? 1000 : 0) + a.rows.length));
    return results[0] || { headers: [], rows: [], source: 'receipt-table-not-found' };
  });
}

/**
 * Thu ngan is an SPA route: click() resolves before the nested "Phieu thu"
 * navigation is rendered. count() is an immediate snapshot, NOT a wait.
 * This function only navigates/reads UI; it never creates a payment.
 */
async function navigateReceipt(page: Page): Promise<void> {
  const hasReceiptHeaders = async (): Promise<boolean> => {
    const view = await snapshot(page);
    return view.headers.some(header => key(header) === key('Mã PT')) &&
      view.headers.some(header => key(header) === key('Tên BN'));
  };

  // Already on the receipt tab after the payment flow.
  if (await hasReceiptHeaders()) return;

  const tab = page.getByRole('tab', { name: 'Phiếu thu', exact: true });
  const text = page.getByText('Phiếu thu', { exact: true });
  const visibleTextNodes = async () => {
    const nodes = await text.all();
    const visible: Locator[] = [];
    for (const node of nodes) if (await node.isVisible().catch(() => false)) visible.push(node);
    return visible;
  };

  // Wait for React/Ant Design to render the cashier tabs after route change.
  try {
    await expect.poll(async () => {
      if (await hasReceiptHeaders()) return 'table';
      if (await tab.count() === 1 && await tab.isVisible()) return 'tab';
      if ((await visibleTextNodes()).length === 1) return 'text';
      return 'waiting';
    }, { timeout: 30_000, intervals: [300, 600, 1000],
      message: 'Waiting for Thu ngân / Phiếu thu navigation to render' }).not.toBe('waiting');
  } catch {
    // Do not print the page DOM because it can contain patient information.
    const view = await snapshot(page);
    throw new Error('RECEIPT_NAV: Phiếu thu navigation did not render within 30s; ' +
      JSON.stringify({ path: new URL(page.url()).pathname, tabCount: await tab.count(),
        textCount: await text.count(), receiptHeaders: view.headers.length,
        source: view.source }));
  }

  if (!(await hasReceiptHeaders())) {
    if (await tab.count() === 1 && await tab.isVisible()) {
      await tab.click();
    } else {
      const nodes = await visibleTextNodes();
      if (nodes.length !== 1) throw new Error(`RECEIPT_NAV: Phiếu thu visible text count=${nodes.length}`);
      await nodes[0].click();
    }
  }

  await expect.poll(hasReceiptHeaders, {
    timeout: 30_000, intervals: [400, 900, 1500],
    message: 'Waiting for Phiếu thu table after tab click'
  }).toBe(true);
}

type Candidate = {
  code: string;
  patientCode: string;
  cash: number | null;
  payment: number | null;
  discount: number | null;
  checks: { patient: boolean; branch: boolean; total: boolean; cash: boolean; discount: boolean; date: boolean };
};

function candidatesOf(view: ReceiptSnapshot, input: ReceiptVerificationInput): Candidate[] {
  const runId = /([0-9A-F]{8})$/i.exec(input.patientName)?.[1]?.toUpperCase();
  if (!runId) throw new Error('RECEIPT_PRECONDITION: synthetic patient name must end with eight-character run ID.');
  return view.rows.filter(row => row.text.toUpperCase().includes(runId)).map(row => {
    const patient = field(row, 'Tên BN', 'Tên bệnh nhân');
    const branch = field(row, 'Chi nhánh');
    const cashValue = amount(field(row, 'Tiền mặt'));
    const paidValue = amount(field(row, 'Thanh toán'));
    const discountValue = amount(field(row, 'Tổng giảm'));
    const date = field(row, 'Ngày thu');
    const dateMatch = /(\d{2})\/(\d{2})\/(\d{4})/.exec(date);
    const observedDay = dateMatch ? dateMatch[0] : '';
    const expectedDay = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(input.submittedAt);
    return {
      code: field(row, 'Mã PT'),
      patientCode: field(row, 'Mã BN'),
      cash: cashValue,
      payment: paidValue,
      discount: discountValue,
      checks: {
        patient: key(patient) === key(input.patientName),
        branch: key(branch) === key(input.branch),
        total: paidValue === input.totalPayable,
        cash: cashValue === input.totalPayable,
        discount: discountValue === input.totalDiscount,
        date: observedDay === expectedDay
      }
    };
  });
}

export async function verifyReceiptInCashier(page: Page, input: ReceiptVerificationInput): Promise<ReceiptVerificationResult> {
  await navigateReceipt(page);
  let latest: ReceiptSnapshot = { headers: [], rows: [], source: 'not-read' };
  let hits: Candidate[] = [];
  // Eventual UI refresh after submit; never attempt another payment.
  await expect.poll(async () => {
    latest = await snapshot(page);
    hits = candidatesOf(latest, input);
    return hits.length;
  }, { timeout: 18000, intervals: [400, 800, 1500, 3000] }).toBeGreaterThan(0).catch(() => undefined);

  // Do not use the generic "Tìm mã phiếu" box with a patient/run ID.
  // It can filter by receipt code only, hiding the correct patient row.
  if (!hits.length) {
    const nextPage = page.locator('.ant-pagination-next:not(.ant-pagination-disabled):visible');
    for (let pageNo = 1; pageNo < 10 && await nextPage.count() === 1; pageNo++) {
      await nextPage.click();
      latest = await snapshot(page);
      hits = candidatesOf(latest, input);
      if (hits.length) break;
    }
  }

  const valid = hits.filter(hit => hit.code && hit.patientCode && Object.values(hit.checks).every(Boolean));
  // Diagnostic contains only booleans, payment amounts, and HIS codes; no patient PII.
  console.log('RECEIPT_VERIFY ' + JSON.stringify({
    source: latest.source,
    headers: latest.headers,
    visibleRows: latest.rows.length,
    candidateCellCounts: latest.rows.filter(row => row.text.toUpperCase().includes(input.patientName.slice(-8).toUpperCase()))
      .map(row => ({ cells: row.cellCount, mappedFields: Object.keys(row.columns).length })),
    runId: input.patientName.slice(-8),
    candidates: hits.map(hit => ({ receiptCode: hit.code, patientCode: hit.patientCode,
      cash: hit.cash, payment: hit.payment, discount: hit.discount, checks: hit.checks }))
  }));
  if (valid.length > 1 || hits.length > 1) return { status: 'AMBIGUOUS', matchedRows: hits.length };
  if (valid.length === 1) return { status: 'VERIFIED', matchedRows: 1, receiptCode: valid[0].code, patientCode: valid[0].patientCode };
  return { status: 'NOT_VERIFIED', matchedRows: hits.length };
}
