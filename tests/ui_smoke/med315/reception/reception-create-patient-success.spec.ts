import { randomInt, randomUUID } from 'node:crypto';
import { test, expect } from '../shared/test';
import { loginMed315, med315Config } from '../shared/auth';
import type { Locator, Page } from '@playwright/test';
import { verifyReceiptInCashier } from './reception-receipt-ui-fixed';

test.describe.configure({ retries: 0 });

type Patient = ReturnType<typeof generateSyntheticPatient>;
const QA_HOST = 'devmeta.315healthcare.com';
const locatorMode = process.env.MED315_RECEPTION_MODE === 'LOCATOR_ONLY';
const serviceDomMode = process.env.MED315_RECEPTION_MODE === 'SERVICE_DOM';
const servicePreviewMode = process.env.MED315_RECEPTION_MODE === 'SERVICE_PREVIEW';
const paymentPreviewMode = process.env.MED315_RECEPTION_MODE === 'PAYMENT_PREVIEW';
const qaOptionsMode = process.env.MED315_RECEPTION_MODE === 'QA_OPTIONS_DOM';
type ServiceCategory = 'Khám bệnh' | 'Xét nghiệm' | 'Chẩn đoán hình ảnh';
type ServiceChoice = { category: ServiceCategory; subcategory?: string; code?: string; name?: string };
const serviceCategories: readonly ServiceCategory[] = ['Khám bệnh', 'Xét nghiệm', 'Chẩn đoán hình ảnh'];

function approvedServiceChoices(): ServiceChoice[] {
  const raw = requiredFixture('MED315_APPROVED_QA_SERVICES_JSON');
  let choices: ServiceChoice[];
  try { choices = JSON.parse(raw) as ServiceChoice[]; }
  catch { throw new Error('BLOCKED_PRECONDITION: MED315_APPROVED_QA_SERVICES_JSON is invalid JSON.'); }
  if (!Array.isArray(choices) || !choices.length || choices.some(item =>
    !serviceCategories.includes(item.category) || !item.name?.trim())) {
    throw new Error('BLOCKED_PRECONDITION: approved service list is empty or invalid.');
  }
  return choices;
}

async function activateServiceCategory(page: Page, choice: ServiceChoice): Promise<void> {
  const tab = page.getByRole('radio', { name: choice.category, exact: true });
  if (await tab.count() !== 1) throw new Error('BLOCKED_DOM: service category tab is not unique.');
  await tab.locator('xpath=..').click();
  await expect(tab).toBeChecked();
  if (choice.subcategory) {
    if (choice.category !== 'Chẩn đoán hình ảnh') {
      throw new Error('BLOCKED_PRECONDITION: subcategory is supported only for Chẩn đoán hình ảnh.');
    }
    const group = page.locator('div.pb-1.flex.justify-between.gap-4 > .ant-select');
    if (await group.count() !== 1 || !(await group.isVisible())) {
      throw new Error(`BLOCKED_DOM: imaging subcategory selector count=${await group.count()}.`);
    }
    if ((await group.innerText()).trim() !== choice.subcategory) {
      await group.click();
      const option = page.getByRole('option', { name: choice.subcategory, exact: true });
      if (await option.count() !== 1) {
        throw new Error(`BLOCKED_DOM: imaging subcategory option count=${await option.count()}.`);
      }
      await option.click();
      await expect(group).toContainText(choice.subcategory);
    }
  }
}

async function chooseApprovedService(page: Page): Promise<ServiceChoice> {
  console.log('SERVICE_CONFIG worker=' + JSON.stringify({
    mode: process.env.MED315_SERVICE_SELECTION_MODE,
    category: process.env.MED315_SERVICE_CATEGORY,
    name: process.env.MED315_SERVICE_NAME,
    serviceCategories
  }));
  const mode = (process.env.MED315_SERVICE_SELECTION_MODE || 'FIXED').toUpperCase();
  if (mode === 'FIXED') {
    const category = process.env.MED315_SERVICE_CATEGORY as ServiceCategory;
    const code = process.env.MED315_SERVICE_CODE?.trim();
    const name = process.env.MED315_SERVICE_NAME?.trim();
    if (!serviceCategories.includes(category) || !name) {
      throw new Error('BLOCKED_PRECONDITION: FIXED requires a valid MED315_SERVICE_CATEGORY and MED315_SERVICE_NAME.');
    }
    return { category, subcategory: process.env.MED315_SERVICE_SUBCATEGORY?.trim(), code, name };
  }
  if (mode === 'RANDOM') {
    const choices = approvedServiceChoices();
    return choices[randomInt(choices.length)];
  }
  if (mode === 'AUTO') {
    const approved = approvedServiceChoices();
    const table = await selectedServiceTable(page);
    const candidates: ServiceChoice[] = [];
    for (const choice of approved) {
      await activateServiceCategory(page, choice);
      const rows = page.locator('ul > li.border.rounded');
      await expect.poll(() => rows.count(), { message: `Waiting for ${choice.category} service list` }).toBeGreaterThan(0);
      const matching = rows.filter({ has: page.getByText(choice.name!, { exact: true }) });
      if (await matching.count() !== 1) continue;
      const displayedName = (await matching.locator(':scope > p').innerText()).trim();
      if (displayedName !== choice.name) continue;
      const price = parseVnd(await matching.locator(':scope > div > p').innerText());
      if (price <= 0) continue;
      if (await table.locator('.ant-table-body tbody tr').filter({ hasText: choice.name }).count()) continue;
      candidates.push(choice);
    }
    if (!candidates.length) {
      throw new Error('BLOCKED_TEST_DATA: no approved, positive-price service is visible for the current K.Phòng and configured subcategories.');
    }
    return candidates[randomInt(candidates.length)];
  }
  throw new Error('BLOCKED_PRECONDITION: MED315_SERVICE_SELECTION_MODE must be FIXED, RANDOM or AUTO.');
}

async function selectedServiceTable(page: Page): Promise<Locator> {
  const table = page.locator('.ant-table').filter({ has: page.getByRole('columnheader', { name: 'Mã DV' }) });
  if (await table.count() !== 1) throw new Error(`BLOCKED_DOM: selected-service table count=${await table.count()}.`);
  return table;
}

async function selectReceptionService(page: Page, choice: ServiceChoice) {
  await activateServiceCategory(page, choice);
  if (!choice.name) {
    throw new Error('BLOCKED_DOM: service list sample exposed names but not codes; configure MED315_SERVICE_NAME.');
  }
  const serviceRows = page.locator('ul > li.border.rounded');
  await expect.poll(() => serviceRows.count(), { message: `Waiting for ${choice.category} service list` })
    .toBeGreaterThan(0);
  const visibleNames = (await serviceRows.locator(':scope > p').allTextContents()).map(name => name.trim()).filter(Boolean);
  const exactMatches = visibleNames.filter(name => name === choice.name);
  if (exactMatches.length === 0) {
    console.log(`Visible ${choice.category} services (${visibleNames.length}): ${JSON.stringify(visibleNames)}`);
    throw new Error(`BLOCKED_TEST_DATA: MED315_SERVICE_NAME=${choice.name} is absent from the active ${choice.category} list. Configure one exact visible name.`);
  }
  if (exactMatches.length !== 1) throw new Error(`BLOCKED_DOM: ${choice.name} appears ${exactMatches.length} times.`);
  const row = serviceRows.filter({ has: page.getByText(choice.name, { exact: true }) });
  if (await row.count() !== 1) throw new Error(`BLOCKED_DOM: exact service exists but row locator count=${await row.count()}.`);
  const displayedName = row.locator(':scope > p');
  await expect(displayedName).toHaveText(choice.name);
  const price = parseVnd(await row.locator(':scope > div > p').innerText());
  if (price <= 0) throw new Error('BLOCKED_PRECONDITION: paid-service E2E requires a positive displayed price.');
  const table = await selectedServiceTable(page);
  const existing = table.locator('.ant-table-body tbody tr').filter({ hasText: choice.name });
  if (await existing.count()) throw new Error('BLOCKED_DUPLICATE: service is already in the selected table.');
  const icon = row.locator('[role="img"][aria-label="plus"]');
  if (await icon.count() !== 1) throw new Error(`BLOCKED_DOM: plus icon count=${await icon.count()}.`);
  const add = icon.locator('xpath=..');
  if (!(await add.getAttribute('class'))?.split(/\s+/).includes('cursor-pointer')) {
    throw new Error('BLOCKED_DOM: plus icon parent is not the observed clickable span.');
  }
  if (await add.count() !== 1) throw new Error(`BLOCKED_DOM: service add control count=${await add.count()}.`);
  await add.click();
  const selected = table.locator('.ant-table-body tbody tr').filter({ hasText: choice.name });
  await expect(selected).toHaveCount(1);
  const headers = (await table.locator('.ant-table-header th').allTextContents()).map(value => value.trim());
  const cells = (await selected.locator('td').allTextContents()).map(value => value.trim());
  const column = (name: string) => {
    const index = headers.indexOf(name);
    if (index < 0 || !cells[index]) throw new Error(`BLOCKED_DOM: selected table lacks ${name}.`);
    return cells[index];
  };
  if (column('Tên dịch vụ') !== choice.name) throw new Error('SERVICE_MISMATCH: selected service name differs.');
  if (choice.code && column('Mã DV') !== choice.code) throw new Error('SERVICE_MISMATCH: selected service code differs.');
  const finalAmount = parseVnd(column('Thành tiền'));
  if (finalAmount <= 0) throw new Error('PAYMENT_AMOUNT_INVALID: selected service has no positive final amount.');
  return { code: column('Mã DV'), name: choice.name, price: parseVnd(column('Giá tiền')),
    discountPercent: column('% Giảm'), discount: parseVnd(column('Tiền giảm')), finalAmount };
}

async function readTotalPayable(page: Page, selectedFinalAmount?: number): Promise<number> {
  const total = page.locator('p').filter({ hasText: /^Tổng thanh toán\s*[\d.,]+\s*VNĐ$/i });
  if (await total.count() !== 1) throw new Error(`BLOCKED_DOM: final payable total count=${await total.count()}.`);
  const amount = parseVnd(await total.locator(':scope > span').innerText());
  if (amount <= 0) throw new Error('PAYMENT_AMOUNT_INVALID: final payable total must be positive.');
  if (selectedFinalAmount !== undefined && amount !== selectedFinalAmount) {
    throw new Error('PAYMENT_AMOUNT_MISMATCH: final payable total differs from selected service amount; inspect discounts and adjustments.');
  }
  return amount;
}

async function readOrChooseQaRoom(page: Page): Promise<string> {
  const container = await fieldContainer(page, 'K.Phòng');
  const select = container.locator('.ant-select');
  if (await select.count() !== 1) throw new Error(`BLOCKED_DOM: K.Phòng select count=${await select.count()}.`);
  const selectedItem = select.locator('.ant-select-selection-item');
  const readSelected = async () => {
    const count = await selectedItem.count();
    if (count > 1) throw new Error(`BLOCKED_DOM: K.Phòng selection item count=${count}.`);
    if (count === 0) return '';
    return ((await selectedItem.getAttribute('title')) || (await selectedItem.textContent()) || '').trim();
  };
  await expect.poll(readSelected, { message: 'Waiting for K.Phòng value to render' }).not.toBe('')
    .catch(() => undefined);
  let room = await readSelected();
  if (!room) {
    const configuredRoom = process.env.MED315_QA_ROOM?.trim();
    if (!configuredRoom) throw new Error('BLOCKED_TEST_DATA: K.Phòng is empty; configure MED315_QA_ROOM with an approved QA room.');
    await select.click();
    const option = page.getByRole('option', { name: configuredRoom, exact: true });
    if (await option.count() !== 1) throw new Error(`BLOCKED_DOM: configured K.Phòng option count=${await option.count()}.`);
    await option.click();
    await expect.poll(readSelected, { message: 'Waiting for configured K.Phòng selection' }).toBe(configuredRoom);
    room = await readSelected();
  }
  return room;
}
type PaymentMethod = 'CASH' | 'POS' | 'MOMO' | 'VNPAY' | 'ZALOPAY';
const paymentMethods: readonly PaymentMethod[] = ['CASH', 'POS', 'MOMO', 'VNPAY', 'ZALOPAY'];
const paymentInputNames = {
  CASH: 'tienmat', POS: 'pos', MOMO: 'momo', VNPAY: 'vnpay', ZALOPAY: 'zalopay'
} as const satisfies Record<PaymentMethod, string>;

function parseVnd(value: string): number {
  const digits = value.replace(/[^\d]/g, '');
  if (!digits) return 0;
  const amount = Number(digits);
  if (!Number.isSafeInteger(amount)) throw new Error('PAYMENT_AMOUNT_INVALID: unsafe VND amount.');
  return amount;
}

async function preparePaymentWithShortcut(page: Page, method: PaymentMethod, totalPayable: number): Promise<number> {
  if (!Number.isSafeInteger(totalPayable) || totalPayable <= 0) {
    throw new Error('PAYMENT_AMOUNT_INVALID: totalPayable must come from a verified, positive UI total.');
  }
  const modal = await paymentModal(page);
  const inputs = Object.fromEntries(paymentMethods.map(item => [item, modal.locator(`input[name="${paymentInputNames[item]}"]`)])) as Record<PaymentMethod, Locator>;
  for (const item of paymentMethods) {
    const input = inputs[item];
    if (await input.count() !== 1 || !(await input.isVisible()) || !(await input.isEnabled()) || await input.getAttribute('readonly') !== null) {
      throw new Error(`BLOCKED_DOM: ${item} input must be unique, visible, enabled and writable.`);
    }
  }
  const selected = inputs[method];
  await selected.focus();
  await selected.press('p');
  await expect.poll(async () => parseVnd(await selected.inputValue()), {
    message: `${method} shortcut P did not fill the payable total`
  }).toBe(totalPayable);
  for (const other of paymentMethods.filter(item => item !== method)) {
    expect(parseVnd(await inputs[other].inputValue()), `${other} must remain zero`).toBe(0);
  }
  return parseVnd(await selected.inputValue());
}

async function paymentModal(page: Page): Promise<Locator> {
  const modal = page.locator('.ant-modal:visible');
  await expect(modal).toHaveCount(1, { timeout: 10_000 });
  const title = modal.locator('.ant-modal-title');
  await expect(title).toHaveCount(1, { timeout: 10_000 });
  await expect(title).toHaveText('Hình thức thanh toán', { timeout: 10_000 });
  return modal;
}

function choosePaymentMethod(): PaymentMethod {
  const fixed = process.env.MED315_PAYMENT_METHOD?.trim().toUpperCase();
  if (fixed) {
    if (!paymentMethods.includes(fixed as PaymentMethod)) {
      throw new Error('BLOCKED_PRECONDITION: MED315_PAYMENT_METHOD must be CASH, POS, MOMO, VNPAY or ZALOPAY.');
    }
    return fixed as PaymentMethod;
  }
  return paymentMethods[randomInt(paymentMethods.length)];
}

async function handleCustomerConsultation(page: Page): Promise<void> {
  const label = page.getByText('Đã tư vấn dịch vụ khách hàng:', { exact: true });
  if (await label.count() !== 1) throw new Error(`BLOCKED_DOM: customer consultation label count=${await label.count()}.`);
  const row = label.locator('xpath=..');
  const checkbox = row.getByRole('checkbox');
  const reason = row.locator(
  'input:not([type="checkbox"]):not([disabled]), textarea:not([disabled])'
  );
  await expect(reason).toHaveCount(1);
  if (await checkbox.count() !== 1 || await reason.count() !== 1) {
    throw new Error(`BLOCKED_DOM: customer consultation checkbox=${await checkbox.count()}, reason=${await reason.count()}.`);
  }
  const consulted = (process.env.MED315_CUSTOMER_CONSULTED || 'YES').trim().toUpperCase();
  if (consulted === 'YES') {
    await checkbox.check();
    await expect(checkbox).toBeChecked();
    await expect(page.getByText(/Vui lòng nhập lý do không tư vấn/i)).toBeHidden();
  } else if (consulted === 'NO') {
    await checkbox.uncheck();
    await expect(checkbox).not.toBeChecked();
    await reason.fill('QA TEST - Chưa thực hiện tư vấn');
    await expect(reason).toHaveValue('QA TEST - Chưa thực hiện tư vấn');
    await expect(page.getByText(/Vui lòng nhập lý do không tư vấn/i)).toBeHidden();
  } else {
    throw new Error('BLOCKED_PRECONDITION: MED315_CUSTOMER_CONSULTED must be YES or NO.');
  }
}

function assertFullE2ePreconditions(): void {
  const configured = process.env.MED315_APPROVED_SYNTHETIC_PHONES?.trim();
  if (configured) {
    const phones = configured.split(',').map(value => value.trim());
    if (phones.length !== 2 || phones.some(value => !/^0\d{9}$/.test(value)) || phones[0] === phones[1]) {
      throw new Error('BLOCKED_TEST_DATA: MED315_APPROVED_SYNTHETIC_PHONES requires two distinct HIS-format QA fixture phones.');
    }
  } else if (process.env.MED315_QA_NOTIFICATIONS_DISABLED_CONFIRMED !== 'YES') {
    throw new Error('BLOCKED_NOTIFICATION_SAFETY: random phones require MED315_QA_NOTIFICATIONS_DISABLED_CONFIRMED=YES after QA SMS/ZNS/calls are verified disabled or mocked; otherwise configure controlled QA phone fixtures.');
  }
}

const locatorFields = [
  ['Tên BN', 'input'], ['Người nhà', 'select'], ['Tên Ng.nhà', 'input'],
  ['SĐT Ng.nhà', 'input'], ['SĐT ', 'input'], ['Ngày sinh', 'input'],
  ['Giới tính', 'select'], ['CCCD', 'input'], ['Ngày cấp', 'input'],
  ['Ng.Nghiệp', 'select'], ['Địa chỉ', 'input'], ['Ghi chú', 'input'],
  ['Lý do', 'input'], ['Mạch', 'input'], ['Nhiệt độ', 'input'],
  ['Huyết áp', 'input'], ['Spo2', 'input'], ['Chiều cao', 'input'],
  ['Cân nặng', 'input'], ['Nhịp thở', 'input'], ['Vòng đầu', 'input'],
  ['Nguồn', 'select'], ['K.Phòng', 'select']
] as const;

test('LOCATOR_ONLY - reception field locators', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  test.skip(!locatorMode, 'Run with MED315_RECEPTION_MODE=LOCATOR_ONLY');
  if (new URL(med315Config.baseUrl).hostname !== QA_HOST) throw new Error('BLOCKED_ENVIRONMENT: QA host required.');
  await test.step('01 - Login and open cashier', async () => {
    await loginMed315(page);
    await page.getByRole('menuitem', { name: 'Tiếp nhận' }).click();
    await page.getByRole('link', { name: 'Thu ngân' }).click();
    await expect(page.getByRole('button', { name: 'Thanh toán (F4)' })).toBeVisible();
  });
  const rows: Array<{field:string; locator:string; count:number; visible:boolean; enabled:boolean; readonly:boolean; status:string}> = [];
  await test.step('02 - Inspect locators without filling', async () => {
    for (const [field, kind] of locatorFields) {
      const datePicker = field === 'Ngày sinh' || field === 'Ngày cấp';
      const container = datePicker ? dateFieldContainer(page, field) : page.locator('div.flex.flex-row').filter({ hasText: new RegExp(`${field}\\s*:`, 'i') });
      const locator = datePicker ? datePickerInput(container) : kind === 'select' ? container.locator('.ant-select') : container.locator('input:not([disabled]), textarea:not([disabled])');
      const count = await locator.count();
      const visible = count === 1 && await locator.isVisible();
      const enabled = count === 1 && await locator.isEnabled();
      const readonly = count === 1 && kind === 'input' && await locator.evaluate(el => (el as HTMLInputElement).readOnly);
      const status = count === 1 && visible && (enabled || readonly) ? 'PASS' : 'BLOCKED_DOM';
      rows.push({ field, locator: `${datePicker ? 'li.flex.flex-row' : 'div.flex.flex-row'}[label=${field}] ${datePicker ? '.ant-picker input[placeholder="Chọn thời điểm"]' : kind === 'select' ? '.ant-select' : 'input|textarea'}`,
        count, visible, enabled, readonly, status });
    }
  });
  await testInfo.attach('locator-results.json', { body: Buffer.from(JSON.stringify(rows, null, 2)), contentType: 'application/json' });
  console.log(JSON.stringify(rows));
  await page.screenshot({ path: testInfo.outputPath('locator-only.png'), fullPage: true,
    style: '* { color: transparent !important; text-shadow: none !important; } input { -webkit-text-security: disc !important; }' });
  expect(rows.filter(row => row.status !== 'PASS'), 'All locators must be unique and usable').toEqual([]);
});

test('SERVICE_DOM - read-only service and total structure', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  test.skip(!serviceDomMode, 'Run with MED315_RECEPTION_MODE=SERVICE_DOM');
  if (new URL(med315Config.baseUrl).hostname !== QA_HOST) throw new Error('BLOCKED_ENVIRONMENT: QA host required.');
  await loginMed315(page);
  await page.getByRole('menuitem', { name: 'Tiếp nhận' }).click();
  await page.getByRole('link', { name: 'Thu ngân' }).click();
  await expect(page.getByRole('button', { name: 'Thanh toán (F4)' })).toBeVisible();
  const categories = serviceCategories;
  const categorySummaries = [];
  for (const category of categories) {
    const radio = page.getByRole('radio', { name: category, exact: true });
    const radioCount = await radio.count();
    if (radioCount !== 1) { categorySummaries.push({ category, radioCount, status: 'BLOCKED_DOM' }); continue; }
    // Ant Segmented keeps the radio input hidden; its containing label is clickable.
    await radio.locator('xpath=..').click();
    await expect(radio).toBeChecked();
    const structure = {
      searchInputCount: await page.locator('input[type="search"]').count(),
      listItemCount: await page.locator('ul > li').count(),
      selectCount: await page.locator('.ant-select').count(),
      imagingSelects: category === 'Chẩn đoán hình ảnh' ? await page.locator('.ant-select:visible').evaluateAll(selects =>
        selects.map(select => ({ text: select.textContent?.trim().slice(0, 70),
          parentClass: select.parentElement?.className || '',
          parentText: select.parentElement?.textContent?.trim().slice(0, 100) }))
          .filter(item => /Siêu|Âm|Nhóm|Loại/i.test(`${item.text} ${item.parentText}`)).slice(0, 8)) : [],
      tableCount: await page.getByRole('table').count(),
      serviceSamples: await page.locator('ul').evaluateAll(lists => lists.flatMap(list => {
        const rows = Array.from(list.querySelectorAll(':scope > li')).filter(row =>
          /\b(?:VNĐ|VND|đ)\b|\d[.,]\d{3}/i.test(row.textContent || ''));
        return rows.slice(0, 3).map(row => ({
          listClass: list.className, html: row.outerHTML.slice(0, 1800),
          text: (row as HTMLElement).innerText.slice(0, 250),
          children: Array.from(row.children).map(child => ({tag:child.tagName, className:child.className})),
          actions: Array.from(row.querySelectorAll('button,span,svg,[role="button"]')).slice(0, 12).map(el => ({
            tag: el.tagName, className: el.getAttribute('class'), title: el.getAttribute('title'),
            ariaLabel: el.getAttribute('aria-label'), role: el.getAttribute('role'), text: el.textContent?.trim().slice(0, 40)
          }))
        }));
      }).slice(0, 3))
    };
    console.log('SERVICE_CATEGORY ' + JSON.stringify({ category, ...structure }));
    categorySummaries.push({ category, radioCount, status: 'OBSERVED', ...structure });
  }
  const selectors = {
    categories: categorySummaries,
    totalLabel: await page.getByText(/Tổng thanh toán/i).count(),
    plusButtons: await page.getByRole('button', { name: /^(\+|plus|add)$/i }).count(),
    tables: await page.getByRole('table').count(),
    paymentDialog: await page.getByRole('dialog', { name: 'Hình thức thanh toán' }).count(),
    paymentOpenButton: await page.getByRole('button', { name: 'Thanh toán (F4)' }).count(),
    tableHeaders: await page.getByRole('table').evaluateAll(tables => tables.map(table =>
      Array.from(table.querySelectorAll('th')).map(th => th.textContent?.trim()).filter(Boolean).slice(0, 15))),
    tableStructures: await page.getByRole('table').evaluateAll(tables => tables.map(table => ({
      parentClass: table.parentElement?.className || '', grandparentClass: table.parentElement?.parentElement?.className || '',
      tbodyRows: table.querySelectorAll('tbody tr').length,
      visible: !!(table as HTMLElement).getClientRects().length,
      antTableAncestorClass: table.closest('.ant-table')?.className || null,
      outerHtmlStart: table.parentElement?.outerHTML.slice(0, 450) || ''
    }))),
    totalStructures: await page.getByText(/Tổng thanh toán/i).evaluateAll(labels => labels.map(label => ({
      html: label.parentElement?.outerHTML.slice(0, 700) || '',
      parentClass: label.parentElement?.className || ''
    }))),
    candidateAddButtons: await page.locator('button').evaluateAll(buttons => buttons.filter(button =>
      /plus|add|thêm/i.test(`${button.getAttribute('aria-label') || ''} ${button.getAttribute('title') || ''} ${button.className}`))
      .map(button => ({ ariaLabel: button.getAttribute('aria-label'), title: button.getAttribute('title'), className: button.className })).slice(0, 15))
  };
  await testInfo.attach('service-dom-summary.json', { body: Buffer.from(JSON.stringify(selectors)), contentType: 'application/json' });
  console.log('SERVICE_DOM ' + JSON.stringify(selectors));
});

test('SERVICE_PREVIEW - selected service and payable total without submit', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  test.skip(!servicePreviewMode, 'Run with MED315_RECEPTION_MODE=SERVICE_PREVIEW');
  if (new URL(med315Config.baseUrl).hostname !== QA_HOST) throw new Error('BLOCKED_ENVIRONMENT: QA host required.');
  const hostname = new URL(med315Config.baseUrl).hostname;
  if (
    hostname !== 'devmeta.315healthcare.com' ||
    process.env.MED315_SERVICE_PREVIEW_MUTATION_APPROVED !== 'YES'
  ) {
    throw new Error(
      'BLOCKED_PRECONDITION: SERVICE_PREVIEW requires approved QA environment.'
    );
  }
  await loginMed315(page);
  await page.getByRole('menuitem', { name: 'Tiếp nhận' }).click();
  await page.getByRole('link', { name: 'Thu ngân' }).click();
  await expect(page.getByRole('button', { name: 'Thanh toán (F4)' })).toBeVisible();
  const room = await readOrChooseQaRoom(page);
  const choice = await chooseApprovedService(page);
  const table = await selectedServiceTable(page);
  const beforeRows = await table.locator('.ant-table-body tbody tr.ant-table-row').count();
  const selected = await test.step('Select exactly one approved service', () => selectReceptionService(page, choice));
  expect(selected.name).toBe(choice.name);
  expect(selected.code, 'Selected service code must be present in the table').not.toBe('');
  const totalPayable = await test.step('Read final payable total', () => readTotalPayable(page, selected.finalAmount));
  const afterRows = await table.locator('.ant-table-body tbody tr.ant-table-row').count();
  expect(afterRows).toBe(beforeRows + 1);
  console.log(`SERVICE_PREVIEW configuredBranch=${med315Config.branch} room=${room} tab=${choice.category} service=${selected.name} price=${selected.price} final=${selected.finalAmount} total=${totalPayable}`);
  await testInfo.attach('service-preview-result.json', { body: Buffer.from(JSON.stringify({
    configuredBranch: med315Config.branch, room, category: choice.category, service: selected, beforeRows, afterRows, totalPayable
  })), contentType: 'application/json' });
  await page.screenshot({ path: testInfo.outputPath('service-preview.png'), fullPage: true,
    style: '* { color: transparent !important; text-shadow: none !important; } input { -webkit-text-security: disc !important; }' });
});

test('PAYMENT_PREVIEW - shortcut P without confirming payment', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  test.skip(!paymentPreviewMode, 'Run with MED315_RECEPTION_MODE=PAYMENT_PREVIEW');
  if (new URL(med315Config.baseUrl).hostname !== QA_HOST) throw new Error('BLOCKED_ENVIRONMENT: QA host required.');
  if (!process.env.MED315_APPROVED_SYNTHETIC_PHONES &&
      process.env.MED315_QA_NOTIFICATIONS_DISABLED_CONFIRMED !== 'YES') {
    throw new Error('BLOCKED_NOTIFICATION_SAFETY: random phones require verified QA SMS/ZNS/call disablement or mock.');
  }
  await test.step('01 - Open QA cashier', async () => {
    await loginMed315(page);
    await page.getByRole('menuitem', { name: 'Tiếp nhận' }).click();
    await page.getByRole('link', { name: 'Thu ngân' }).click();
    await expect(page.getByRole('button', { name: 'Thanh toán (F4)' })).toBeVisible();
  });
  await test.step('Check patient and guardian phone locators are distinct', async () => {
    const patientPhone = await fieldInput(page, 'SĐT ');
    const guardianPhone = await fieldInput(page, 'SĐT Ng.nhà');
    const guardianElement = await guardianPhone.elementHandle();
    expect(guardianElement).not.toBeNull();
    expect(await patientPhone.evaluate((element, guardian) => element !== guardian, guardianElement)).toBe(true);
  });
  const room = await readOrChooseQaRoom(page);
  const profile = approvedPatientProfile(room);
  const patient = await test.step('02 - Generate approved synthetic patient for room', () => generateSyntheticPatient(profile));
  await test.step('02 - Fill synthetic patient identity', () => fillPatientIdentity(page, patient));
  await test.step('03 - Fill synthetic family information', () => fillFamilyInformation(page, patient));
  await test.step('04 - Fill synthetic additional information', () => fillPatientAdditionalInfo(page, patient));
  await test.step('05 - Fill synthetic vital signs', () => fillVitalSigns(page, patient));
  await test.step('06 - Verify synthetic patient form', async () => {
    await verifyReceptionForm(page, patient);
    const required = ['Tên BN', 'Ngày sinh', 'SĐT ', 'Địa chỉ', 'Lý do'];
    const missing: string[] = [];
    for (const label of required) {
      if (!(await (await fieldInput(page, label)).inputValue()).trim()) missing.push(label.trim());
    }
    const occupation = await fieldContainer(page, 'Ng.Nghiệp');
    if (!(await occupation.locator('.ant-select-selection-item').textContent())?.trim()) missing.push('Ng.Nghiệp');
    if (missing.length) throw new Error(`BLOCKED_TEST_DATA: required patient fields empty: ${missing.join(', ')}`);
  });
  const choice = await chooseApprovedService(page);
  const selectedService = await test.step('07 - Select approved service', () => selectReceptionService(page, choice));
  const totalPayable = await test.step('08 - Read cashier total', () => readTotalPayable(page, selectedService.finalAmount));
  await test.step('Handle customer consultation before F4', () => handleCustomerConsultation(page));
  const openPayment = page.getByRole('button', { name: 'Thanh toán (F4)' });
  if (!(await openPayment.isEnabled())) {
    throw new Error('BLOCKED_PRECONDITION: F4 is disabled; patient form or consultation may be required. No patient was submitted.');
  }
  await test.step('09 - Open payment modal without submitting', () => openPayment.click());
  const modalLocator = page.locator('.ant-modal:visible');
  const requiredFormNotice = page.getByText(/Vui lòng nhập đầy đủ Tên bệnh nhân, Ngày sinh, SĐT, Nghề nghiệp và Địa chỉ/i);
  const consultationNotice = page.getByText(/Vui lòng nhập lý do không tư vấn/i);
  await expect.poll(async () => (await modalLocator.count()) > 0 || (await requiredFormNotice.count()) > 0 || (await consultationNotice.count()) > 0, {
    message: 'Waiting for payment modal or cashier validation'
  }).toBe(true);
  if (await modalLocator.count() === 0) {
    if (await consultationNotice.count()) throw new Error('BLOCKED_TEST_DATA: F4 requires customer consultation or a reason for no consultation.');
    throw new Error('BLOCKED_TEST_DATA: F4 did not open the payment modal. HIS requires Tên bệnh nhân, Ngày sinh, SĐT, Nghề nghiệp and Địa chỉ; the screenshot also shows Lý do khám validation. No patient was submitted.');
  }
  const modal = await paymentModal(page);
  const payableHeading = modal.getByRole('heading', { name: /^Tiền thanh toán:\s*[\d.,]+\s*VNĐ$/i });
  if (await payableHeading.count() !== 1) {
    throw new Error(`BLOCKED_DOM: payment modal payable heading count=${await payableHeading.count()}.`);
  }
  const payableText = (await payableHeading.innerText()).trim();
  const amountText = /^Tiền thanh toán:\s*([\d.,]+)\s*VNĐ$/i.exec(payableText)?.[1];
  if (!amountText) throw new Error('BLOCKED_DOM: payment modal payable amount is not readable.');
  const modalTotal = parseVnd(amountText);
  expect(modalTotal, `Modal payable ${modalTotal} VND differs from cashier ${totalPayable} VND`).toBe(totalPayable);
  const method = choosePaymentMethod();
  const enteredAmount = await test.step('10 - Press p for selected payment method', () =>
    preparePaymentWithShortcut(page, method, totalPayable));
  const confirm = modal.getByRole('button', { name: 'Thanh toán', exact: true });
  if (await confirm.count() !== 1) throw new Error(`BLOCKED_DOM: payment confirm button count=${await confirm.count()}.`);
  await expect(confirm).toBeEnabled();
  console.log(`PAYMENT_PREVIEW patientFields=${patient.citizenId ? 20 : 18} profile=${profile.name} age=${patient.ageYears} configuredBranch=${med315Config.branch} room=${room} category=${choice.category} service=${selectedService.name} method=${method} total=${totalPayable} shortcutAmount=${enteredAmount} modalOpen=true confirmEnabled=true`);
  await testInfo.attach('payment-preview-result.json', { body: Buffer.from(JSON.stringify({
    patientFields: patient.citizenId ? 20 : 18, profile: profile.name, ageYears: patient.ageYears,
    modalOpen: true, configuredBranch: med315Config.branch, room, category: choice.category,
    service: selectedService.name, totalPayable, method, enteredAmount, confirmEnabled: true
  })), contentType: 'application/json' });
  await page.screenshot({ path: testInfo.outputPath('payment-preview.png'), fullPage: true,
    style: '* { color: transparent !important; text-shadow: none !important; } input { -webkit-text-security: disc !important; }' });
});

test('FULL_E2E - CASH receipt verified in HIS', async ({ page }, testInfo) => {
  test.skip(process.env.MED315_RECEPTION_MODE !== 'FULL_E2E', 'Run only with MED315_RECEPTION_MODE=FULL_E2E');
  test.setTimeout(180_000);
  if (new URL(med315Config.baseUrl).hostname !== QA_HOST) throw new Error('BLOCKED_ENVIRONMENT: QA host required.');
  assertFullE2ePreconditions();
  let runId = randomUUID().slice(0, 8).toUpperCase();
  let status: 'PREPARED' | 'SUBMITTED' | 'VERIFIED' | 'UNKNOWN' | 'AMBIGUOUS' | 'NOT_VERIFIED' = 'PREPARED';
  let receiptCode: string | undefined;
  let patientCode: string | undefined;
  let totalPaid: number | undefined;
  let matchedReceipts = 0;
  try {
    await loginMed315(page);
    await page.getByRole('menuitem', { name: 'Tiếp nhận' }).click();
    await page.getByRole('link', { name: 'Thu ngân' }).click();
    if (new URL(page.url()).hostname !== QA_HOST) {
      throw new Error('BLOCKED_ENVIRONMENT: cashier navigation left the QA hostname.');
    }
    const cashierBanner = page.getByRole('banner');
    await expect(cashierBanner).toBeVisible({ timeout: 30_000 });
    const branchName = cashierBanner.getByText(med315Config.branch, { exact: true });
    const screenName = cashierBanner.getByText('Thu ngân', { exact: true });
    try {
      await expect(branchName).toHaveCount(1, { timeout: 30_000 });
      await expect(branchName).toBeVisible();
    } catch {
      throw new Error(`BLOCKED_BRANCH: cashier does not display configured branch=${med315Config.branch}; path=${new URL(page.url()).pathname}.`);
    }
    try {
      await expect(screenName).toHaveCount(1, { timeout: 30_000 });
      await expect(screenName).toBeVisible();
    } catch {
      throw new Error(`BLOCKED_NAVIGATION: cashier screen is not Thu ngân; path=${new URL(page.url()).pathname}.`);
    }
    try {
      await expect(page.getByRole('button', { name: 'Thanh toán (F4)' })).toBeVisible({ timeout: 60_000 });
    } catch {
      const loading = await page.getByRole('img', { name: 'Đang tải...' }).count();
      throw new Error(`BLOCKED_ENVIRONMENT: cashier UI not ready; branch=${med315Config.branch}; path=${new URL(page.url()).pathname}; loading=${loading}.`);
    }
    const room = await readOrChooseQaRoom(page);
    const patient = generateSyntheticPatient(approvedPatientProfile(room));
    runId = patient.id;
    await test.step('Fill and verify synthetic patient', async () => {
      await fillPatientIdentity(page, patient);
      await fillFamilyInformation(page, patient);
      await fillPatientAdditionalInfo(page, patient);
      await fillVitalSigns(page, patient);
      await verifyReceptionForm(page, patient);
    });
    const choice = await chooseApprovedService(page);
    if (choice.category !== 'Khám bệnh' || !choice.name) {
      throw new Error('BLOCKED_TEST_DATA: CASH FULL_E2E requires one configured Khám bệnh service.');
    }
    const service = await selectReceptionService(page, choice);
    const totalPayable = await readTotalPayable(page, service.finalAmount);
    totalPaid = totalPayable;
    await handleCustomerConsultation(page);
    await page.getByRole('button', { name: 'Thanh toán (F4)' }).click();
    const modal = await paymentModal(page);
    const payableHeading = modal.getByRole('heading', { name: /^Tiền thanh toán:\s*[\d.,]+\s*VNĐ$/i });
    if (await payableHeading.count() !== 1) throw new Error('BLOCKED_DOM: modal payable total is not unique.');
    const amountText = /^Tiền thanh toán:\s*([\d.,]+)\s*VNĐ$/i.exec((await payableHeading.innerText()).trim())?.[1];
    if (!amountText || parseVnd(amountText) !== totalPayable) throw new Error('BLOCKED_DOM: modal and cashier totals differ.');
    await preparePaymentWithShortcut(page, 'CASH', totalPayable);
    const confirm = modal.getByRole('button', { name: 'Thanh toán', exact: true });
    if (await confirm.count() !== 1) throw new Error('BLOCKED_DOM: payment confirmation button is not unique.');
    await expect(confirm).toBeEnabled();

    // A click may have reached HIS even if the UI times out. Never retry it.
    // The receipt tab is the sole PASS criterion for this test.
    status = 'UNKNOWN';
    const submittedAt = new Date();
    await confirm.click();
    await expect(modal).toBeHidden({ timeout: 30_000 });
    status = 'SUBMITTED';
    const verification = await verifyReceiptInCashier(page, {
      patientName: patient.name, branch: med315Config.branch, submittedAt,
      totalPayable, totalDiscount: service.discount
    });
    status = verification.status;
    matchedReceipts = verification.matchedRows;
    receiptCode = verification.receiptCode;
    patientCode = verification.patientCode;
    if (status !== 'VERIFIED') throw new Error(`${status}: receipt UI did not uniquely verify this run; do not resubmit.`);
  } finally {
    await testInfo.attach('full-e2e-minimal-evidence.json', {
      body: Buffer.from(JSON.stringify({ runId, status, receiptCode, patientCode,
        branch: med315Config.branch, expectedTotal: totalPaid,
        cashAmount: status === 'VERIFIED' ? totalPaid : undefined,
        paymentAmount: status === 'VERIFIED' ? totalPaid : undefined, matchedReceipts })),
      contentType: 'application/json'
    });
  }
});

test('QA_OPTIONS_DOM - read relation and occupation options', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  test.skip(!qaOptionsMode, 'Run with MED315_RECEPTION_MODE=QA_OPTIONS_DOM');
  if (new URL(med315Config.baseUrl).hostname !== QA_HOST) throw new Error('BLOCKED_ENVIRONMENT: QA host required.');
  await loginMed315(page);
  await page.getByRole('menuitem', { name: 'Tiếp nhận' }).click();
  await page.getByRole('link', { name: 'Thu ngân' }).click();
  await expect(page.getByRole('button', { name: 'Thanh toán (F4)' })).toBeVisible({ timeout: 90_000 });
  const patientPhone = await fieldInput(page, 'SĐT ');
  const guardianPhone = await fieldInput(page, 'SĐT Ng.nhà');
  const guardianElement = await guardianPhone.elementHandle();
  expect(guardianElement).not.toBeNull();
  expect(await patientPhone.evaluate((element, guardian) => element !== guardian, guardianElement)).toBe(true);
  console.log('QA_OPTIONS_DOM phone locators: patient=1, guardian=1, distinct=true');
  const options: Record<string, string[]> = {};
  for (const label of ['Người nhà', 'Ng.Nghiệp']) {
    const container = await fieldContainer(page, label);
    const select = container.locator('.ant-select');
    if (await select.count() !== 1) throw new Error(`BLOCKED_DOM: ${label} select count=${await select.count()}.`);
    await select.click();
    const listId = await select.locator('input[role="combobox"]').getAttribute('aria-controls');
    if (!listId) throw new Error(`BLOCKED_DOM: ${label} select has no aria-controls list.`);
    const activeOptions = page.locator(`[id="${listId}"] [role="option"]`);
    await expect.poll(() => activeOptions.count()).toBeGreaterThan(0);
    options[label] = (await activeOptions.allTextContents()).map(value => value.trim()).filter(Boolean);
    await page.keyboard.press('Escape');
  }
  await testInfo.attach('qa-form-options.json', { body: Buffer.from(JSON.stringify(options)), contentType: 'application/json' });
  console.log('QA_OPTIONS_DOM ' + JSON.stringify(options));
});

function requiredFixture(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`BLOCKED_PRECONDITION: ${name} is required.`);
  return value;
}

type PatientProfileName = 'PEDIATRIC' | 'MATERNITY' | 'ADULT';
type NumericRange = [number, number];
type PatientProfile = {
  name: PatientProfileName;
  ageYears: NumericRange;
  vitals: { pulse: NumericRange; temperatureTenths: NumericRange; systolic: NumericRange;
    diastolic: NumericRange; spo2: NumericRange; height: NumericRange; weight: NumericRange;
    respiratoryRate: NumericRange };
  requireCitizenId: boolean;
};

function approvedPatientProfile(room: string): PatientProfile {
  const name = (process.env.MED315_PATIENT_PROFILE?.trim().toUpperCase() ||
    (room === 'Phòng khám nhi 1' ? 'PEDIATRIC' : '')) as PatientProfileName;
  if (!['PEDIATRIC', 'MATERNITY', 'ADULT'].includes(name)) {
    throw new Error('BLOCKED_TEST_DATA: MED315_PATIENT_PROFILE must be PEDIATRIC, MATERNITY or ADULT.');
  }
  let rooms: Record<string, string[]> | undefined;
  let configured: Record<string, Omit<PatientProfile, 'name'>> | undefined;
  try {
    if (process.env.MED315_APPROVED_PROFILE_ROOMS_JSON) rooms = JSON.parse(process.env.MED315_APPROVED_PROFILE_ROOMS_JSON);
    if (process.env.MED315_APPROVED_PATIENT_PROFILES_JSON) configured = JSON.parse(process.env.MED315_APPROVED_PATIENT_PROFILES_JSON);
  } catch { throw new Error('BLOCKED_TEST_DATA: profile room or patient profile override JSON is invalid.'); }
  if (rooms && (!Array.isArray(rooms[name]) || !rooms[name].includes(room))) {
    throw new Error(`BLOCKED_TEST_DATA: K.Phòng is not configured for MED315_PATIENT_PROFILE=${name}.`);
  }
  if (!rooms && (name !== 'PEDIATRIC' || room !== 'Phòng khám nhi 1')) {
    throw new Error('BLOCKED_TEST_DATA: MED315_APPROVED_PROFILE_ROOMS_JSON is required for this room/profile.');
  }
  const pediatricDefault: PatientProfile = {
    name: 'PEDIATRIC', ageYears: [6, 12], requireCitizenId: false,
    vitals: { pulse: [70, 110], temperatureTenths: [360, 375], systolic: [90, 110],
      diastolic: [55, 75], spo2: [96, 100], height: [110, 150], weight: [18, 50], respiratoryRate: [16, 24] }
  };
  const profile = configured?.[name] || (name === 'PEDIATRIC' ? pediatricDefault : undefined);
  const range = (value: unknown): value is NumericRange => Array.isArray(value) && value.length === 2 &&
    value.every(item => Number.isInteger(item) && item >= 0) && value[0] <= value[1];
  const vitalKeys = ['pulse', 'temperatureTenths', 'systolic', 'diastolic', 'spo2',
    'height', 'weight', 'respiratoryRate'] as const;
  if (!profile || !range(profile.ageYears) || profile.ageYears[1] > 120 ||
      typeof profile.requireCitizenId !== 'boolean' ||
      vitalKeys.some(key => !range(profile.vitals?.[key]))) {
    throw new Error(`BLOCKED_TEST_DATA: QA-approved age, vital ranges and CCCD rule are required for ${name}.`);
  }
  return { ...profile, name };
}

function generateSyntheticPatient(profile?: PatientProfile) {
  const configuredPhones = process.env.MED315_APPROVED_SYNTHETIC_PHONES?.trim();
  if (!configuredPhones && process.env.MED315_QA_NOTIFICATIONS_DISABLED_CONFIRMED !== 'YES') {
    throw new Error('BLOCKED_NOTIFICATION_SAFETY: QA outbound SMS/ZNS/calls must be disabled or mocked before random phones.');
  }
  const randomPhone = () => `03${randomInt(2, 10)}${String(randomInt(0, 10_000_000)).padStart(7, '0')}`;
  const phones = configuredPhones ? configuredPhones.split(',').map(v => v.trim()) : [randomPhone(), randomPhone()];
  if (!configuredPhones) while (phones[0] === phones[1]) phones[1] = randomPhone();
  if (phones.length < 2 || phones.some(v => !/^0\d{9}$/.test(v)) || phones[0] === phones[1]) {
    throw new Error('BLOCKED_TEST_DATA: phone fixtures must be distinct and match HIS format.');
  }
  const id = randomUUID().slice(0, 8).toUpperCase();
  const today = new Date();
  const ageYears = profile ? randomInt(profile.ageYears[0], profile.ageYears[1] + 1) : randomInt(20, 46);
  const birthYear = today.getFullYear() - ageYears;
  const birthDay = Math.min(today.getDate(), new Date(birthYear, today.getMonth() + 1, 0).getDate());
  const birth = new Date(birthYear, today.getMonth(), birthDay);
  const year = birth.getFullYear();
  const month = birth.getMonth() + 1;
  const day = birth.getDate();
  const issueDate = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
  const pick = (key: keyof PatientProfile['vitals'], fallback: NumericRange) => {
    const [min, max] = profile?.vitals[key] ?? fallback;
    return randomInt(min, max + 1);
  };
  return {
    id, ageYears, name: `QA TEST ${id}`, phone: phones[0],
    birthDate: `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`,
    gender: randomInt(0, 2) === 0 ? 'Nam' : 'Nữ',
    relativeName: `QA TEST NGUOI NHA ${id}`, relativePhone: phones[1],
    citizenId: profile?.requireCitizenId === false ? '' : requiredFixture('MED315_APPROVED_SYNTHETIC_CCCD'), issueDate,
    address: `QA TEST ADDRESS ${id}`, reason: 'QA TEST - kiểm tra tiếp nhận',
    note: 'QA AUTOMATION TEST',
    pulse: pick('pulse', [60, 100]), temperature: (pick('temperatureTenths', [365, 375]) / 10).toFixed(1),
    bloodPressure: `${pick('systolic', [105, 130])}/${pick('diastolic', [65, 85])}`,
    spo2: pick('spo2', [96, 100]), height: pick('height', [150, 185]), weight: pick('weight', [50, 90]),
    respiratoryRate: pick('respiratoryRate', [12, 20]),
    // Adult head circumference is not generated until the QA form contract defines its use.
  };
}

async function fieldContainer(page: Page, label: string): Promise<Locator> {
  const normalizedLabel = label.trim().replace(/\s+/g, ' ');
  const escapedLabel = normalizedLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const exactLabel = new RegExp(`^\\s*\\*?\\s*${escapedLabel}\\s*(?:\\(\\d+\\/\\d+\\))?\\s*:?\\s*$`, 'i');
  const labelNode = page.locator('p').filter({ hasText: exactLabel });
  if (await labelNode.count() !== 1) {
    const phoneLabels = await page.locator('p').evaluateAll(nodes => nodes.map(node => node.textContent?.trim() || '')
      .filter(text => /^\*?\s*SĐT(?:\s|:|\()/i.test(text))
      .map(text => text.replace(/\b\d{10}\b/g, '[REDACTED]').slice(0, 80)).slice(0, 10));
    throw new Error(`BLOCKED_DOM: ${normalizedLabel} exact label count is ${await labelNode.count()}; SĐT labels=${JSON.stringify(phoneLabels)}.`);
  }
  const container = labelNode.locator('xpath=ancestor::div[contains(concat(" ", normalize-space(@class), " "), " flex-row ") and .//input][1]');
  if (await container.count() !== 1) throw new Error(`BLOCKED_DOM: ${label} container count is ${await container.count()}.`);
  return container;
}

async function fieldInput(page: Page, label: string): Promise<Locator> {
  const isDate = label === 'Ngày sinh' || label === 'Ngày cấp';
  const container = isDate ? dateFieldContainer(page, label) : await fieldContainer(page, label);
  const input = isDate ? datePickerInput(container) : container.locator('input:not([disabled]), textarea:not([disabled])');
  if (await input.count() !== 1) throw new Error(`BLOCKED_DOM: ${label} input count is ${await input.count()}.`);
  return input;
}

function datePickerInput(container: Locator): Locator {
  return container.locator('.ant-picker input[placeholder="Chọn thời điểm"]');
}

function dateFieldContainer(page: Page, label: string): Locator {
  return page.locator('li.flex.flex-row').filter({ hasText: new RegExp(`^\\s*\\*?\\s*${label}\\s*:`, 'i') });
}

async function fillField(page: Page, label: string, value: string | number): Promise<void> {
  const input = await fieldInput(page, label);
  await input.fill(String(value));
  await expect(input).toHaveValue(String(value));
}

async function selectExistingOption(page: Page, label: string, optionName: string): Promise<void> {
  const container = page.locator('div.flex.flex-row').filter({ hasText: new RegExp(`${label}\\s*:`, 'i') });
  if (await container.count() !== 1) throw new Error(`BLOCKED_DOM: ${label} container count is ${await container.count()}.`);
  const select = container.locator('.ant-select');
  if (await select.count() !== 1) throw new Error(`BLOCKED_DOM: ${label} select count is ${await select.count()}.`);
  await select.click();
  const option = page.getByRole('option', { name: optionName, exact: true });
  if (await option.count() !== 1) throw new Error(`BLOCKED_DOM: ${label} option ${optionName} is not unique or absent.`);
  await option.click();
  await expect(select).toContainText(optionName);
}

async function fillPatientIdentity(page: Page, patient: Patient): Promise<void> {
  await fillField(page, 'Tên BN', patient.name);
  await fillField(page, 'SĐT ', patient.phone);
  await fillField(page, 'Ngày sinh', patient.birthDate);
  await selectExistingOption(page, 'Giới tính', patient.gender);
}

async function fillFamilyInformation(page: Page, patient: Patient): Promise<void> {
  // Option names must come from the QA-approved catalog, never invented here.
  await selectExistingOption(page, 'Người nhà', process.env.MED315_APPROVED_RELATION_OPTION?.trim() ||
    (patient.ageYears >= 6 && patient.ageYears <= 12 ? 'Mẹ' : requiredFixture('MED315_APPROVED_RELATION_OPTION')));
  await fillField(page, 'Tên Ng.nhà', patient.relativeName);
  await fillField(page, 'SĐT Ng.nhà', patient.relativePhone);
}

async function fillPatientAdditionalInfo(page: Page, patient: Patient): Promise<void> {
  if (patient.citizenId) {
    await fillField(page, 'CCCD', patient.citizenId);
    await fillField(page, 'Ngày cấp', patient.issueDate);
  }
  await selectExistingOption(page, 'Ng.Nghiệp', process.env.MED315_APPROVED_OCCUPATION_OPTION?.trim() ||
    (patient.ageYears >= 6 && patient.ageYears <= 12 ? 'Sinh viên, học sinh' : requiredFixture('MED315_APPROVED_OCCUPATION_OPTION')));
  await fillField(page, 'Địa chỉ', patient.address);
  await fillField(page, 'Ghi chú', patient.note);
  await fillField(page, 'Lý do', patient.reason);
}

async function fillVitalSigns(page: Page, patient: Patient): Promise<void> {
  await fillField(page, 'Mạch', patient.pulse);
  await fillField(page, 'Nhiệt độ', patient.temperature);
  await fillField(page, 'Huyết áp', patient.bloodPressure);
  await fillField(page, 'Spo2', patient.spo2);
  await fillField(page, 'Chiều cao', patient.height);
  await fillField(page, 'Cân nặng', patient.weight);
  await fillField(page, 'Nhịp thở', patient.respiratoryRate);
}

async function verifyReceptionForm(page: Page, patient: Patient): Promise<void> {
  await expect(await fieldInput(page, 'Tên BN')).toHaveValue(patient.name);
  await expect(await fieldInput(page, 'SĐT ')).toHaveValue(patient.phone);
  await expect(await fieldInput(page, 'Ghi chú')).toHaveValue(patient.note);
  await expect(await fieldInput(page, 'Mạch')).toHaveValue(String(patient.pulse));
}

test('MED315 - Tiếp nhận và thanh toán QA', async ({ page }, testInfo) => {
  test.skip(locatorMode || serviceDomMode || servicePreviewMode || paymentPreviewMode || qaOptionsMode ||
    process.env.MED315_RECEPTION_MODE === 'FULL_E2E', 'Discovery, preview and FULL_E2E have separate tests');
  test.setTimeout(120_000);
  if (new URL(med315Config.baseUrl).hostname !== QA_HOST) throw new Error('BLOCKED_PRECONDITION: QA host required.');
  if (process.env.MED315_RECEPTION_MODE === 'FULL_E2E') {
    assertFullE2ePreconditions();
  }
  if (process.env.MED315_FORM_INPUT_NO_AUTOSAVE_CONFIRMED !== 'YES') {
    throw new Error('BLOCKED_PRECONDITION: form input must be confirmed not to autosave business data.');
  }
  const patient = await test.step('00 - Sinh dữ liệu synthetic', () => generateSyntheticPatient());
  await testInfo.attach('synthetic-patient.json', { body: Buffer.from(JSON.stringify(patient)), contentType: 'application/json' });
  const blockedMutations: string[] = [];
  await test.step('01 - Mở Tiếp nhận > Thu ngân', async () => {
    await loginMed315(page);
    await page.context().route('**/*', async route => {
      const request = route.request();
      if (['GET', 'HEAD', 'OPTIONS'].includes(request.method())) return route.continue();
      const path = new URL(request.url()).pathname;
      blockedMutations.push(`${request.method()} ${path}`);
      await route.abort('blockedbyclient');
    });
    await page.getByRole('menuitem', { name: 'Tiếp nhận' }).click();
    await page.getByRole('link', { name: 'Thu ngân' }).click();
    if (blockedMutations.length) throw new Error(`BLOCKED_MUTATION: ${blockedMutations.join(', ')}`);
  });
  await test.step('02 - Thông tin định danh', () => fillPatientIdentity(page, patient));
  await test.step('03 - Thông tin người nhà', () => fillFamilyInformation(page, patient));
  await test.step('04 - Thông tin bổ sung', () => fillPatientAdditionalInfo(page, patient));
  await test.step('05 - Sinh hiệu', () => fillVitalSigns(page, patient));
  await test.step('06 - Xác minh form', () => verifyReceptionForm(page, patient));
  if (blockedMutations.length) throw new Error(`BLOCKED_MUTATION: ${blockedMutations.join(', ')}`);
  await test.step('07 - Screenshot FORM_ONLY', async () => {
    await page.screenshot({ path: testInfo.outputPath('reception-form-only.png'), fullPage: true });
  });
});
