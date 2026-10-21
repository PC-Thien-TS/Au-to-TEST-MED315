import assert from 'node:assert/strict';
import test from 'node:test';
import { getTestById } from '../../registry/med315-test-registry.ts';
import { buildSmartSmokeInvocation } from '../../dashboard/lib/runner-api/adapter.ts';
import { RunnerController } from '../../dashboard/lib/runner-api/controller.ts';
import { assertLocalSameOrigin } from '../../dashboard/lib/runner-api/security.ts';
import { InMemoryRunStore } from '../../dashboard/lib/runner-api/store.ts';
import { RunnerApiError, validateRunRequest } from '../../dashboard/lib/runner-api/validation.ts';

process.env.MED315_USERNAME ||= 'synthetic-control-user';
process.env.MED315_PASSWORD ||= 'synthetic-control-password';

const validWarehouse = {
  testId: 'SMOKE-WAREHOUSE',
  environment: 'STAGING',
  profileId: 'DEFAULT',
  branchId: 'DEFAULT_BRANCH',
  parameters: { workers: 2, retries: 0, headed: false }
};

const immediateLauncher = (exitCode = 0) => ({
  async launch(_request, callbacks) {
    callbacks.onStarted();
    return exitCode;
  }
});

const waitForFinal = async (controller, runId) => {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const run = controller.get(runId);
    if (['PASSED', 'FAILED', 'ERROR'].includes(run.status)) return run;
    await new Promise(resolve => setTimeout(resolve, 2));
  }
  throw new Error('Timed out waiting for mocked run completion.');
};

const expectApiError = (callback, status, code) => {
  assert.throws(callback, error => {
    assert.equal(error instanceof RunnerApiError, true);
    assert.equal(error.status, status);
    assert.equal(error.code, code);
    return true;
  });
};

test('accepts a valid STAGING Warehouse request from the registry', async () => {
  const controller = new RunnerController(new InMemoryRunStore(), immediateLauncher(0));
  const accepted = controller.create(validWarehouse);
  assert.equal(accepted.testId, 'SMOKE-WAREHOUSE');
  assert.equal(accepted.module, 'Warehouse');
  assert.equal(accepted.environment, 'STAGING');
  assert.equal((await waitForFinal(controller, accepted.runId)).status, 'PASSED');
});

test('rejects unknown tests and unsupported environments', () => {
  expectApiError(() => validateRunRequest({ ...validWarehouse, testId: 'SMOKE-MISSING' }), 404, 'TEST_NOT_FOUND');
  expectApiError(() => validateRunRequest({ ...validWarehouse, environment: 'LOCAL' }), 400, 'INVALID_ENVIRONMENT');
});

test('rejects invalid workers, retries and headed values', () => {
  expectApiError(() => validateRunRequest({ ...validWarehouse, parameters: { workers: 0 } }), 400, 'INVALID_PARAMETER');
  expectApiError(() => validateRunRequest({ ...validWarehouse, parameters: { retries: -1 } }), 400, 'INVALID_PARAMETER');
  expectApiError(() => validateRunRequest({ ...validWarehouse, parameters: { headed: 'yes' } }), 400, 'INVALID_PARAMETER');
});

test('rejects unknown parameters', () => {
  expectApiError(
    () => validateRunRequest({ ...validWarehouse, parameters: { workers: 1, timeout: 1 } }),
    400,
    'UNKNOWN_PARAMETER'
  );
});

test('rejects QUARANTINED and DISABLED definitions', () => {
  for (const status of ['QUARANTINED', 'DISABLED']) {
    const definition = structuredClone(getTestById('SMOKE-WAREHOUSE'));
    definition.status = status;
    expectApiError(() => validateRunRequest(validWarehouse, () => definition), 403, 'TEST_NOT_ACTIVE');
  }
});

test('rejects non-read-only Production definitions', () => {
  const definition = structuredClone(getTestById('SMOKE-WAREHOUSE'));
  definition.execution.readOnly = false;
  expectApiError(
    () => validateRunRequest({ ...validWarehouse, environment: 'PRODUCTION' }, () => definition),
    403,
    'UNSAFE_PRODUCTION_RUN'
  );
});

test('rejects arbitrary shell, path, argument and environment fields', () => {
  for (const field of ['command', 'shellCommand', 'script', 'scriptPath', 'specPath', 'workingDirectory',
    'executable', 'powershell', 'bash', 'cmd', 'arguments', 'environmentVariables']) {
    expectApiError(() => validateRunRequest({ ...validWarehouse, [field]: 'untrusted' }), 400, 'UNKNOWN_FIELD');
  }
});

test('uses the registry module and a fixed argument-array invocation', () => {
  const validated = validateRunRequest(validWarehouse);
  const invocation = buildSmartSmokeInvocation(validated);
  assert.equal(validated.module, getTestById('SMOKE-WAREHOUSE').execution.runner.module);
  assert.equal(invocation.executable, 'powershell.exe');
  assert.equal(invocation.shell, false);
  assert.equal(Array.isArray(invocation.args), true);
  assert.deepEqual(invocation.args.slice(invocation.args.indexOf('-Module'), invocation.args.indexOf('-Module') + 2), [
    '-Module', 'Warehouse'
  ]);
  assert.equal(invocation.args.some(argument => argument.includes('untrusted')), false);
});

test('adds AllowProduction only for an approved read-only Production request', () => {
  const production = validateRunRequest({ ...validWarehouse, environment: 'PRODUCTION' });
  assert.equal(buildSmartSmokeInvocation(production).args.includes('-AllowProduction'), true);
  assert.equal(buildSmartSmokeInvocation(validateRunRequest(validWarehouse)).args.includes('-AllowProduction'), false);
});

test('enforces a single active run', async () => {
  let complete;
  const launcher = {
    launch(_request, callbacks) {
      callbacks.onStarted();
      return new Promise(resolve => { complete = resolve; });
    }
  };
  const controller = new RunnerController(new InMemoryRunStore(), launcher);
  const first = controller.create(validWarehouse);
  await new Promise(resolve => setTimeout(resolve, 0));
  expectApiError(() => controller.create(validWarehouse), 409, 'RUNNER_BUSY');
  complete(0);
  assert.equal((await waitForFinal(controller, first.runId)).status, 'PASSED');
});

test('maps process exit zero to PASSED and nonzero to FAILED', async () => {
  for (const [exitCode, status] of [[0, 'PASSED'], [1, 'FAILED']]) {
    const controller = new RunnerController(new InMemoryRunStore(), immediateLauncher(exitCode));
    const run = controller.create(validWarehouse);
    const final = await waitForFinal(controller, run.runId);
    assert.equal(final.status, status);
    assert.equal(final.exitCode, exitCode);
  }
});

test('maps launcher exceptions to ERROR and sanitizes sensitive text', async () => {
  const launcher = {
    async launch() {
      throw new Error('password=secret Bearer abc token=xyz cookie=session');
    }
  };
  const controller = new RunnerController(new InMemoryRunStore(), launcher);
  const run = controller.create(validWarehouse);
  const final = await waitForFinal(controller, run.runId);
  assert.equal(final.status, 'ERROR');
  const serialized = JSON.stringify(final);
  for (const secret of ['secret', 'abc', 'xyz', 'session']) assert.equal(serialized.includes(secret), false);
});

test('run records expose only approved metadata', async () => {
  const controller = new RunnerController(new InMemoryRunStore(), immediateLauncher(0));
  const final = await waitForFinal(controller, controller.create(validWarehouse).runId);
  assert.deepEqual(Object.keys(final).sort(), [
    'branchId', 'branchName', 'completedAt', 'createdAt', 'elapsedMs', 'environment', 'evidence', 'exitCode',
    'module', 'parameters', 'profileId', 'profileName', 'progress', 'roleAliases', 'runId', 'startedAt', 'status', 'suite', 'testId'
  ]);
  for (const forbidden of ['username', 'password', 'token', 'cookie', 'storageState', 'environmentVariables']) {
    assert.equal(forbidden in final, false);
  }
});

test('returns 404 for an unknown runId', () => {
  const controller = new RunnerController(new InMemoryRunStore(), immediateLauncher(0));
  expectApiError(() => controller.get('missing'), 404, 'RUN_NOT_FOUND');
});

test('allows same-origin execution and rejects cross-origin execution', () => {
  const sameOrigin = {
    headers: new Headers({ origin: 'http://localhost:3000', 'sec-fetch-site': 'same-origin' }),
    nextUrl: new URL('http://localhost:3000/api/runs')
  };
  assert.doesNotThrow(() => assertLocalSameOrigin(sameOrigin));
  const crossOrigin = {
    headers: new Headers({ origin: 'https://external.example', 'sec-fetch-site': 'cross-site' }),
    nextUrl: new URL('http://localhost:3000/api/runs')
  };
  expectApiError(() => assertLocalSameOrigin(crossOrigin), 403, 'CROSS_ORIGIN_REJECTED');
  const remoteSameOrigin = {
    headers: new Headers({ origin: 'http://192.168.1.44:3000', 'sec-fetch-site': 'same-origin' }),
    nextUrl: new URL('http://192.168.1.44:3000/api/runs')
  };
  expectApiError(() => assertLocalSameOrigin(remoteSameOrigin), 403, 'LOCAL_ONLY');
});
