import type { RunRecord } from './types.ts';

export class InMemoryRunStore {
  private readonly records = new Map<string, RunRecord>();
  private activeRunId: string | null = null;

  get(runId: string): RunRecord | undefined {
    return this.records.get(runId);
  }

  save(record: RunRecord): void {
    this.records.set(record.runId, record);
  }

  getActiveRunId(): string | null {
    return this.activeRunId;
  }

  claim(runId: string): boolean {
    if (this.activeRunId !== null) return false;
    this.activeRunId = runId;
    return true;
  }

  release(runId: string): void {
    if (this.activeRunId === runId) this.activeRunId = null;
  }
}

const globalStore = globalThis as typeof globalThis & { __med315RunnerStore?: InMemoryRunStore };
export const runStore = globalStore.__med315RunnerStore ??= new InMemoryRunStore();
