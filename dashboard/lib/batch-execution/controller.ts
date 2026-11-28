import type { BatchPreviewRequest } from './contract.ts';
import { validateBatchPreviewRequest } from './contract.ts';
import { createBatchPreview, type PreflightRunner, runReadOnlyPreflight } from './preview.ts';
import { BatchLifecycleStore, batchLifecycleStore, type BatchExecution, type BatchSlot, type SlotStatus } from './lifecycle.ts';
import { RunnerApiError } from '../runner-api/validation.ts';

export interface MockBatchAdapter { runSlot(slot: BatchSlot, signal: { stopRequested(): boolean }): Promise<SlotStatus> }
export class TimedMockAdapter implements MockBatchAdapter {
  async runSlot(): Promise<SlotStatus> { await new Promise(resolve => setTimeout(resolve, 350)); return 'VERIFIED'; }
}
export class BatchExecutionController {
  readonly store: BatchLifecycleStore;
  readonly preflight: PreflightRunner;
  readonly adapter: MockBatchAdapter;
  constructor(store: BatchLifecycleStore = batchLifecycleStore,
    preflight: PreflightRunner = runReadOnlyPreflight,
    adapter: MockBatchAdapter = new TimedMockAdapter()) { this.store = store; this.preflight = preflight; this.adapter = adapter; }

  async prepare(body: unknown) {
    const request = validateBatchPreviewRequest(body);
    if (request.operation !== 'RUN') throw new RunnerApiError(400, 'RUN_PLAN_REQUIRED', 'RUN operation required for confirmation.');
    const owner = await this.store.lockOwner(); if (owner) throw new RunnerApiError(409, 'BATCH_BUSY', 'Batch execution or reconciliation is active.');
    const plan = await createBatchPreview(request, this.preflight);
    if (plan.envValidation.status !== 'PASS' || plan.resumeValidation.status === 'BLOCKED' || plan.resumeValidation.status === 'NOT_RUN')
      throw new RunnerApiError(412, 'PREFLIGHT_BLOCKED', 'ENV or Resume preflight did not pass.');
    const execution = await this.store.create(request);
    await this.store.transition(execution, 'VALIDATING'); await this.store.transition(execution, 'READY');
    const confirmation = await this.store.issueConfirmation(execution, request);
    return { plan, execution, confirmation };
  }

  async confirm(id: string, token: string, body: unknown) {
    const request = validateBatchPreviewRequest(body);
    if (request.operation !== 'RUN') throw new RunnerApiError(400, 'RUN_PLAN_REQUIRED', 'RUN operation required.');
    const execution = await this.store.get(id);
    if (execution.status !== 'READY') throw new RunnerApiError(409, 'EXECUTION_NOT_READY', 'Execution is not ready.');
    await this.store.acquire(id);
    try {
      await this.store.consumeConfirmation(id, token, request);
      const plan = await createBatchPreview(request, this.preflight);
      if (plan.envValidation.status !== 'PASS' || plan.resumeValidation.status === 'BLOCKED' || plan.resumeValidation.status === 'NOT_RUN')
        throw new RunnerApiError(412, 'PREFLIGHT_BLOCKED', 'ENV or Resume preflight did not pass.');
      await this.store.transition(execution, 'RUNNING');
      queueMicrotask(() => void this.execute(execution));
      return execution;
    } catch (error) { await this.store.release(id); throw error; }
  }

  async stop(id: string) {
    const record = await this.store.get(id);
    if (record.status === 'READY') { await this.store.transition(record, 'BLOCKED', 'STOP_BEFORE_RUN'); return record; }
    if (record.status !== 'RUNNING') throw new RunnerApiError(409, 'STOP_NOT_ALLOWED', 'Execution is not running.');
    await this.store.requestStop(id);
    await this.store.transition(record, 'STOP_REQUESTED'); return record;
  }
  async get(id: string) { return this.store.get(id); }
  async active() {
    const owner = await this.store.lockOwner();
    if (!owner) return null;
    if (owner.pid !== process.pid) {
      try { process.kill(owner.pid, 0); return this.store.get(owner.executionId); }
      catch { return this.store.markInterrupted(); }
    }
    return this.store.get(owner.executionId);
  }

  private async execute(record: BatchExecution) {
    try {
      for (const planned of record.slots) {
        const latest = await this.store.get(record.executionId);
        if (await this.store.isStopRequested(record.executionId)) { await this.store.transition(latest, 'BLOCKED', 'STOP_REQUESTED'); break; }
        const slot = latest.slots.find(item => item.slotId === planned.slotId)!;
        slot.status = 'RUNNING'; slot.attempts = 1;
        slot.history.push({ attempt: 1, status: 'RUNNING', startedAt: new Date().toISOString(), completedAt: null, errorClassification: null });
        await this.store.transition(latest, 'RUNNING');
        const result = await this.adapter.runSlot(slot, { stopRequested: () => record.status === 'STOP_REQUESTED' });
        const after = await this.store.get(record.executionId);
        const finished = after.slots.find(item => item.slotId === planned.slotId)!;
        finished.status = result; finished.attempts = 1; finished.errorClassification = result === 'VERIFIED' ? null : `MOCK_${result}`;
        if (!finished.history[0]) finished.history.push({ attempt: 1, status: 'RUNNING', startedAt: after.startedAt ?? new Date().toISOString(), completedAt: null, errorClassification: null });
        finished.history[0].status = result; finished.history[0].completedAt = new Date().toISOString();
        finished.history[0].errorClassification = finished.errorClassification;
        await this.store.transition(after, await this.store.isStopRequested(record.executionId) ? 'STOP_REQUESTED' : 'RUNNING');
        if (result === 'UNKNOWN') { await this.store.transition(after, 'RECONCILIATION_REQUIRED', 'MOCK_UNKNOWN'); break; }
        if (result === 'FAILED' || result === 'BLOCKED') { await this.store.transition(after, result, `MOCK_${result}`); break; }
      }
      const final = await this.store.get(record.executionId);
      if (await this.store.isStopRequested(record.executionId)) await this.store.transition(final, 'BLOCKED', 'STOP_REQUESTED');
      else if (final.status === 'RUNNING') await this.store.transition(final, 'COMPLETED');
      record.status = final.status;
    } catch { const latest = await this.store.get(record.executionId); await this.store.transition(latest, 'RECONCILIATION_REQUIRED', 'MOCK_ADAPTER_ERROR'); record.status = 'RECONCILIATION_REQUIRED'; }
    finally {
      if (['COMPLETED', 'FAILED', 'BLOCKED'].includes(record.status)) await this.store.release(record.executionId);
    }
  }
}
const globalController = globalThis as typeof globalThis & { __med315BatchController?: BatchExecutionController };
export const batchExecutionController = globalController.__med315BatchController ??= new BatchExecutionController();
