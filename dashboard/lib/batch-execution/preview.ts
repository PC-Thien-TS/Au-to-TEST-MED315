import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import type { BatchPreviewRequest } from './contract.ts';
import { batchExecutionGate, validateBatchPreviewRequest } from './contract.ts';
import { runStore } from '../runner-api/store.ts';
import { RunnerApiError } from '../runner-api/validation.ts';

const execFileAsync = promisify(execFile);
const repositoryRoot = path.basename(process.cwd()).toLowerCase() === 'dashboard'
  ? path.resolve(/* turbopackIgnore: true */ process.cwd(), '..')
  : path.resolve(/* turbopackIgnore: true */ process.cwd());
const script = path.join(repositoryRoot, 'scripts', 'run_med315_batch.ps1');
const allowedIssuePattern = /(?:^|\r?\n)ENV_ERROR\s+((?:MED315_[A-Z0-9_]+)|DUPLICATE_KEY|CONFLICT_ROOT_ENV|PLACEHOLDER|BLOCKED_CREDENTIALS)/g;

export interface PreflightResult {
  status: 'PASS' | 'BLOCKED';
  issueCodes: string[];
  nextSlots?: { SAN: string | null; NHI: string | null };
}
export type PreflightRunner = (request: BatchPreviewRequest, kind: 'ENV' | 'RESUME') => Promise<PreflightResult>;

export function buildPreflightInvocation(request: BatchPreviewRequest, kind: 'ENV' | 'RESUME') {
  const safe = validateBatchPreviewRequest(request);
  if (kind === 'RESUME' && !safe.resumeBatchId) {
    throw new RunnerApiError(400, 'MISSING_BATCH_ID', 'Resume batch ID is required.');
  }
  return {
    executable: 'powershell.exe', cwd: repositoryRoot, shell: false as const,
    args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script,
      '-CountPerBranch', String(safe.countPerBranch),
      ...(kind === 'ENV' ? ['-ValidateEnvOnly'] : ['-ValidateResumeOnly', '-ResumeBatchId', safe.resumeBatchId as string])]
  };
}

export const runReadOnlyPreflight: PreflightRunner = async (request, kind) => {
  const invocation = buildPreflightInvocation(request, kind);
  let output = '';
  let status: 'PASS' | 'BLOCKED' = 'PASS';
  try {
    const result = await execFileAsync(invocation.executable, invocation.args, {
      cwd: invocation.cwd, shell: false, windowsHide: true, timeout: 30_000, maxBuffer: 64 * 1024
    });
    output = result.stdout;
  } catch (error) {
    status = 'BLOCKED';
    output = String((error as { stdout?: string }).stdout || '');
  }
  const issueCodes = [...new Set([...output.matchAll(allowedIssuePattern)].map(match => match[1]))];
  if (status === 'BLOCKED' && issueCodes.length === 0) issueCodes.push(kind === 'ENV' ? 'ENV_PREFLIGHT_BLOCKED' : 'RESUME_BLOCKED');
  if (kind === 'ENV') return { status, issueCodes };
  const nextSlots: { SAN: string | null; NHI: string | null } = { SAN: null, NHI: null };
  for (const branch of ['SAN', 'NHI'] as const) {
    const match = new RegExp(`(?:^|\\r?\\n)RESUME ${branch}: (${branch}-\\d{3}|COMPLETE)(?:\\r?\\n|$)`).exec(output);
    if (match) nextSlots[branch] = match[1] === 'COMPLETE' ? null : match[1];
    else if (status === 'PASS') { status = 'BLOCKED'; issueCodes.push('RESUME_RESULT_MISSING'); }
  }
  return { status, issueCodes, nextSlots };
};

export async function createBatchPreview(request: BatchPreviewRequest, preflight: PreflightRunner = runReadOnlyPreflight) {
  const safe = validateBatchPreviewRequest(request);
  const env = await preflight(safe, 'ENV');
  const resume = safe.resumeBatchId && env.status === 'PASS'
    ? await preflight(safe, 'RESUME') : null;
  const branches = [
    { key: 'SAN' as const, name: 'Phan Đăng Lưu - Sản Full', room: 'Phòng khám sản 1', profile: 'MATERNITY', service: 'Khám sản khoa' },
    { key: 'NHI' as const, name: 'Hiệp Bình - Nhi Full', room: 'Phòng khám nhi 1', profile: 'PEDIATRIC', service: 'Phí khám bệnh' }
  ].map(branch => {
    const next = resume?.nextSlots?.[branch.key];
    const remaining = !safe.resumeBatchId ? safe.countPerBranch :
      resume?.status === 'PASS' ? next ? Math.max(0, safe.countPerBranch - Number(next.slice(4)) + 1) : 0 : null;
    return { ...branch, plannedPatients: remaining };
  });
  return {
    environment: 'QA' as const, operation: safe.operation, branchMode: safe.branchMode,
    countPerBranch: safe.countPerBranch, resumeBatchId: safe.resumeBatchId || null,
    branches, plannedPatients: branches.every(branch => branch.plannedPatients !== null)
      ? branches.reduce((total, branch) => total + (branch.plannedPatients || 0), 0) : null,
    envValidation: env, resumeValidation: resume || { status: safe.resumeBatchId ? 'NOT_RUN' : 'NOT_REQUESTED', issueCodes: [] },
    runnerBusy: batchExecutionGate.isBusy() || runStore.getActiveRunId() !== null,
    requiresConfirmation: safe.operation === 'RUN', executionEnabled: false,
    safetyWarnings: [
      'Only mock RUN is available; preview never starts Playwright or payments.',
      'Any future RUN must be explicitly confirmed and must preserve one-submit/no-payment-retry guards.',
      ...(resume?.status === 'BLOCKED' ? ['Resume evidence is unsafe or incomplete; reconcile before execution.'] : []),
      ...(env.status === 'BLOCKED' ? ['QA ENV preflight did not pass.'] : [])
    ]
  };
}
