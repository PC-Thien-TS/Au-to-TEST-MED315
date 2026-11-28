import { lstat, readFile, readdir, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { RunnerApiError } from '../runner-api/validation.ts';

const batchPattern = /^\d{8}-\d{6}-[0-9a-f]{8}$/;
const slotPattern = /^(SAN|NHI)-\d{3}$/;
const statusSet = new Set(['PASS', 'PREPARED', 'UNKNOWN', 'SUBMITTED', 'VERIFIED', 'BLOCKED', 'FAIL', 'NOT_VERIFIED', 'AMBIGUOUS']);
const evidenceSet = new Set(['PREPARED', 'UNKNOWN', 'SUBMITTED', 'VERIFIED', 'AMBIGUOUS', 'NOT_VERIFIED']);
const classes = new Set(['NONE', 'NETWORK_TIMEOUT', 'AUTHENTICATION', 'BRANCH_MISMATCH', 'NAVIGATION',
  'FRONTEND_OR_NETWORK', 'RECEIPT_NOT_VERIFIED', 'RECEIPT_AMBIGUOUS', 'PRECONDITION', 'UI_TIMEOUT', 'UNCLASSIFIED']);
const sourcePattern = /^(?:auth|global-setup|reception-create-patient-success\.spec|reception-receipt-ui)\.ts:\d{1,6}$/;

export interface SafeBatchAttempt {
  attempt: number;
  evidenceStatus: string;
  playwrightStatus: string;
  errorClassification: string;
  startedAt: string | null;
  durationMs: number | null;
  playwrightRetryIndex: number | null;
  rootCauseEvidence: { source: string | null; errorPattern: string; receiptMatchCount: number | null; minimalEvidencePresent: boolean };
}
export interface SafeBatchSlot {
  slot: string;
  branch: 'SAN' | 'NHI';
  csvStatus: string;
  finalEvidenceStatus: string;
  verified: boolean;
  firstAttemptPass: boolean;
  passAfterResume: boolean;
  attemptCount: number;
  resumeAttempts: number;
  attempts: SafeBatchAttempt[];
}
export interface SafeBatchSummary {
  expectedSlots: number;
  verifiedSlots: number;
  firstAttemptPassSlots: number;
  passAfterResumeSlots: number;
  attemptCount: number;
  resumeAttempts: number;
  playwrightRetries: number;
  preSubmitAttempts: number;
  submittedAttempts: number;
  verifiedAttempts: number;
  unknownOrMissingEvidenceAttempts: number;
  knownDurationAttempts: number;
  sumPlaywrightDurationMs: number;
  errorClassifications: Record<string, number>;
}
export interface SafeBatchReport {
  batchId: string;
  generatedAt: string | null;
  totals: SafeBatchSummary;
  branches: { SAN: SafeBatchSummary; NHI: SafeBatchSummary };
  slots: SafeBatchSlot[];
}

export const defaultRepositoryRoot = path.basename(process.cwd()).toLowerCase() === 'dashboard'
  ? path.resolve(/* turbopackIgnore: true */ process.cwd(), '..')
  : path.resolve(/* turbopackIgnore: true */ process.cwd());

export function validateBatchId(batchId: string): void {
  if (!batchPattern.test(batchId)) throw new RunnerApiError(404, 'BATCH_NOT_FOUND', 'Unknown batch.');
}
function inside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}
function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function number(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1e12 ? value : 0;
}
function optionalNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1e12 ? value : null;
}
function known(value: unknown, allowed: Set<string>): string {
  return typeof value === 'string' && allowed.has(value) ? value : 'UNKNOWN';
}
function classification(value: unknown): string {
  return typeof value === 'string' && classes.has(value) ? value : 'UNCLASSIFIED';
}
function timestamp(value: unknown): string | null {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value) && Number.isFinite(Date.parse(value)) ? value : null;
}
function summary(value: unknown): SafeBatchSummary {
  const input = object(value);
  const classifications = object(input.errorClassifications);
  return {
    expectedSlots: number(input.expectedSlots), verifiedSlots: number(input.verifiedSlots),
    firstAttemptPassSlots: number(input.firstAttemptPassSlots), passAfterResumeSlots: number(input.passAfterResumeSlots),
    attemptCount: number(input.attemptCount), resumeAttempts: number(input.resumeAttempts),
    playwrightRetries: number(input.playwrightRetries), preSubmitAttempts: number(input.preSubmitAttempts),
    submittedAttempts: number(input.submittedAttempts), verifiedAttempts: number(input.verifiedAttempts),
    unknownOrMissingEvidenceAttempts: number(input.unknownOrMissingEvidenceAttempts),
    knownDurationAttempts: number(input.knownDurationAttempts), sumPlaywrightDurationMs: number(input.sumPlaywrightDurationMs),
    errorClassifications: Object.fromEntries(Object.entries(classifications)
      .filter(([key]) => classes.has(key)).map(([key, count]) => [key, number(count)]))
  };
}
export function sanitizeBatchReport(value: unknown, batchId: string): SafeBatchReport {
  validateBatchId(batchId);
  const raw = object(value);
  if (raw.batchId !== batchId || !Array.isArray(raw.slots) || raw.slots.length > 100) {
    throw new RunnerApiError(422, 'INVALID_BATCH_REPORT', 'Batch report is invalid.');
  }
  const slots: SafeBatchSlot[] = raw.slots.flatMap(value => {
    const item = object(value);
    if (typeof item.slot !== 'string' || !slotPattern.test(item.slot)) return [];
    const attempts = Array.isArray(item.attempts) ? item.attempts.slice(0, 100) : [];
    return [{
      slot: item.slot, branch: item.slot.slice(0, 3) as 'SAN' | 'NHI',
      csvStatus: known(item.csvStatus, statusSet), finalEvidenceStatus: known(item.finalEvidenceStatus, evidenceSet),
      verified: item.verified === true, firstAttemptPass: item.firstAttemptPass === true,
      passAfterResume: item.passAfterResume === true, attemptCount: number(item.attemptCount),
      resumeAttempts: number(item.resumeAttempts),
      attempts: attempts.map(value => {
        const attempt = object(value);
        const evidence = object(attempt.rootCauseEvidence);
        return {
          attempt: number(attempt.attempt), evidenceStatus: known(attempt.evidenceStatus, evidenceSet),
          playwrightStatus: known(attempt.playwrightStatus, new Set(['passed', 'failed', 'timedOut', 'interrupted', 'skipped'])),
          errorClassification: classification(attempt.errorClassification), startedAt: timestamp(attempt.startedAt),
          durationMs: optionalNumber(attempt.durationMs), playwrightRetryIndex: optionalNumber(attempt.playwrightRetryIndex),
          rootCauseEvidence: {
            source: typeof evidence.source === 'string' && sourcePattern.test(evidence.source) ? evidence.source : null,
            errorPattern: classification(evidence.errorPattern),
            receiptMatchCount: optionalNumber(evidence.receiptMatchCount),
            minimalEvidencePresent: evidence.minimalEvidencePresent === true
          }
        };
      })
    }];
  });
  return {
    batchId, generatedAt: timestamp(raw.generatedAt), totals: summary(raw.totals),
    branches: { SAN: summary(object(raw.branches).SAN), NHI: summary(object(raw.branches).NHI) }, slots
  };
}

export async function listBatchReports(repositoryRoot = defaultRepositoryRoot): Promise<string[]> {
  const artifactRoot = path.resolve(repositoryRoot, 'artifacts', 'med315-batch');
  let entries;
  try { entries = await readdir(artifactRoot, { withFileTypes: true }); } catch { return []; }
  const ids = await Promise.all(entries.filter(entry => entry.isDirectory() && batchPattern.test(entry.name)).map(async entry => {
    try {
      const file = path.join(artifactRoot, entry.name, 'stability-report.json');
      return (await lstat(file)).isFile() ? entry.name : null;
    } catch { return null; }
  }));
  return ids.filter((id): id is string => Boolean(id)).sort().reverse();
}

export async function readSafeBatchReport(batchId: string, repositoryRoot = defaultRepositoryRoot): Promise<SafeBatchReport> {
  validateBatchId(batchId);
  const root = path.resolve(repositoryRoot, 'artifacts', 'med315-batch');
  const candidate = path.join(root, batchId, 'stability-report.json');
  try {
    const [realRoot, realFile] = await Promise.all([realpath(root), realpath(candidate)]);
    if (!inside(realRoot, realFile) || !(await stat(realFile)).isFile()) throw new Error('unsafe path');
    const size = (await stat(realFile)).size;
    if (size > 2_000_000) throw new Error('oversized report');
    return sanitizeBatchReport(JSON.parse(await readFile(realFile, 'utf8')), batchId);
  } catch (error) {
    if (error instanceof RunnerApiError) throw error;
    throw new RunnerApiError(404, 'BATCH_NOT_FOUND', 'Batch report is unavailable.');
  }
}
