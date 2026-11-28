import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./triage.mjs', import.meta.url));
const batch = '20261120-142936-aad88756';
function triage(slot, attempt) {
  return JSON.parse(execFileSync(process.execPath, [script, '--batch-id', batch, '--slot', slot, '--attempt', attempt], { encoding: 'utf8' }));
}

test('SAN-003 preserves pre-submit timeout and later verification as separate attempts', () => {
  const result = triage('SAN-003', 'all');
  assert.equal(result.attemptsFound, 2);
  assert.equal(result.currentCsvStatus, 'PASS');
  assert.deepEqual(result.attempts.map(item => [item.evidenceStatus, item.errorClassification]), [
    ['PREPARED', 'NETWORK_TIMEOUT'], ['VERIFIED', 'NONE']
  ]);
  assert.equal(result.attempts[0].rootCauseEvidence.minimalEvidencePresent, true);
});

test('NHI-001 distinguishes UI readiness and navigation failures', () => {
  const result = triage('NHI-001', 'all');
  assert.deepEqual(result.attempts.map(item => item.errorClassification), ['UI_TIMEOUT', 'NAVIGATION', 'NONE']);
  assert.deepEqual(result.attempts.map(item => item.attempt), [1, 2, 3]);
});

test('compact JSON excludes patient identifiers and raw errors', () => {
  const output = JSON.stringify(triage('SAN-003', '1'));
  for (const forbidden of ['patientCode', 'receiptCode', 'phone', 'password', 'token', 'stack', 'message', 'error-context']) {
    assert.equal(output.includes(forbidden), false, `found forbidden field ${forbidden}`);
  }
});
