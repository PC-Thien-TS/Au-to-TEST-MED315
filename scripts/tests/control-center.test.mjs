import assert from 'node:assert/strict';
import test from 'node:test';
import { getControlCenterMetadata } from '../../dashboard/lib/control-center/metadata.ts';
import {
  apiErrorMessage,
  availableEnvironments,
  availableModules,
  availableSuites,
  buildRunPayload,
  compatibleBranches,
  compatibleProfiles,
  matchingTests,
  parameterDefaults,
  runEligibility,
  shouldPoll,
  statusMeaning,
  validateUiParameters
} from '../../dashboard/lib/control-center/model.ts';

const metadata = getControlCenterMetadata();
const warehouse = metadata.find(entry => entry.id === 'SMOKE-WAREHOUSE');

test('registry projection exposes safe render metadata only', () => {
  assert.ok(metadata.length > 0);
  assert.equal(warehouse.name, 'MED315 Warehouse smoke');
  assert.deepEqual(Object.keys(warehouse).sort(), [
    'description', 'environments', 'id', 'module', 'name', 'parameters', 'readOnly', 'roles', 'status', 'suite'
  ]);
  const serialized = JSON.stringify(metadata);
  for (const forbidden of ['specFiles', 'runnerType', 'scriptPath', 'storageState', 'password', 'token']) {
    assert.equal(serialized.includes(forbidden), false);
  }
});

test('environment filtering uses registry support', () => {
  assert.deepEqual(availableEnvironments(metadata), ['QA', 'STAGING', 'PRODUCTION']);
  const stagingOnly = [{ ...warehouse, environments: ['STAGING'] }];
  assert.deepEqual(availableEnvironments(stagingOnly), ['STAGING']);
});

test('suite filtering follows the selected environment', () => {
  const functionalQa = { ...warehouse, id: 'FUNCTIONAL-QA', suite: 'Functional', environments: ['QA'] };
  assert.deepEqual(availableSuites([...metadata, functionalQa], 'STAGING'), ['Smoke']);
  assert.deepEqual(availableSuites([...metadata, functionalQa], 'QA'), ['Smoke', 'Permission', 'Functional']);
});

test('module and test filtering cascade', () => {
  assert.ok(availableModules(metadata, 'STAGING', 'Smoke').includes('Warehouse'));
  assert.deepEqual(matchingTests(metadata, 'STAGING', 'Smoke', 'Warehouse').map(entry => entry.id), ['SMOKE-WAREHOUSE']);
});

test('ACTIVE is runnable while QUARANTINED and DISABLED are not', () => {
  assert.equal(runEligibility(warehouse, 'STAGING', false).runnable, true);
  for (const status of ['QUARANTINED', 'DISABLED']) {
    assert.equal(runEligibility({ ...warehouse, status }, 'STAGING', false).runnable, false);
  }
});

test('dynamic parameter defaults come from registry metadata', () => {
  assert.deepEqual(parameterDefaults(warehouse), { workers: 1, retries: 0, headed: false });
});

test('invalid number parameters are rejected client-side', () => {
  assert.deepEqual(validateUiParameters(warehouse, { workers: 0, retries: 0, headed: false }), {
    workers: 'workers must be at least 1.'
  });
  assert.match(validateUiParameters(warehouse, { workers: 1.5, retries: 0, headed: false }).workers, /integer/);
});

test('run payload contains only approved fields and parameters', () => {
  const payload = buildRunPayload(warehouse, 'STAGING', 'DEFAULT', 'DEFAULT_BRANCH', {
    workers: 2,
    retries: 0,
    headed: false,
    command: 'untrusted',
    cwd: 'untrusted'
  });
  assert.deepEqual(payload, {
    testId: 'SMOKE-WAREHOUSE',
    environment: 'STAGING',
    profileId: 'DEFAULT',
    branchId: 'DEFAULT_BRANCH',
    parameters: { workers: 2, retries: 0, headed: false }
  });
});

test('profile and branch options follow role and environment metadata', () => {
  const profiles = [{ id: 'DEFAULT', name: 'Default', roles: ['MED315_USER'], environments: ['STAGING'], status: 'ACTIVE', configured: true },
    { id: 'DOCTOR', name: 'Doctor', roles: ['DOCTOR'], environments: ['STAGING'], status: 'ACTIVE', configured: true }];
  const branches = [{ id: 'DEFAULT_BRANCH', name: 'Configured', environments: ['STAGING'], status: 'ACTIVE' }];
  assert.deepEqual(compatibleProfiles(profiles, warehouse, 'STAGING').map(item => item.id), ['DEFAULT']);
  assert.deepEqual(compatibleBranches(branches, 'STAGING').map(item => item.id), ['DEFAULT_BRANCH']);
});

test('Production requires confirmation and rejects non-read-only tests', () => {
  assert.equal(runEligibility(warehouse, 'PRODUCTION', false).runnable, false);
  assert.equal(runEligibility(warehouse, 'PRODUCTION', true).runnable, true);
  assert.equal(runEligibility({ ...warehouse, readOnly: false }, 'PRODUCTION', true).runnable, false);
});

test('409 maps to the friendly busy message', () => {
  assert.equal(
    apiErrorMessage(409),
    'Another automation run is currently active. Wait for it to finish before starting a new run.'
  );
});

test('all lifecycle statuses have distinct UI meanings', () => {
  const statuses = ['QUEUED', 'RUNNING', 'PASSED', 'FAILED', 'ERROR'];
  const meanings = statuses.map(statusMeaning);
  assert.equal(new Set(meanings).size, statuses.length);
  assert.match(statusMeaning('FAILED'), /Tests executed/);
  assert.match(statusMeaning('ERROR'), /controller or launcher/);
});

test('polling continues only for non-terminal states', () => {
  assert.equal(shouldPoll('QUEUED'), true);
  assert.equal(shouldPoll('RUNNING'), true);
  assert.equal(shouldPoll('PASSED'), false);
  assert.equal(shouldPoll('FAILED'), false);
  assert.equal(shouldPoll('ERROR'), false);
});
