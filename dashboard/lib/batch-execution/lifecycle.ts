import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { BatchPreviewRequest } from './contract.ts';
import { RunnerApiError } from '../runner-api/validation.ts';

export type BatchStatus = 'CREATED' | 'VALIDATING' | 'READY' | 'RUNNING' | 'STOP_REQUESTED' | 'COMPLETED' | 'FAILED' | 'BLOCKED' | 'RECONCILIATION_REQUIRED';
export type SlotStatus = 'PENDING' | 'RUNNING' | 'VERIFIED' | 'BLOCKED' | 'FAILED' | 'UNKNOWN';
export interface BatchSlot { slotId: string; branch: 'SAN' | 'NHI'; status: SlotStatus; attempts: number; errorClassification: string | null;
  history: { attempt: number; status: SlotStatus; startedAt: string; completedAt: string | null; errorClassification: string | null }[] }
export interface BatchExecution {
  executionId: string; batchId: string | null; environment: 'QA'; branchMode: 'SAN_AND_NHI'; countPerBranch: number;
  status: BatchStatus; createdAt: string; updatedAt: string; startedAt: string | null; completedAt: string | null;
  completedSlots: number; remainingSlots: number; errorClassification: string | null; safeToResume: boolean; slots: BatchSlot[]; mockOnly: true;
}
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
export const planHash = (request: BatchPreviewRequest) => hash(JSON.stringify([request.environment, request.countPerBranch, request.branchMode, request.operation, request.resumeBatchId ?? null]));
const idPattern = /^[0-9a-f-]{36}$/i;
function checkId(id: string) { if (!idPattern.test(id)) throw new RunnerApiError(400, 'INVALID_EXECUTION_ID', 'Invalid execution ID.'); }
const now = () => new Date().toISOString();

export class BatchLifecycleStore {
  readonly root: string;
  constructor(root: string) { this.root = root; }
  private recordPath(id: string) { checkId(id); return path.join(this.root, 'executions', `${id}.json`); }
  private confirmationPath(id: string) { checkId(id); return path.join(this.root, 'confirmations', `${id}.json`); }
  private stopPath(id: string) { checkId(id); return path.join(this.root, 'executions', `${id}.stop`); }
  private lockPath() { return path.join(this.root, 'active.lock'); }
  async init() { await mkdir(path.join(this.root, 'executions'), { recursive: true }); await mkdir(path.join(this.root, 'confirmations'), { recursive: true }); }
  async save(record: BatchExecution) {
    await this.init(); const target = this.recordPath(record.executionId); const temp = `${target}.${randomUUID()}.tmp`;
    await writeFile(temp, JSON.stringify(record), { flag: 'wx', mode: 0o600 });
    try {
      for (let attempt = 0; ; attempt++) {
        try { await rename(temp, target); break; }
        catch (error) {
          if (!['EPERM', 'EACCES'].includes((error as NodeJS.ErrnoException).code ?? '') || attempt >= 5) throw error;
          await new Promise(resolve => setTimeout(resolve, 10 * (attempt + 1)));
        }
      }
    } finally { await rm(temp, { force: true }); }
  }
  async get(id: string): Promise<BatchExecution> {
    try { return JSON.parse(await readFile(this.recordPath(id), 'utf8')) as BatchExecution; }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new RunnerApiError(404, 'EXECUTION_NOT_FOUND', 'Execution not found.'); throw error; }
  }
  async create(request: BatchPreviewRequest): Promise<BatchExecution> {
    const executionId = randomUUID(); const timestamp = now();
    const slots: BatchSlot[] = (['SAN', 'NHI'] as const).flatMap(branch => Array.from({ length: request.countPerBranch }, (_, index) => ({
      slotId: `${branch}-${String(index + 1).padStart(3, '0')}`, branch, status: 'PENDING' as const, attempts: 0, errorClassification: null, history: []
    })));
    const record: BatchExecution = { executionId, batchId: request.resumeBatchId ?? null, environment: 'QA', branchMode: 'SAN_AND_NHI', countPerBranch: request.countPerBranch,
      status: 'CREATED', createdAt: timestamp, updatedAt: timestamp, startedAt: null, completedAt: null,
      completedSlots: 0, remainingSlots: slots.length, errorClassification: null, safeToResume: false, slots, mockOnly: true };
    await this.save(record); return record;
  }
  async transition(record: BatchExecution, status: BatchStatus, errorClassification: string | null = null) {
    record.status = status; record.updatedAt = now(); record.errorClassification = errorClassification;
    if (status === 'RUNNING' && !record.startedAt) record.startedAt = record.updatedAt;
    if (['COMPLETED', 'FAILED', 'BLOCKED', 'RECONCILIATION_REQUIRED'].includes(status)) record.completedAt = record.updatedAt;
    record.completedSlots = record.slots.filter(slot => !['PENDING', 'RUNNING'].includes(slot.status)).length;
    record.remainingSlots = record.slots.filter(slot => slot.status === 'PENDING').length;
    record.safeToResume = status === 'BLOCKED' && !record.slots.some(slot => slot.status === 'UNKNOWN' || slot.status === 'RUNNING');
    await this.save(record);
  }
  async issueConfirmation(record: BatchExecution, request: BatchPreviewRequest, ttlMs = 120_000) {
    const token = randomBytes(32).toString('hex'); const expiresAt = new Date(Date.now() + ttlMs).toISOString();
    await this.init(); await writeFile(this.confirmationPath(record.executionId), JSON.stringify({ tokenHash: hash(token), planHash: planHash(request), expiresAt }), { flag: 'wx', mode: 0o600 });
    return { executionId: record.executionId, token, expiresAt };
  }
  async consumeConfirmation(id: string, token: string, request: BatchPreviewRequest): Promise<void> {
    const file = this.confirmationPath(id); const claimed = `${file}.${randomUUID()}.claimed`;
    try { await rename(file, claimed); } catch { throw new RunnerApiError(409, 'CONFIRMATION_USED', 'Confirmation missing or already used.'); }
    try {
      const saved = JSON.parse(await readFile(claimed, 'utf8')) as { tokenHash: string; planHash: string; expiresAt: string };
      if (saved.tokenHash !== hash(token)) throw new RunnerApiError(403, 'CONFIRMATION_INVALID', 'Confirmation does not match.');
      if (saved.planHash !== planHash(request)) throw new RunnerApiError(403, 'PLAN_MISMATCH', 'Confirmation plan differs from preview.');
      if (Date.now() > Date.parse(saved.expiresAt)) throw new RunnerApiError(410, 'CONFIRMATION_EXPIRED', 'Confirmation expired.');
    } finally { await rm(claimed, { force: true }); }
  }
  async acquire(id: string) {
    await this.init(); const file = this.lockPath();
    try { await mkdir(file); } catch (error) { if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new RunnerApiError(409, 'BATCH_BUSY', 'A batch is active or needs reconciliation.'); throw error; }
    await writeFile(path.join(file, 'owner.json'), JSON.stringify({ executionId: id, pid: process.pid, acquiredAt: now(), mockOnly: true }), { flag: 'wx', mode: 0o600 });
  }
  async requestStop(id: string) { await mkdir(this.stopPath(id), { recursive: true }); }
  async isStopRequested(id: string) {
    try { await stat(this.stopPath(id)); return true; }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false; throw error; }
  }
  async lockOwner(): Promise<{ executionId: string; pid: number; acquiredAt: string } | null> {
    try { return JSON.parse(await readFile(path.join(this.lockPath(), 'owner.json'), 'utf8')); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      try { await stat(this.lockPath()); throw new RunnerApiError(409, 'LOCK_RECONCILIATION_REQUIRED', 'Lock exists without owner metadata.'); }
      catch (inner) { if ((inner as NodeJS.ErrnoException).code === 'ENOENT') return null; throw inner; }
    } throw error; }
  }
  async release(id: string) {
    const owner = await this.lockOwner(); if (owner?.executionId !== id) throw new RunnerApiError(409, 'LOCK_OWNER_MISMATCH', 'Lock owner differs.');
    await rm(this.lockPath(), { recursive: true });
  }
  async markInterrupted(): Promise<BatchExecution | null> {
    const owner = await this.lockOwner(); if (!owner) return null;
    const record = await this.get(owner.executionId);
    if (['RUNNING', 'STOP_REQUESTED', 'VALIDATING', 'READY'].includes(record.status)) await this.transition(record, 'RECONCILIATION_REQUIRED', 'INTERRUPTED_EXECUTION');
    return record;
  }
}
const projectRoot = path.basename(process.cwd()).toLowerCase() === 'dashboard' ? process.cwd() : path.join(process.cwd(), 'dashboard');
export const batchLifecycleStore = new BatchLifecycleStore(path.join(projectRoot, '.batch-execution-state'));
