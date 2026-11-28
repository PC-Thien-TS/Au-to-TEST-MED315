import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { BatchLifecycleStore } from '../../dashboard/lib/batch-execution/lifecycle.ts';
import { BatchExecutionController } from '../../dashboard/lib/batch-execution/controller.ts';
import { validateBatchPreviewRequest } from '../../dashboard/lib/batch-execution/contract.ts';
import { assertLocalMutationRequest } from '../../dashboard/lib/runner-api/security.ts';

const plan = { environment: 'QA', countPerBranch: 1, branchMode: 'SAN_AND_NHI', operation: 'RUN' };
const pass = async () => ({ status: 'PASS', issueCodes: [] });
async function fixture(adapter = { runSlot: async () => 'VERIFIED' }) {
  const root = await mkdtemp(path.join(tmpdir(), 'med315-batch-mock-'));
  const store = new BatchLifecycleStore(root);
  return { root, store, controller: new BatchExecutionController(store, pass, adapter), cleanup: () => rm(root, { recursive: true, force: true }) };
}
async function waitFor(store, id, wanted) {
  for (let i = 0; i < 60; i++) { const record = await store.get(id); if (record.status === wanted) return record; await new Promise(resolve => setTimeout(resolve, 20)); }
  throw new Error(`Timeout waiting for ${wanted}; final status ${(await store.get(id)).status}`);
}
async function waitForUnlock(store) {
  for (let i = 0; i < 60; i++) { if (!(await store.lockOwner())) return; await new Promise(resolve => setTimeout(resolve, 20)); }
  throw new Error('Timeout waiting for mock lock release');
}
test('preview and explicit confirmation are bound to QA plan and single use', async () => {
  const f = await fixture(); try {
    const { execution, confirmation, plan: preview } = await f.controller.prepare(plan);
    assert.equal(preview.envValidation.status, 'PASS'); assert.equal(preview.executionEnabled, false);
    await assert.rejects(f.controller.confirm(execution.executionId, '', plan), { code: 'CONFIRMATION_INVALID' });
    await assert.rejects(f.controller.confirm(execution.executionId, confirmation.token, plan), { code: 'CONFIRMATION_USED' });
  } finally { await f.cleanup(); }
});
test('expired confirmation and plan mismatch reject without starting mock', async () => {
  const f = await fixture(); try {
    let { execution, confirmation } = await f.controller.prepare(plan);
    await assert.rejects(f.controller.confirm(execution.executionId, confirmation.token, { ...plan, countPerBranch: 2 }), { code: 'PLAN_MISMATCH' });
    ({ execution, confirmation } = await f.controller.prepare(plan));
    const file = path.join(f.root, 'confirmations', `${execution.executionId}.json`);
    const saved = JSON.parse(await readFile(file, 'utf8'));
    const fs = await import('node:fs/promises'); await fs.writeFile(file, JSON.stringify({ ...saved, expiresAt: '2000-01-01T00:00:00.000Z' }));
    await assert.rejects(f.controller.confirm(execution.executionId, confirmation.token, plan), { code: 'CONFIRMATION_EXPIRED' });
  } finally { await f.cleanup(); }
});
test('double-click RUN starts only one mock execution', async () => {
  let releases; const gate = new Promise(resolve => { releases = resolve; });
  const f = await fixture({ runSlot: async () => { await gate; return 'VERIFIED'; } });
  try { const { execution, confirmation } = await f.controller.prepare(plan);
    const outcomes = await Promise.allSettled([f.controller.confirm(execution.executionId, confirmation.token, plan), f.controller.confirm(execution.executionId, confirmation.token, plan)]);
    assert.equal(outcomes.filter(item => item.status === 'fulfilled').length, 1);
    assert.equal((await f.store.lockOwner()).executionId, execution.executionId);
    releases(); await waitFor(f.store, execution.executionId, 'COMPLETED'); await waitForUnlock(f.store);
  } finally { releases(); await f.cleanup(); }
});
test('STOP before slot and during slot never starts a new slot', async () => {
  const f = await fixture(); try {
    const { execution } = await f.controller.prepare(plan);
    const stopped = await f.controller.stop(execution.executionId);
    assert.equal(stopped.status, 'BLOCKED'); assert.equal(stopped.slots.every(slot => slot.attempts === 0), true);
  } finally { await f.cleanup(); }
  let release; const gate = new Promise(resolve => { release = resolve; }); let calls = 0;
  const g = await fixture({ runSlot: async () => { calls++; await gate; return 'VERIFIED'; } });
  try { const { execution, confirmation } = await g.controller.prepare(plan);
    await g.controller.confirm(execution.executionId, confirmation.token, plan);
    await waitFor(g.store, execution.executionId, 'RUNNING');
    await g.controller.stop(execution.executionId); release();
    const ended = await waitFor(g.store, execution.executionId, 'BLOCKED');
    assert.equal(calls, 1); assert.equal(ended.slots[1].status, 'PENDING'); assert.equal(ended.safeToResume, true);
    await waitForUnlock(g.store);
  } finally { release(); await g.cleanup(); }
});
test('UNKNOWN retains lock and requires reconciliation; restart preserves lock', async () => {
  const f = await fixture({ runSlot: async () => 'UNKNOWN' });
  try { const { execution, confirmation } = await f.controller.prepare(plan);
    await f.controller.confirm(execution.executionId, confirmation.token, plan);
    const result = await waitFor(f.store, execution.executionId, 'RECONCILIATION_REQUIRED');
    assert.equal(result.safeToResume, false); assert.ok(await f.store.lockOwner());
    await assert.rejects(f.controller.prepare(plan), { code: 'BATCH_BUSY' });
    const restartedStore = new BatchLifecycleStore(f.root); const recovered = await restartedStore.markInterrupted();
    assert.equal(recovered.status, 'RECONCILIATION_REQUIRED');
  } finally { await f.cleanup(); }
});
test('dashboard restart during RUNNING preserves lock and marks reconciliation', async () => {
  const f = await fixture(); try {
    const record = await f.store.create(plan); await f.store.acquire(record.executionId);
    await f.store.transition(record, 'RUNNING');
    const restartedStore = new BatchLifecycleStore(f.root);
    const recovered = await restartedStore.markInterrupted();
    assert.equal(recovered.status, 'RECONCILIATION_REQUIRED');
    assert.equal(recovered.safeToResume, false);
    assert.equal((await restartedStore.lockOwner()).executionId, record.executionId);
  } finally { await f.cleanup(); }
});
test('mock BLOCKED and FAILED classify without patient identifiers', async () => {
  for (const result of ['BLOCKED', 'FAILED']) { const f = await fixture({ runSlot: async () => result });
    try { const { execution, confirmation } = await f.controller.prepare(plan); await f.controller.confirm(execution.executionId, confirmation.token, plan);
      const ended = await waitFor(f.store, execution.executionId, result); assert.equal(ended.errorClassification, `MOCK_${result}`);
      assert.equal(JSON.stringify(ended).includes('password'), false);
      await waitForUnlock(f.store);
    } finally { await f.cleanup(); }
  }
});
test('persistent lock competes across separate Node processes', async () => {
  const f = await fixture(); const moduleUrl = new URL('../../dashboard/lib/batch-execution/lifecycle.ts', import.meta.url).href;
  const worker = id => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', `import { BatchLifecycleStore } from '${moduleUrl}'; const s = new BatchLifecycleStore(process.argv[1]); try { await s.acquire(process.argv[2]); process.stdout.write('ACQUIRED'); } catch(e) { process.stdout.write(e.code || 'ERROR'); }`, f.root, id], { stdio: ['ignore', 'pipe', 'pipe'] });
    let output = ''; child.stdout.on('data', chunk => output += chunk); child.on('error', reject); child.on('close', () => resolve(output));
  });
  try { const outcomes = await Promise.all([worker('11111111-1111-4111-8111-111111111111'), worker('22222222-2222-4222-8222-222222222222')]);
    assert.deepEqual(outcomes.sort(), ['ACQUIRED', 'BATCH_BUSY']);
  } finally { await f.cleanup(); }
});
test('cross-origin and Production are rejected, no script execution capability', () => {
  assert.throws(() => validateBatchPreviewRequest({ ...plan, environment: 'PRODUCTION' }), { code: 'QA_ONLY' });
  assert.throws(() => validateBatchPreviewRequest({ ...plan, executable: 'powershell' }), { code: 'UNKNOWN_FIELD' });
  const request = { nextUrl: { origin: 'http://localhost:3000', host: 'localhost:3000', hostname: 'localhost' }, headers: { get: name => ({ origin: 'http://evil.example', host: 'localhost:3000', 'content-type': 'application/json', 'x-med315-control-intent': 'batch-confirm-v1' })[name] ?? null } };
  assert.throws(() => assertLocalMutationRequest(request, 'batch-confirm-v1'));
});
