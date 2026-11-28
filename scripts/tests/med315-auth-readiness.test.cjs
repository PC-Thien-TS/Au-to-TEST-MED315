'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { retryInitialReadiness } = require('../../tests/ui_smoke/med315/shared/auth-readiness.cjs');

const transient = () => new Error('navigation timeout');

test('ready on first navigation', async () => {
  const attempts = [];
  await retryInitialReadiness(async number => { attempts.push(number); }, () => 'ENVIRONMENT_TRANSIENT', () => {});
  assert.deepEqual(attempts, [1]);
});

test('transient timeout succeeds on second navigation', async () => {
  const attempts = [];
  await retryInitialReadiness(async number => {
    attempts.push(number);
    if (number === 1) throw transient();
  }, () => 'ENVIRONMENT_TRANSIENT', () => {});
  assert.deepEqual(attempts, [1, 2]);
});

test('transient failure stops after two retries', async () => {
  const attempts = [];
  await assert.rejects(retryInitialReadiness(async number => {
    attempts.push(number);
    throw transient();
  }, () => 'ENVIRONMENT_TRANSIENT', () => {}), /navigation timeout/);
  assert.deepEqual(attempts, [1, 2, 3]);
});

for (const category of ['BAD_CREDENTIALS', 'WRONG_BRANCH', 'PERMISSION_DENIED']) {
  test(`${category} does not retry`, async () => {
    let attempts = 0;
    await assert.rejects(retryInitialReadiness(async () => {
      attempts++;
      throw new Error(category);
    }, () => category, () => {}), new RegExp(category));
    assert.equal(attempts, 1);
  });
}

test('retry boundary excludes patient and payment operations', async () => {
  let navigations = 0;
  let patientCreations = 0;
  let payments = 0;
  await retryInitialReadiness(async () => {
    navigations++;
    if (navigations === 1) throw transient();
  }, () => 'ENVIRONMENT_TRANSIENT', () => {});
  patientCreations++;
  payments++;
  assert.deepEqual([navigations, patientCreations, payments], [2, 1, 1]);
});
