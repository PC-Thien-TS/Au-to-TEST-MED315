import { test, expect } from '../shared/test';
import { loginMed315, med315Config } from '../shared/auth';
import { inspectReceiptTable } from './reception-receipt-ui';

test('QA reception read-only API and readback discovery', async ({ page }, testInfo) => {
  test.skip(process.env.MED315_RECEPTION_MODE !== 'READONLY_CONTRACT', 'Run only for explicit QA contract discovery.');
  test.setTimeout(180_000);
  if (new URL(med315Config.baseUrl).hostname !== 'devmeta.315healthcare.com') {
    throw new Error('BLOCKED_ENVIRONMENT: QA hostname required.');
  }
  const requests: Array<{ method: string; path: string }> = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.hostname === 'devmeta.315healthcare.com' && url.pathname.startsWith('/api/')) {
      requests.push({ method: request.method(), path: url.pathname
        .replace(/\/\d+(?=\/|$)/g, '/:id').replace(/^\/api\/Menu\/[^/]+$/, '/api/Menu/:user') });
    }
  });
  const screens: Array<{ screen: string; path: string; headers: string[] }> = [];
  let receiptResponseShape: { status: number; queryKeys: string[]; topKeys: string[]; dataKeys: string[]; rowKeys: string[] } | undefined;
  let receiptDom: { panelId: string | null; tableCount: number; inputs: Array<{ type: string; placeholder: string | null; ariaLabel: string | null }>;
    paginationCount: number; nextButtons: number } | undefined;
  let receiptSearchQueryKeys: string[] | undefined;
  const capture = async (screen: string) => {
    screens.push({ screen, path: new URL(page.url()).pathname,
      headers: await page.locator('table:visible th').allTextContents().then(values => values.map(value => value.trim()).filter(Boolean).slice(0, 20)) });
  };
  await loginMed315(page);
  await page.getByRole('menuitem', { name: 'Tiếp nhận' }).click();
  await page.getByRole('link', { name: 'Thu ngân', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Thanh toán (F4)' })).toBeVisible({ timeout: 90_000 });
  await capture('Thu ngân');
  const receiptTab = page.getByRole('tab', { name: 'Phiếu thu', exact: true });
  if (await receiptTab.count() === 1) {
    const receiptResponsePromise = page.waitForResponse(response =>
      new URL(response.url()).pathname === '/api/BenhNhanThongTinChung/GetDanhSachPhieuDaThuPage' &&
      response.request().method() === 'GET', { timeout: 30_000 });
    await receiptTab.click();
    await expect(receiptTab).toHaveAttribute('aria-selected', 'true');
    const receiptResponse = await receiptResponsePromise;
    const body = await receiptResponse.json().catch(() => ({})) as Record<string, unknown>;
    const data = body && typeof body === 'object' ? body.data : undefined;
    const dataRecord = data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : {};
    const list = Array.isArray(data) ? data : Object.values(dataRecord).find(Array.isArray) as unknown[] | undefined;
    const row = list?.find(item => item && typeof item === 'object') as Record<string, unknown> | undefined;
    receiptResponseShape = { status: receiptResponse.status(),
      queryKeys: [...new URL(receiptResponse.url()).searchParams.keys()], topKeys: Object.keys(body),
      dataKeys: Object.keys(dataRecord), rowKeys: row ? Object.keys(row) : [] };
    const panelId = await receiptTab.getAttribute('aria-controls');
    const panel = panelId ? page.locator(`[id="${panelId}"]`) : page.locator('[role="tabpanel"]:visible');
    const receiptTable = panel.locator('.ant-table').filter({ has: page.getByRole('columnheader', { name: 'Mã PT', exact: true }) });
    await inspectReceiptTable(panel);
    receiptDom = { panelId, tableCount: await receiptTable.count(),
      inputs: await panel.locator('input').evaluateAll(nodes => nodes.map(node => ({
        type: (node as HTMLInputElement).type, placeholder: node.getAttribute('placeholder'), ariaLabel: node.getAttribute('aria-label')
      })).slice(0, 20)),
      paginationCount: await panel.locator('.ant-pagination').count(),
      nextButtons: await panel.locator('.ant-pagination-next').count() };
    await capture('Phiếu thu');
    const search = panel.getByPlaceholder('Tìm mã phiếu, tên bệnh nhân...', { exact: true });
    if (await search.count() === 1) {
      await search.fill('QA TEST NO MATCH READONLY');
      const searchResponsePromise = page.waitForResponse(response =>
        new URL(response.url()).pathname === '/api/BenhNhanThongTinChung/GetDanhSachPhieuDaThuPage' &&
        response.request().method() === 'GET', { timeout: 30_000 });
      await search.press('Enter');
      receiptSearchQueryKeys = [...new URL((await searchResponsePromise).url()).searchParams.keys()];
    }
  }
  for (const [menuName, linkName] of [['Tra cứu', 'Bệnh nhân'], ['Báo cáo', 'Lượt khám']] as const) {
    const menu = page.getByRole('menuitem', { name: menuName, exact: true });
    if (await menu.count() !== 1) continue;
    await menu.click();
    const link = page.getByRole('link', { name: linkName, exact: true });
    if (await link.count() !== 1) continue;
    await link.click();
    await expect(page).toHaveURL(linkName === 'Bệnh nhân' ? /\/tracuu\/benhnhan/i : /\/baocao\/luotkham/i);
    await page.waitForLoadState('domcontentloaded');
    await expect.poll(async () => (await page.locator('table:visible th').allTextContents()).map(value => value.trim()).join('|'), {
      message: `Waiting for ${linkName} screen content`
    }).not.toContain('Mã DV|Tên dịch vụ|Giá tiền');
    await capture(linkName);
  }
  const uniqueRequests = [...new Map(requests.map(item => [`${item.method} ${item.path}`, item])).values()];
  await testInfo.attach('qa-readonly-contract.json', {
    body: Buffer.from(JSON.stringify({ screens, requests: uniqueRequests, receiptResponseShape, receiptDom, receiptSearchQueryKeys })), contentType: 'application/json'
  });
  console.log('QA_READONLY_CONTRACT ' + JSON.stringify({ screens, requests: uniqueRequests, receiptResponseShape, receiptDom, receiptSearchQueryKeys }));
});
