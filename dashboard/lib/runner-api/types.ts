import type { TestEnvironment, TestModule, TestSuite } from '../../../registry/med315-test-registry.ts';

export const RUN_STATUSES = ['QUEUED', 'RUNNING', 'PASSED', 'FAILED', 'ERROR'] as const;
export type RunStatus = typeof RUN_STATUSES[number];

export interface RunParameters {
  workers: number;
  retries: number;
  headed: boolean;
}

export interface RunProgress {
  total: number | null;
  completed: number;
  passed: number;
  failed: number;
  skipped: number;
  running: number;
  currentTest?: string;
  percent?: number;
  lastUpdatedAt?: string;
}

export type EvidenceKind = 'screenshot' | 'trace' | 'errorContext';

export interface EvidenceArtifact {
  artifactId: string;
  kind: EvidenceKind;
  contentType: 'image/png' | 'application/zip' | 'text/markdown' | 'text/plain';
  url: string;
}

export interface FailedTestEvidence {
  id: string;
  title: string;
  file?: string;
  errorSummary?: string;
  artifacts: EvidenceArtifact[];
}

export interface RunEvidence {
  failedTests: FailedTestEvidence[];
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
  progress: RunProgress;
  elapsedMs: number;
  evidence: RunEvidence;
  profileId: string;
  profileName: string;
  roleAliases: readonly string[];
  branchId: string;
  branchName: string;
}

export interface ValidatedRunRequest {
  testId: string;
  environment: TestEnvironment;
  module: TestModule;
  suite: TestSuite;
  runnerType: 'SMART_SMOKE' | 'PLAYWRIGHT_PERMISSION';
  readOnly: boolean;
  parameters: RunParameters;
  profileId: string;
  profileName: string;
  roleAliases: readonly string[];
  branchId: string;
  branchName: string;
  environmentOverrides: Readonly<Partial<Record<'MED315_USERNAME' | 'MED315_PASSWORD' | 'MED315_COMPANY' | 'MED315_BRANCH' | 'MED315_QA_KPI_DASHBOARD_PATH', string>>>;
}

export interface RunnerLauncher {
  launch(
    request: ValidatedRunRequest,
    callbacks: {
      onStarted: () => void;
      onProgress: (progress: RunProgress) => void;
      onEvidence: (evidence: RunEvidence) => void;
    },
    runId: string
  ): Promise<number>;
}
