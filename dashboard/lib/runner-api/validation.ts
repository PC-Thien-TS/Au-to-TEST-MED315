import {
  ENVIRONMENTS,
  getTestById,
  type TestDefinition,
  type TestEnvironment,
  type TestParameter
} from '../../../registry/med315-test-registry.ts';
import type { RunParameters, ValidatedRunRequest } from './types.ts';
import { ExecutionContextError, resolveExecutionContext } from '../../../registry/med315-execution-context.ts';

const ALLOWED_REQUEST_FIELDS = new Set(['testId', 'environment', 'profileId', 'branchId', 'parameters']);
const DEFAULT_PARAMETERS: RunParameters = { workers: 1, retries: 0, headed: false };

export class RunnerApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'RunnerApiError';
    this.status = status;
    this.code = code;
  }
}

function validateParameter(name: string, value: unknown, schema: TestParameter): void {
  if (schema.type === 'number') {
    if (typeof value !== 'number' || !Number.isInteger(value)) {
      throw new RunnerApiError(400, 'INVALID_PARAMETER', `Parameter '${name}' must be an integer.`);
    }
    if (schema.min !== undefined && value < schema.min) {
      throw new RunnerApiError(400, 'INVALID_PARAMETER', `Parameter '${name}' is below its minimum.`);
    }
    if (schema.max !== undefined && value > schema.max) {
      throw new RunnerApiError(400, 'INVALID_PARAMETER', `Parameter '${name}' exceeds its maximum.`);
    }
    return;
  }
  if (schema.type === 'boolean' && typeof value !== 'boolean') {
    throw new RunnerApiError(400, 'INVALID_PARAMETER', `Parameter '${name}' must be boolean.`);
  }
  if (schema.type === 'string' && typeof value !== 'string') {
    throw new RunnerApiError(400, 'INVALID_PARAMETER', `Parameter '${name}' must be a string.`);
  }
  if (schema.type === 'select' && (typeof value !== 'string' || !schema.options.includes(value))) {
    throw new RunnerApiError(400, 'INVALID_PARAMETER', `Parameter '${name}' must be one of its declared options.`);
  }
  if (schema.type === 'multi-select' && (!Array.isArray(value) || value.some(item => typeof item !== 'string' || !schema.options.includes(item)))) {
    throw new RunnerApiError(400, 'INVALID_PARAMETER', `Parameter '${name}' must contain only declared options.`);
  }
}

export function validateRunRequest(
  body: unknown,
  lookup: (id: string) => TestDefinition | undefined = getTestById
): ValidatedRunRequest {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new RunnerApiError(400, 'INVALID_REQUEST', 'Request body must be a JSON object.');
  }
  const input = body as Record<string, unknown>;
  const unknownField = Object.keys(input).find(field => !ALLOWED_REQUEST_FIELDS.has(field));
  if (unknownField) throw new RunnerApiError(400, 'UNKNOWN_FIELD', `Unknown request field '${unknownField}'.`);
  if (typeof input.testId !== 'string' || !input.testId.trim()) {
    throw new RunnerApiError(400, 'INVALID_TEST_ID', 'testId is required.');
  }
  const definition = lookup(input.testId);
  if (!definition) throw new RunnerApiError(404, 'TEST_NOT_FOUND', 'Unknown testId.');
  if (definition.status !== 'ACTIVE') {
    throw new RunnerApiError(403, 'TEST_NOT_ACTIVE', `Test status '${definition.status}' is not runnable.`);
  }
  if (typeof input.environment !== 'string' || !ENVIRONMENTS.includes(input.environment as TestEnvironment)) {
    throw new RunnerApiError(400, 'INVALID_ENVIRONMENT', 'Unsupported environment.');
  }
  const environment = input.environment as TestEnvironment;
  if (!definition.environments.includes(environment)) {
    throw new RunnerApiError(400, 'UNSUPPORTED_ENVIRONMENT', 'Test does not support the requested environment.');
  }
  if (environment === 'PRODUCTION' && !definition.execution.readOnly) {
    throw new RunnerApiError(403, 'UNSAFE_PRODUCTION_RUN', 'Production requires a read-only registry entry.');
  }
  if (!['SMART_SMOKE', 'PLAYWRIGHT_PERMISSION'].includes(definition.execution.runnerType)) {
    throw new RunnerApiError(400, 'UNSUPPORTED_RUNNER', 'Runner type is not supported by CONTROL-002.');
  }
  if (typeof input.profileId !== 'string' || !input.profileId) throw new RunnerApiError(400, 'MISSING_PROFILE', 'profileId is required.');
  if (typeof input.branchId !== 'string' || !input.branchId) throw new RunnerApiError(400, 'MISSING_BRANCH', 'branchId is required.');
  let context;
  try {
    context = resolveExecutionContext({ profileId: input.profileId, branchId: input.branchId, environment, testRoles: definition.roles });
  } catch (error) {
    if (error instanceof ExecutionContextError) throw new RunnerApiError(error.status, error.code, error.message);
    throw error;
  }

  const supplied = input.parameters ?? {};
  if (!supplied || typeof supplied !== 'object' || Array.isArray(supplied)) {
    throw new RunnerApiError(400, 'INVALID_PARAMETERS', 'parameters must be a JSON object.');
  }
  const values = supplied as Record<string, unknown>;
  const unknownParameter = Object.keys(values).find(name => !(name in definition.parameters));
  if (unknownParameter) {
    throw new RunnerApiError(400, 'UNKNOWN_PARAMETER', `Unknown parameter '${unknownParameter}'.`);
  }
  const parameters = { ...DEFAULT_PARAMETERS } as Record<string, unknown>;
  for (const [name, schema] of Object.entries(definition.parameters)) {
    const value = values[name] ?? schema.default;
    if (value === undefined && schema.required) {
      throw new RunnerApiError(400, 'MISSING_PARAMETER', `Required parameter '${name}' is missing.`);
    }
    if (value !== undefined) {
      validateParameter(name, value, schema);
      parameters[name] = value;
    }
  }

  return {
    testId: definition.id,
    environment,
    module: definition.execution.runner.module,
    suite: definition.suite,
    runnerType: definition.execution.runnerType as 'SMART_SMOKE' | 'PLAYWRIGHT_PERMISSION',
    readOnly: definition.execution.readOnly,
    parameters: parameters as unknown as RunParameters,
    profileId: context.profile.id,
    profileName: context.profile.name,
    roleAliases: context.profile.roles,
    branchId: context.branch.id,
    branchName: context.branch.name,
    environmentOverrides: context.environmentOverrides
  };
}
