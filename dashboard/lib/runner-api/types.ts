import type { TestEnvironment, TestModule, TestSuite } from '../../../registry/med315-test-registry.ts';

export const RUN_STATUSES = ['QUEUED', 'RUNNING', 'PASSED', 'FAILED', 'ERROR'] as const;
export type RunStatus = typeof RUN_STATUSES[number];

export interface RunParameters {
  workers: number;
  retries: number;
  headed: boolean;
}

export interface RunRecord {
  runId: string;
  testId: string;
  environment: TestEnvironment;
  module: TestModule;
  suite: TestSuite;
  status: RunStatus;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  exitCode: number | null;
  error?: string;
  parameters: RunParameters;
}

export interface ValidatedRunRequest {
  testId: string;
  environment: TestEnvironment;
  module: TestModule;
  suite: TestSuite;
  runnerType: 'SMART_SMOKE';
  readOnly: boolean;
  parameters: RunParameters;
}

export interface RunnerLauncher {
  launch(request: ValidatedRunRequest, onStarted: () => void): Promise<number>;
}
