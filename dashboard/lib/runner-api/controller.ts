import { randomUUID } from 'node:crypto';
import type { TestDefinition } from '../../../registry/med315-test-registry.ts';
import { SmartSmokeLauncher } from './adapter.ts';
import { InMemoryRunStore, runStore } from './store.ts';
import type { RunProgress, RunRecord, RunnerLauncher } from './types.ts';
import { RunnerApiError, validateRunRequest } from './validation.ts';

function sanitizedError(_error: unknown): string {
  return 'Runner launcher failed.';
}

export function emptyProgress(): RunProgress {
  return { total: null, completed: 0, passed: 0, failed: 0, skipped: 0, running: 0 };
}

export function elapsedFor(record: RunRecord, now = Date.now()): number {
  if (!record.startedAt) return 0;
  const end = record.completedAt ? Date.parse(record.completedAt) : now;
  return Math.max(0, end - Date.parse(record.startedAt));
}

export class RunnerController {
  private readonly store: InMemoryRunStore;
  private readonly launcher: RunnerLauncher;
  private readonly lookup?: (id: string) => TestDefinition | undefined;

  constructor(
    store: InMemoryRunStore = runStore,
    launcher: RunnerLauncher = new SmartSmokeLauncher(),
    lookup?: (id: string) => TestDefinition | undefined
  ) {
    this.store = store;
    this.launcher = launcher;
    this.lookup = lookup;
  }

  create(body: unknown): RunRecord {
    const request = validateRunRequest(body, this.lookup);
    const now = new Date().toISOString();
    const record: RunRecord = {
      runId: randomUUID(),
      testId: request.testId,
      environment: request.environment,
      module: request.module,
      suite: request.suite,
      status: 'QUEUED',
      createdAt: now,
      startedAt: null,
      completedAt: null,
      exitCode: null,
      parameters: request.parameters,
      progress: emptyProgress(),
      elapsedMs: 0,
      evidence: { failedTests: [] },
      profileId: request.profileId,
      profileName: request.profileName,
      roleAliases: [...request.roleAliases],
      branchId: request.branchId,
      branchName: request.branchName
    };
    if (!this.store.claim(record.runId)) {
      throw new RunnerApiError(409, 'RUNNER_BUSY', 'Another automation run is active.');
    }
    this.store.save(record);
    queueMicrotask(() => void this.execute(record, request));
    record.elapsedMs = elapsedFor(record);
    return record;
  }

  get(runId: string): RunRecord {
    const record = this.store.get(runId);
    if (!record) throw new RunnerApiError(404, 'RUN_NOT_FOUND', 'Unknown runId.');
    return record;
  }

  private async execute(record: RunRecord, request: ReturnType<typeof validateRunRequest>): Promise<void> {
    try {
      const exitCode = await this.launcher.launch(request, {
        onStarted: () => {
          record.status = 'RUNNING';
          record.startedAt = new Date().toISOString();
        },
        onProgress: progress => {
          record.progress = structuredClone(progress);
          record.elapsedMs = elapsedFor(record);
          this.store.save(record);
        },
        onEvidence: evidence => {
          record.evidence = structuredClone(evidence);
          this.store.save(record);
        }
      }, record.runId);
      record.exitCode = exitCode;
      record.status = exitCode === 0 ? 'PASSED' : 'FAILED';
    } catch (error) {
      record.status = 'ERROR';
      record.error = sanitizedError(error);
    } finally {
      record.completedAt = new Date().toISOString();
      record.elapsedMs = elapsedFor(record);
      this.store.save(record);
      this.store.release(record.runId);
    }
  }
}

const globalController = globalThis as typeof globalThis & { __med315RunnerController?: RunnerController };
export const runnerController = globalController.__med315RunnerController ??= new RunnerController();
