import { test, expect } from '../shared/test';
import { loginMed315, med315Config } from '../shared/auth';

test('READ_ONLY_DOM reception controls', async ({ page }, testInfo) => {
  if (new URL(med315Config.baseUrl).hostname !== 'devmeta.315healthcare.com') {
    throw new Error('READ_ONLY_DOM requires QA host');
  }
  await loginMed315(page);
  await page.getByRole('menuitem', { name: 'Tiếp nhận' }).click();
  await page.getByRole('link', { name: 'Thu ngân' }).click();
  await expect(page.getByRole('button', { name: 'Thanh toán (F4)' })).toBeVisible();
  const controls = await page.locator('input,textarea,select,[role="combobox"],[role="radio"],[role="checkbox"]').evaluateAll(elements =>
    elements.map((element, index) => {
      const input = element as HTMLInputElement;
      const id = input.id;
      const label = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent?.trim() : undefined;
      return {
        index, tag: element.tagName.toLowerCase(), type: input.type || null,
        name: input.name || null, id: id || null, role: element.getAttribute('role'),
        placeholder: input.placeholder || null, ariaLabel: element.getAttribute('aria-label'),
        label: label || null, required: input.required || element.getAttribute('aria-required') === 'true',
        disabled: input.disabled, readOnly: input.readOnly,
        options: element instanceof HTMLSelectElement ? Array.from(element.options).map(option => option.textContent?.trim()) : undefined
      };
    })
  );
  await testInfo.attach('reception-dom-metadata.json', {
    body: Buffer.from(JSON.stringify(controls, null, 2)), contentType: 'application/json'
  });
  console.log(`READ_ONLY_DOM: ${controls.length} controls captured; no values captured`);
});
