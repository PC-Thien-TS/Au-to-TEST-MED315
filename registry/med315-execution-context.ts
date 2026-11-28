import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';
import type { TestEnvironment } from './med315-test-registry.ts';
import { getProfileById } from './med315-profiles.ts';
import type { Med315ProfileDefinition } from './med315-profiles.ts';

const EXISTING_DEFAULT_BRANCH = 'Lý Thường Kiệt - Nhi Full';

export interface BranchDefinition {
  id: string;
  name: string;
  environments: readonly TestEnvironment[];
  value: string;
  status: 'ACTIVE' | 'DISABLED';
  clusterId?: string;
  specialty?: string;
  tags?: readonly string[];
}

export interface ResolvedExecutionContext {
  profile: { id: string; name: string; roles: readonly string[] };
  branch: { id: string; name: string };
  environmentOverrides: Readonly<Partial<Record<'MED315_USERNAME' | 'MED315_PASSWORD' | 'MED315_COMPANY' | 'MED315_BRANCH' | 'MED315_QA_KPI_DASHBOARD_PATH', string>>>;
}

export class ExecutionContextError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) { super(message); this.status = status; this.code = code; }
}

export function loadExecutionEnvironment(processEnvironment: NodeJS.ProcessEnv = process.env): Record<string, string | undefined> {
  const repositoryRoot = path.basename(process.cwd()).toLowerCase() === 'dashboard' ? path.resolve(process.cwd(), '..') : process.cwd();
  const envFile = path.join(repositoryRoot, 'tests', 'ui_smoke', '.env');
  let local: Record<string, string | undefined> = {};
  if (existsSync(envFile)) local = parseEnv(readFileSync(envFile, 'utf8'));
  return { ...local, ...processEnvironment };
}

export function getBranchCatalog(environment = loadExecutionEnvironment()): readonly BranchDefinition[] {
  const value = environment.MED315_BRANCH?.trim() || EXISTING_DEFAULT_BRANCH;
  return Object.freeze([{ id: 'DEFAULT_BRANCH', name: value, environments: ['QA', 'STAGING', 'PRODUCTION'], value, status: 'ACTIVE' }]);
}

export function validateBranchCatalog(branches: readonly BranchDefinition[]): void {
  const ids = new Set<string>();
  for (const branch of branches) {
    if (!branch.id || ids.has(branch.id)) throw new Error(`Invalid or duplicate branch ID: ${branch.id}`);
    ids.add(branch.id);
    if (!branch.value || !branch.environments.length) throw new Error(`Branch '${branch.id}' is incomplete.`);
    if (!['ACTIVE', 'DISABLED'].includes(branch.status)) throw new Error(`Branch '${branch.id}' has an invalid status.`);
  }
}

function first(environment: Record<string, string | undefined>, references: readonly string[]): string | undefined {
  return references.map(reference => environment[reference]?.trim()).find(Boolean);
}

export function resolveExecutionContext(input: {
  profileId: string;
  branchId: string;
  environment: TestEnvironment;
  testRoles: readonly string[];
  environmentValues?: Record<string, string | undefined>;
  profiles?: readonly Med315ProfileDefinition[];
  branches?: readonly BranchDefinition[];
}): ResolvedExecutionContext {
  const values = input.environmentValues ?? loadExecutionEnvironment();
  const profile = input.profiles?.find(candidate => candidate.id === input.profileId) ?? (input.profiles ? undefined : getProfileById(input.profileId));
  if (!profile) throw new ExecutionContextError(404, 'PROFILE_NOT_FOUND', 'Unknown profileId.');
  if (profile.status !== 'ACTIVE') throw new ExecutionContextError(403, 'PROFILE_DISABLED', 'Profile is not active.');
  if (!profile.environments.includes(input.environment)) throw new ExecutionContextError(403, 'PROFILE_ENVIRONMENT_INCOMPATIBLE', 'Profile does not support this environment.');
  if (!input.testRoles.some(role => profile.roles.includes(role))) throw new ExecutionContextError(403, 'PROFILE_ROLE_INCOMPATIBLE', 'Profile is incompatible with the test role.');
  const branches = input.branches ?? getBranchCatalog(values); validateBranchCatalog(branches);
  const branch = branches.find(candidate => candidate.id === input.branchId);
  if (!branch) throw new ExecutionContextError(404, 'BRANCH_NOT_FOUND', 'Unknown branchId.');
  if (branch.status !== 'ACTIVE') throw new ExecutionContextError(403, 'BRANCH_DISABLED', 'Branch is not active.');
  if (!branch.environments.includes(input.environment)) throw new ExecutionContextError(403, 'BRANCH_ENVIRONMENT_INCOMPATIBLE', 'Branch does not support this environment.');
  const username = first(values, profile.credentialRefs.username);
  const password = first(values, profile.credentialRefs.password);
  const company = first(values, profile.credentialRefs.company);
  if (!username || !password) throw new ExecutionContextError(400, 'PROFILE_CREDENTIALS_MISSING', 'Selected profile credentials are not configured.');
  return {
    profile: { id: profile.id, name: profile.name, roles: [...profile.roles] },
    branch: { id: branch.id, name: branch.name },
    environmentOverrides: Object.freeze({ MED315_USERNAME: username, MED315_PASSWORD: password, ...(company ? { MED315_COMPANY: company } : {}), MED315_BRANCH: branch.value, ...(profile.personaId && values.MED315_QA_KPI_DASHBOARD_PATH?.trim() ? { MED315_QA_KPI_DASHBOARD_PATH: values.MED315_QA_KPI_DASHBOARD_PATH.trim() } : {}) })
  };
}
