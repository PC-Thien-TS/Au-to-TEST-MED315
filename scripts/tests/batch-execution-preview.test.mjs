import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateBatchPreviewRequest, BatchExecutionGate } from '../../dashboard/lib/batch-execution/contract.ts';
import { buildPreflightInvocation, createBatchPreview } from '../../dashboard/lib/batch-execution/preview.ts';
import { assertLocalMutationRequest } from '../../dashboard/lib/runner-api/security.ts';

const valid = { environment: 'QA', countPerBranch: 5, branchMode: 'SAN_AND_NHI', operation: 'RUN' };
const request = (overrides = {}) => ({
  headers: { get: name => ({ origin: 'http://localhost:3000', host: 'localhost:3000',
    'sec-fetch-site': 'same-origin', 'x-med315-control-intent': 'batch-preview-v1',
    'content-type': 'application/json' })[name] ?? null },
  nextUrl: { origin: 'http://localhost:3000', host: 'localhost:3000', hostname: 'localhost' }, ...overrides
});

test('fixed QA contract rejects Production and invalid counts', () => {
  assert.deepEqual(validateBatchPreviewRequest(valid), valid);
  assert.throws(() => validateBatchPreviewRequest({ ...valid, environment: 'PRODUCTION' }), { code: 'QA_ONLY' });
  for (const countPerBranch of [0, 6, 1.5, '5']) {
    assert.throws(() => validateBatchPreviewRequest({ ...valid, countPerBranch }), { code: 'INVALID_COUNT' });
  }
});

test('rejects arbitrary command, path, URL and ENV; Resume ID is constrained', () => {
  for (const field of ['command', 'scriptPath', 'url', 'env', 'environmentVariables', 'shell']) {
    assert.throws(() => validateBatchPreviewRequest({ ...valid, [field]: 'anything' }), { code: 'UNKNOWN_FIELD' });
  }
  assert.throws(() => validateBatchPreviewRequest({ ...valid, resumeBatchId: '../.env.qa' }), { code: 'INVALID_BATCH_ID' });
  assert.throws(() => validateBatchPreviewRequest({ ...valid, countPerBranch: 3, resumeBatchId: '20261120-142936-aad88756' }), { code: 'UNSUPPORTED_RESUME_COUNT' });
  const invocation = buildPreflightInvocation(valid, 'ENV');
  assert.equal(invocation.shell, false);
  assert.equal(invocation.args.includes('-ValidateEnvOnly'), true);
  assert.equal(invocation.args.includes('-ResumeBatchId'), false);
  assert.equal(invocation.args.some(arg => /playwright|full_e2e/i.test(arg)), false);
});

test('mutation guard rejects cross-origin, missing Origin, wrong Host and absent CSRF intent', () => {
  assert.doesNotThrow(() => assertLocalMutationRequest(request(), 'batch-preview-v1'));
  const nextNormalizedToLocalhost = request({
    headers: { get: name => ({ origin: 'http://127.0.0.1:3000', host: '127.0.0.1:3000',
      'sec-fetch-site': 'same-origin', 'x-med315-control-intent': 'batch-preview-v1',
      'content-type': 'application/json' })[name] ?? null }
  });
  assert.doesNotThrow(() => assertLocalMutationRequest(nextNormalizedToLocalhost, 'batch-preview-v1'));
  for (const [name, value] of [['origin', 'https://evil.example'], ['origin', null],
    ['host', 'evil.example'], ['x-med315-control-intent', null], ['content-type', 'text/plain']]) {
    const bad = request();
    bad.headers.get = key => key === name ? value : request().headers.get(key);
    assert.throws(() => assertLocalMutationRequest(bad, 'batch-preview-v1'));
  }
});

test('batch execution gate rejects concurrent claims', () => {
  const gate = new BatchExecutionGate();
  gate.claim('first');
  assert.throws(() => gate.claim('second'), { code: 'BATCH_BUSY' });
  gate.release('wrong');
  assert.equal(gate.isBusy(), true);
  gate.release('first');
  gate.claim('second');
  assert.equal(gate.isBusy(), true);
});

test('RUN preview requires confirmation and never executes batch', async () => {
  const calls = [];
  const plan = await createBatchPreview(valid, async (_request, kind) => {
    calls.push(kind);
    return { status: 'PASS', issueCodes: [] };
  });
  assert.deepEqual(calls, ['ENV']);
  assert.equal(plan.environment, 'QA');
  assert.equal(plan.plannedPatients, 10);
  assert.equal(plan.requiresConfirmation, true);
  assert.equal(plan.executionEnabled, false);
  assert.equal(plan.branches[0].service, 'Khám sản khoa');
  assert.equal(plan.branches[1].service, 'Phí khám bệnh');
  assert.equal(JSON.stringify(plan).toLowerCase().includes('password'), false);
});

test('unsafe Resume is blocked in preview; no second preflight after failed ENV', async () => {
  const resumeRequest = validateBatchPreviewRequest({ ...valid, resumeBatchId: '20261120-142936-aad88756' });
  const plan = await createBatchPreview(resumeRequest, async (_request, kind) => kind === 'ENV'
    ? { status: 'PASS', issueCodes: [] }
    : { status: 'BLOCKED', issueCodes: ['RESUME_BLOCKED'] });
  assert.equal(plan.resumeValidation.status, 'BLOCKED');
  assert.equal(plan.plannedPatients, null);
  assert.equal(plan.executionEnabled, false);
  assert.equal(plan.safetyWarnings.some(item => item.includes('Resume evidence')), true);
  const calls = [];
  await createBatchPreview(resumeRequest, async (_request, kind) => {
    calls.push(kind);
    return { status: 'BLOCKED', issueCodes: ['MED315_BASE_URL'] };
  });
  assert.deepEqual(calls, ['ENV']);
});

test('Dashboard scripts bind to loopback', () => {
  const packageJson = JSON.parse(readFileSync(new URL('../../dashboard/package.json', import.meta.url)));
  assert.match(packageJson.scripts.dev, /-H 127\.0\.0\.1/);
  assert.match(packageJson.scripts.start, /-H 127\.0\.0\.1/);
});
