import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getAllTests,
  getRunnableTests,
  getTestById,
  getTestsByModule,
  getTestsBySuite,
  validateTestRegistry
} from '../../registry/med315-test-registry.ts';

const clone = value => structuredClone(value);

test('registry loads successfully with unique IDs', () => {
  const tests = getAllTests();
  assert.equal(tests.length, 17);
  assert.equal(new Set(tests.map(entry => entry.id)).size, tests.length);
  assert.doesNotThrow(() => validateTestRegistry(tests));
});

test('Warehouse and Reports smoke entries use their Smart Runner specs', () => {
  assert.deepEqual(getTestsByModule('Warehouse').map(entry => entry.execution.runner.specFiles), [
    ['med315/smoke/06-warehouse.spec.ts']
  ]);
  assert.deepEqual(getTestsByModule('Reports').map(entry => entry.execution.runner.specFiles), [
    ['med315/smoke/11-reports.spec.ts']
  ]);
});

test('getTestById returns the requested definition', () => {
  assert.equal(getTestById('SMOKE-LOGIN')?.module, 'Login');
  assert.equal(getTestById('missing'), undefined);
});

test('dedicated KPI report permission entry is QA-only and read-only', () => {
  const entry = getTestById('KPI-PERMISSION-REPORT');
  assert.deepEqual(entry.environments, ['QA']);
  assert.equal(entry.execution.readOnly, true);
  assert.deepEqual(entry.execution.runner.specFiles, ['med315/permissions/kpi-report-permission.spec.ts']);
});

test('query results cannot mutate shared registry state', () => {
  const entry = getTestById('SMOKE-LOGIN');
  assert.equal(Object.isFrozen(entry), true);
  assert.equal(Object.isFrozen(entry.execution.runner.specFiles), true);
  assert.throws(() => { entry.name = 'changed'; }, TypeError);
  assert.equal(getTestById('SMOKE-LOGIN').name, 'MED315 Login smoke');
});

test('filters by module, suite and runnable criteria', () => {
  assert.equal(getTestsByModule('Cashier').length, 1);
  assert.equal(getTestsBySuite('Smoke').length, 15);
  assert.equal(getRunnableTests({ environment: 'PRODUCTION' }).length, 15);
  assert.equal(getRunnableTests({ environment: 'QA', status: 'QUARANTINED' }).length, 0);
});

test('rejects duplicate IDs', () => {
  const entry = clone(getAllTests()[0]);
  assert.throws(() => validateTestRegistry([entry, clone(entry)]), /Duplicate registry test ID/);
});

test('rejects empty IDs and unsupported runner types', () => {
  const emptyId = clone(getAllTests()[0]);
  emptyId.id = '  ';
  assert.throws(() => validateTestRegistry([emptyId]), /non-empty ID/);

  const invalidRunner = clone(getAllTests()[0]);
  invalidRunner.execution.runnerType = 'SHELL_COMMAND';
  assert.throws(() => validateTestRegistry([invalidRunner]), /unsupported runner type/);
});

test('rejects an unsupported environment', () => {
  const entry = clone(getAllTests()[0]);
  entry.environments = ['LOCAL'];
  assert.throws(() => validateTestRegistry([entry]), /unsupported environment/);
});

test('rejects invalid parameter schemas and defaults', () => {
  const noOptions = clone(getAllTests()[0]);
  noOptions.parameters = { role: { type: 'select', options: [] } };
  assert.throws(() => validateTestRegistry([noOptions]), /non-empty options/);

  const wrongDefault = clone(getAllTests()[0]);
  wrongDefault.parameters = { enabled: { type: 'boolean', default: 'yes' } };
  assert.throws(() => validateTestRegistry([wrongDefault]), /boolean default/);
});
