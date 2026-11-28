import type {
  RegistryTestMetadata,
  ProfileMetadata,
  BranchMetadata,
  RunPayload,
  UiEnvironment,
  UiParameter,
  UiRunStatus
} from './types.ts';

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

export function availableEnvironments(tests: readonly RegistryTestMetadata[]): UiEnvironment[] {
  const supported = new Set(tests.flatMap(test => test.environments));
  return (['QA', 'STAGING', 'PRODUCTION'] as const).filter(environment => supported.has(environment));
}

export function availableSuites(tests: readonly RegistryTestMetadata[], environment: UiEnvironment): string[] {
  return unique(tests.filter(test => test.environments.includes(environment)).map(test => test.suite));
}

export function availableModules(
  tests: readonly RegistryTestMetadata[],
  environment: UiEnvironment,
  suite: string
): string[] {
  return unique(tests
    .filter(test => test.environments.includes(environment) && test.suite === suite)
    .map(test => test.module));
}

export function matchingTests(
  tests: readonly RegistryTestMetadata[],
  environment: UiEnvironment,
  suite: string,
  module: string
): RegistryTestMetadata[] {
  return tests.filter(test =>
    test.environments.includes(environment) && test.suite === suite && test.module === module);
}

export function compatibleProfiles(profiles: readonly ProfileMetadata[], test: RegistryTestMetadata | undefined, environment: UiEnvironment): ProfileMetadata[] {
  if (!test) return [];
  return profiles.filter(profile => profile.status === 'ACTIVE' && profile.configured && profile.environments.includes(environment) && test.roles.some(role => profile.roles.includes(role)));
}

export function compatibleBranches(branches: readonly BranchMetadata[], environment: UiEnvironment): BranchMetadata[] {
  return branches.filter(branch => branch.status === 'ACTIVE' && branch.environments.includes(environment));
}

export function parameterDefaults(test?: RegistryTestMetadata): Record<string, unknown> {
  if (!test) return {};
  return Object.fromEntries(Object.entries(test.parameters).map(([name, schema]) => {
    if (schema.default !== undefined) return [name, structuredClone(schema.default)];
    if (schema.type === 'boolean') return [name, false];
    if (schema.type === 'multi-select') return [name, []];
    return [name, ''];
  }));
}

function parameterError(name: string, schema: UiParameter, value: unknown): string | undefined {
  if (schema.required && (value === undefined || value === '' || (Array.isArray(value) && value.length === 0))) {
    return `${name} is required.`;
  }
  if (value === undefined || value === '') return undefined;
  if (schema.type === 'number') {
    if (typeof value !== 'number' || !Number.isInteger(value)) return `${name} must be an integer.`;
    if (schema.min !== undefined && value < schema.min) return `${name} must be at least ${schema.min}.`;
    if (schema.max !== undefined && value > schema.max) return `${name} must be at most ${schema.max}.`;
  }
  if (schema.type === 'string' && typeof value !== 'string') return `${name} must be text.`;
  if (schema.type === 'boolean' && typeof value !== 'boolean') return `${name} must be true or false.`;
  if (schema.type === 'select' && (typeof value !== 'string' || !schema.options.includes(value))) {
    return `${name} must be one of the available options.`;
  }
  if (schema.type === 'multi-select' && (!Array.isArray(value) || value.some(item =>
    typeof item !== 'string' || !schema.options.includes(item)))) {
    return `${name} contains an unsupported option.`;
  }
  return undefined;
}

export function validateUiParameters(
  test: RegistryTestMetadata,
  values: Record<string, unknown>
): Record<string, string> {
  return Object.fromEntries(Object.entries(test.parameters)
    .map(([name, schema]) => [name, parameterError(name, schema, values[name])])
    .filter((entry): entry is [string, string] => Boolean(entry[1])));
}

export function runEligibility(
  test: RegistryTestMetadata | undefined,
  environment: UiEnvironment,
  productionConfirmed: boolean
): { runnable: boolean; reason?: string } {
  if (!test) return { runnable: false, reason: 'Select a test.' };
  if (test.status !== 'ACTIVE') return { runnable: false, reason: `${test.status} tests are not runnable.` };
  if (!test.environments.includes(environment)) return { runnable: false, reason: 'Test does not support this environment.' };
  if (environment === 'PRODUCTION' && !test.readOnly) {
    return { runnable: false, reason: 'This test is not read-only and cannot run on Production.' };
  }
  if (environment === 'PRODUCTION' && !productionConfirmed) {
    return { runnable: false, reason: 'Confirm the read-only Production run.' };
  }
  return { runnable: true };
}

export function buildRunPayload(
  test: RegistryTestMetadata,
  environment: UiEnvironment,
  profileId: string,
  branchId: string,
  parameters: Record<string, unknown>
): RunPayload {
  const approvedParameters = Object.fromEntries(Object.keys(test.parameters)
    .filter(name => parameters[name] !== undefined)
    .map(name => [name, parameters[name]]));
  return { testId: test.id, environment, profileId, branchId, parameters: approvedParameters };
}

export function apiErrorMessage(status: number, message?: string): string {
  if (status === 409) return 'Another automation run is currently active. Wait for it to finish before starting a new run.';
  if (status === 400) return message || 'The run request is invalid.';
  if (status === 403) return message || 'The run was rejected by Production safety policy.';
  if (status === 404) return message || 'The selected test is no longer available.';
  return message || 'The runner controller could not start the run.';
}

export function shouldPoll(status: UiRunStatus): boolean {
  return status === 'QUEUED' || status === 'RUNNING';
}

export function formatElapsed(elapsedMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function statusMeaning(status: UiRunStatus): string {
  const meanings: Record<UiRunStatus, string> = {
    QUEUED: 'Accepted and waiting to start.',
    RUNNING: 'Automation is currently running.',
    PASSED: 'Automation completed successfully.',
    FAILED: 'Tests executed but one or more failed.',
    ERROR: 'The controller or launcher failed.'
  };
  return meanings[status];
}
