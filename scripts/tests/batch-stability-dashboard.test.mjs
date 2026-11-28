import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { readSafeBatchReport, sanitizeBatchReport, validateBatchId } from '../../dashboard/lib/batch-stability/report.ts';
import { filterBatchSlots, percent, formatDuration } from '../../dashboard/lib/batch-stability/view-model.ts';
import { assertLocalSameOrigin } from '../../dashboard/lib/runner-api/security.ts';

const batchId = '20261120-142936-aad88756';

test('API loader matches historical Stability Report while returning only safe fields', async () => {
  const report = await readSafeBatchReport(batchId);
  assert.equal(report.totals.expectedSlots, 10);
  assert.equal(report.totals.verifiedSlots, 10);
  assert.equal(report.totals.attemptCount, 15);
  assert.equal(report.totals.resumeAttempts, 5);
  assert.equal(report.branches.SAN.verifiedSlots, 5);
  assert.equal(report.branches.NHI.verifiedSlots, 5);
  const serialized = JSON.stringify(report);
  for (const secret of ['patientCode', 'receiptCode', 'password', 'token', 'phone', 'Mã BN', 'Mã PT']) {
    assert.equal(serialized.includes(secret), false);
  }
});

test('API rejects traversal and does not read outside the artifact root', async () => {
  for (const id of ['../.env.qa', '..%2F.env.qa', '20261120-142936-aad88756/../../x', 'C:\\secret']) {
    assert.throws(() => validateBatchId(id));
    await assert.rejects(readSafeBatchReport(id));
  }
});

test('API projection discards injected patient data and raw artifact links', () => {
  const raw = { batchId, generatedAt: '2026-11-20T00:00:00Z', totals: { expectedSlots: 1 },
    branches: { SAN: {}, NHI: {} }, password: 'SECRET_VALUE', slots: [{
      slot: 'SAN-001', branch: 'SAN', verified: false, attempts: [{ attempt: 1,
        evidenceStatus: 'UNKNOWN', errorClassification: 'BAD<script>',
        patientCode: 'PATIENT_SECRET', phone: 'PHONE_SECRET', trace: '/raw/trace.zip',
        rootCauseEvidence: { source: '../../private.env:1', errorPattern: 'BAD<script>', minimalEvidencePresent: false }
      }]
    }] };
  const result = JSON.stringify(sanitizeBatchReport(raw, batchId));
  for (const secret of ['SECRET_VALUE', 'PATIENT_SECRET', 'PHONE_SECRET', '/raw/trace.zip', 'private.env']) {
    assert.equal(result.includes(secret), false);
  }
  assert.equal(result.includes('UNCLASSIFIED'), true);
});

test('local-only dashboard guard rejects remote access', () => {
  const headers = { get: () => null };
  assert.doesNotThrow(() => assertLocalSameOrigin({ headers, nextUrl: { hostname: 'localhost', origin: 'http://localhost:3000' } }));
  assert.throws(() => assertLocalSameOrigin({ headers, nextUrl: { hostname: 'public.example', origin: 'https://public.example' } }));
});

test('UI filters branch, final status, and historical error classification', async () => {
  const slots = (await readSafeBatchReport(batchId)).slots;
  assert.equal(filterBatchSlots(slots, 'SAN', 'VERIFIED', 'ALL').length, 5);
  assert.deepEqual(filterBatchSlots(slots, 'NHI', 'VERIFIED', 'NAVIGATION').map(item => item.slot), ['NHI-001']);
  assert.equal(filterBatchSlots(slots, 'ALL', 'PREPARED', 'ALL').length, 4);
  assert.equal(filterBatchSlots(slots, 'ALL', 'UNKNOWN', 'ALL').length, 0);
  assert.equal(percent(6, 10), 60);
  assert.equal(formatDuration(972293), '16m 12s');
});

test('missing report is an empty API state rather than a source-file disclosure', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'med315-batch-test-'));
  try {
    await mkdir(path.join(root, 'artifacts', 'med315-batch', batchId), { recursive: true });
    await writeFile(path.join(root, 'artifacts', 'med315-batch', batchId, 'results.csv'), 'patient data');
    await assert.rejects(readSafeBatchReport(batchId, root), error => error.code === 'BATCH_NOT_FOUND');
  } finally { await rm(root, { recursive: true, force: true }); }
});
