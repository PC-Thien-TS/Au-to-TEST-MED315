export type UiEnvironment = 'QA' | 'STAGING' | 'PRODUCTION';
export type UiTestStatus = 'ACTIVE' | 'QUARANTINED' | 'DISABLED';
export type UiRunStatus = 'QUEUED' | 'RUNNING' | 'PASSED' | 'FAILED' | 'ERROR';

interface ParameterBase {
  required?: boolean;
  description?: string;
}

export type UiParameter =
  | (ParameterBase & { type: 'string'; default?: string })
  | (ParameterBase & { type: 'number'; default?: number; min?: number; max?: number })
  | (ParameterBase & { type: 'boolean'; default?: boolean })
  | (ParameterBase & { type: 'select'; default?: string; options: readonly string[] })
  | (ParameterBase & { type: 'multi-select'; default?: readonly string[]; options: readonly string[] });

export interface RegistryTestMetadata {
  id: string;
  name: string;
  description?: string;
  module: string;
  suite: string;
  environments: readonly UiEnvironment[];
  status: UiTestStatus;
  parameters: Readonly<Record<string, UiParameter>>;
  readOnly: boolean;
  roles: readonly string[];
}

export interface ProfileMetadata { id: string; name: string; roles: readonly string[]; environments: readonly UiEnvironment[]; status: 'ACTIVE' | 'DISABLED'; configured: boolean; personaId?: string; }
export interface BranchMetadata {
  id: string;
  name: string;
  environments: readonly UiEnvironment[];
  status: 'ACTIVE' | 'DISABLED';
  clusterId?: string;
  specialty?: string;
  tags?: readonly string[];
}

export interface ControlCenterRun {
  runId: string;
  testId: string;
  environment: UiEnvironment;
  module: string;
  suite: string;
  status: UiRunStatus;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  exitCode: number | null;
  error?: string;
  parameters: Record<string, unknown>;
  progress: {
    total: number | null;
    completed: number;
    passed: number;
    failed: number;
    skipped: number;
    running: number;
    currentTest?: string;
    percent?: number;
    lastUpdatedAt?: string;
  };
  elapsedMs: number;
  evidence: {
    failedTests: Array<{
      id: string;
      title: string;
      file?: string;
      errorSummary?: string;
      artifacts: Array<{
        artifactId: string;
        kind: 'screenshot' | 'trace' | 'errorContext';
        contentType: 'image/png' | 'application/zip' | 'text/markdown' | 'text/plain';
        url: string;
      }>;
    }>;
  };
  profileId: string;
  profileName: string;
  roleAliases: readonly string[];
  branchId: string;
  branchName: string;
}

export interface RunPayload {
  testId: string;
  environment: UiEnvironment;
  profileId: string;
  branchId: string;
  parameters: Record<string, unknown>;
}
