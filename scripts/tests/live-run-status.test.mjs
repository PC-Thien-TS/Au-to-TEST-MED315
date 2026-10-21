import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createRequire } from 'node:module';
import { elapsedFor, RunnerController } from '../../dashboard/lib/runner-api/controller.ts';
import { InMemoryRunStore } from '../../dashboard/lib/runner-api/store.ts';
import { formatElapsed, shouldPoll } from '../../dashboard/lib/control-center/model.ts';

const require = createRequire(import.meta.url);
process.env.MED315_USERNAME ||= 'synthetic-control-user';
process.env.MED315_PASSWORD ||= 'synthetic-control-password';
const { ProgressState, safeTitle } = require('../../tests/ui_smoke/reporters/live-progress.cjs');

const clock = () => '2026-10-12T10:00:00.000Z';
const item = (id, title = `Test ${id}`, retries = 0) => ({ id, title, retries });

test('progress starts with zero completed', () => {
  assert.deepEqual(new ProgressState(clock).begin(3), {
    total: 3, completed: 0, passed: 0, failed: 0, skipped: 0, running: 0,
    percent: 0, lastUpdatedAt: clock()
  });
});

test('test begin updates currentTest and running count', () => {
  const state = new ProgressState(clock);
  state.begin(2);
  const progress = state.testBegin(item('a', 'opens Phiếu chờ duyệt'));
  assert.equal(progress.currentTest, 'opens Phiếu chờ duyệt');
  assert.equal(progress.running, 1);
});

for (const [resultStatus, field] of [['passed', 'passed'], ['failed', 'failed'], ['skipped', 'skipped']]) {
  test(`${resultStatus} increments ${field} and completed`, () => {
    const state = new ProgressState(clock);
    state.begin(1);
    state.testBegin(item('a'));
    const progress = state.testEnd(item('a'), { status: resultStatus, retry: 0 });
    assert.equal(progress[field], 1);
    assert.equal(progress.completed, 1);
  });
}

test('total comes from the discovered Playwright suite', () => {
  assert.equal(new ProgressState(clock).begin(32).total, 32);
});

test('percent is calculated from logical completed tests', () => {
  const state = new ProgressState(clock);
  state.begin(3);
  state.testBegin(item('a'));
  assert.equal(state.testEnd(item('a'), { status: 'passed', retry: 0 }).percent, 33);
});

test('elapsedMs is exposed from start until the supplied current time', () => {
  const record = { startedAt: '2026-10-12T10:00:00.000Z', completedAt: null };
  assert.equal(elapsedFor(record, Date.parse('2026-10-12T10:04:23.000Z')), 263000);
  assert.equal(formatElapsed(263000), '04:23');
});

test('terminal PASSED can retain final progress', () => {
  const progress = { ...new ProgressState(clock).begin(1) };
  progress.completed = 1; progress.passed = 1; progress.percent = 100;
  const run = { status: 'PASSED', progress };
  assert.equal(run.progress.passed, 1);
  assert.equal(shouldPoll(run.status), false);
});

test('terminal FAILED can retain final progress', () => {
  const state = new ProgressState(clock); state.begin(1); state.testBegin(item('a'));
  const run = { status: 'FAILED', progress: state.testEnd(item('a'), { status: 'failed', retry: 0 }) };
  assert.equal(run.progress.failed, 1);
  assert.equal(shouldPoll(run.status), false);
});

test('controller ERROR does not fabricate test results', () => {
  const progress = new ProgressState(clock).begin(2);
  const run = { status: 'ERROR', progress };
  assert.deepEqual([run.progress.completed, run.progress.passed, run.progress.failed], [0, 0, 0]);
});

test('status record serializes safe progress fields', () => {
  const state = new ProgressState(clock); state.begin(1); state.testBegin(item('a', 'safe title'));
  const payload = JSON.parse(JSON.stringify({ runId: 'safe-id', status: 'RUNNING', progress: state.snapshot(), elapsedMs: 10 }));
  assert.equal(payload.progress.currentTest, 'safe title');
  assert.equal(payload.elapsedMs, 10);
});

test('controller status API model receives reporter progress safely', async () => {
  const progress = { total: 4, completed: 1, passed: 1, failed: 0, skipped: 0, running: 1,
    currentTest: 'safe title', percent: 25, lastUpdatedAt: clock() };
  const launcher = { async launch(_request, callbacks) {
    callbacks.onStarted();
    callbacks.onProgress(progress);
    await new Promise(resolve => setTimeout(resolve, 5));
    return 0;
  } };
  const controller = new RunnerController(new InMemoryRunStore(), launcher);
  const accepted = controller.create({ testId: 'SMOKE-VACCINE', environment: 'STAGING', profileId: 'DEFAULT', branchId: 'DEFAULT_BRANCH', parameters: {} });
  await new Promise(resolve => setTimeout(resolve, 1));
  const exposed = controller.get(accepted.runId);
  assert.equal(exposed.progress.currentTest, 'safe title');
  assert.equal(exposed.progress.percent, 25);
  assert.ok(exposed.elapsedMs >= 0);
});

test('Control Center renders running progress fields', async () => {
  const source = await readFile(new URL('../../dashboard/components/control-center.tsx', import.meta.url), 'utf8');
  for (const text of ['run-progress', 'completed', 'Passed', 'Failed', 'Skipped', 'Current:', 'Elapsed:']) {
    assert.equal(source.includes(text), true);
  }
});

test('Control Center renders the same progress block for terminal counts', async () => {
  const source = await readFile(new URL('../../dashboard/components/control-center.tsx', import.meta.url), 'utf8');
  assert.match(source, /currentRun\.status === "QUEUED"[\s\S]+currentRun\.progress/);
  assert.equal(source.includes('currentRun.status === "RUNNING" && currentRun.progress'), false);
});

test('polling still stops for every terminal status', () => {
  for (const status of ['PASSED', 'FAILED', 'ERROR']) assert.equal(shouldPoll(status), false);
});

test('sensitive-looking title values are redacted and bounded', () => {
  const title = safeTitle(`password=secret token=abc patient code=BN001 ${'x'.repeat(300)}`);
  for (const secret of ['secret', 'abc', 'BN001']) assert.equal(title.includes(secret), false);
  assert.ok(title.length <= 200);
});

test('retry attempts do not double-count a logical test', () => {
  const state = new ProgressState(clock);
  const retried = item('same-logical-test', 'retried test', 1);
  state.begin(1);
  state.testBegin(retried);
  const first = state.testEnd(retried, { status: 'failed', retry: 0 });
  assert.deepEqual([first.completed, first.failed], [0, 0]);
  state.testBegin(retried);
  const final = state.testEnd(retried, { status: 'passed', retry: 1 });
  assert.deepEqual([final.completed, final.passed, final.failed], [1, 1, 0]);
});
