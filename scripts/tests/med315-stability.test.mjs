import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStabilityReport, renderStabilityMarkdown } from '../lib/med315-stability.mjs';

const attempt = (status, report, overrides = {}) => ({
  runId: report, evidenceStatus: status,
  playwrightStatus: status === 'VERIFIED' ? 'passed' : 'failed',
  errorClassification: status === 'VERIFIED' ? 'NONE' : 'NETWORK_TIMEOUT',
  startedAt: '2026-11-20T00:00:00.000Z', durationMs: 1000,
  playwrightRetryIndex: 0,
  rootCauseEvidence: { report, receiptMatchCount: status === 'VERIFIED' ? 1 : 0,
    minimalEvidencePresent: true, source: null },
  ...overrides
});
const row = (slot, attempts, currentCsvStatus = 'PASS') => ({
  slot, attempts, currentCsvStatus, currentCsvRunId: attempts.at(-1)?.runId || null
});
const build = rows => buildStabilityReport('20261120-142936-aad88756', rows, '2026-11-27T00:00:00.000Z');

test('first attempt VERIFIED counts one patient and one attempt', () => {
  const report = build([row('SAN-001', [attempt('VERIFIED', 'a')])]);
  assert.equal(report.totals.verifiedSlots, 1);
  assert.equal(report.totals.firstAttemptPassSlots, 1);
  assert.equal(report.totals.passAfterResumeSlots, 0);
  assert.equal(report.totals.attemptCount, 1);
});

test('PREPARED failure followed by VERIFIED is one slot, two attempts, one Resume', () => {
  const report = build([row('NHI-001', [attempt('PREPARED', 'a'), attempt('VERIFIED', 'b')])]);
  assert.equal(report.totals.verifiedSlots, 1);
  assert.equal(report.totals.firstAttemptPassSlots, 0);
  assert.equal(report.totals.passAfterResumeSlots, 1);
  assert.equal(report.totals.attemptCount, 2);
  assert.equal(report.totals.resumeAttempts, 1);
  assert.equal(report.totals.preSubmitAttempts, 1);
});

test('UNKNOWN after submit is not verified or safe to count as pre-submit', () => {
  const report = build([row('SAN-002', [attempt('UNKNOWN', 'a')], 'UNKNOWN')]);
  assert.equal(report.totals.verifiedSlots, 0);
  assert.equal(report.totals.preSubmitAttempts, 0);
  assert.equal(report.totals.unknownOrMissingEvidenceAttempts, 1);
});

test('missing minimal evidence does not produce VERIFIED from CSV PASS', () => {
  const report = build([row('NHI-002', [attempt('UNKNOWN', 'a', {
    rootCauseEvidence: { report: 'a', receiptMatchCount: null, minimalEvidencePresent: false }
  })])]);
  assert.equal(report.totals.verifiedSlots, 0);
  assert.equal(report.totals.unknownOrMissingEvidenceAttempts, 1);
});

test('duplicate report result is counted once', () => {
  const first = attempt('PREPARED', 'a');
  const last = attempt('VERIFIED', 'b');
  const report = build([row('SAN-003', [first, { ...first }, last])]);
  assert.equal(report.totals.attemptCount, 2);
  assert.equal(report.totals.resumeAttempts, 1);
  assert.equal(report.slots[0].attempts[1].attempt, 2);
  assert.equal(renderStabilityMarkdown(report).includes('Mã BN'), false);
});
