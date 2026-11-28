import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadExecutionEnvironment, resolveExecutionContext } from '../registry/med315-execution-context.ts';
import { assertKpiReportQaRuntime, isApprovedClusterABranch } from '../registry/kpi-report-permission.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const uiSmoke = path.join(root, 'tests', 'ui_smoke');
const args = Object.fromEntries(process.argv.slice(2).map(value => {
  const [key, ...rest] = value.split('='); return [key.replace(/^--/, ''), rest.join('=')];
}));
const profileId = args.profile;
const branch = args.branch;
const workers = Number(args.workers || '1');
const retries = Number(args.retries || '0');
const forceFreshAuth = args['force-fresh-auth'] === 'true';
if (!profileId || !branch) throw new Error('Profile and branch are required.');
if (!Number.isInteger(workers) || workers !== 1 || !Number.isInteger(retries) || retries < 0) throw new Error('Invalid runner parameters.');

const values = loadExecutionEnvironment();
const personaByProfile = { PERM_CEO:'CEO', PERM_IT_DIRECTOR:'IT_DIRECTOR', PERM_GD_CM_NHI:'GD_CM_NHI', PERM_GD_CM_SAN:'GD_CM_SAN', PERM_TONG_QLVH:'TONG_QLVH', PERM_QLVH_CLUSTER_A:'QLVH_CLUSTER', PERM_DOCTOR_LEAD:'DOCTOR_LEAD', PERM_DOCTOR:'DOCTOR', PERM_CSKH:'CSKH' };
const persona = personaByProfile[profileId];
if (!persona) throw new Error('Unknown KPI permission profile.');
assertKpiReportQaRuntime('QA', 'https://devmeta.315healthcare.com');
if (persona === 'QLVH_CLUSTER' && !isApprovedClusterABranch(branch)) throw new Error('BLOCKED_BRANCH_CONFIGURATION');

const context = resolveExecutionContext({
  profileId,
  branchId: 'RUNTIME_APPROVED_BRANCH',
  environment: 'QA',
  testRoles: [persona],
  environmentValues: values,
  branches: [{ id: 'RUNTIME_APPROVED_BRANCH', name: branch, value: branch, environments: ['QA'], status: 'ACTIVE', ...(persona === 'QLVH_CLUSTER' ? { clusterId: 'A' } : {}) }]
});
const childEnvironment = {
  ...process.env,
  ...context.environmentOverrides,
  MED315_BASE_URL: 'https://devmeta.315healthcare.com',
  MED315_RUN_ENVIRONMENT: 'QA',
  MED315_PERMISSION_PERSONA: persona,
  MED315_PERMISSION_PROFILE: profileId,
  MED315_PERMISSION_BRANCH_ID: context.branch.id,
  MED315_PERMISSION_FORCE_FRESH_AUTH: forceFreshAuth ? 'true' : 'false'
};
const commandArgs = ['playwright', 'test', '--config=playwright.kpi-report.config.js', `--workers=${workers}`, `--retries=${retries}`];
const executable = process.platform === 'win32' ? (process.env.ComSpec || 'cmd.exe') : 'npx';
const executableArgs = process.platform === 'win32' ? ['/d', '/s', '/c', 'npx', ...commandArgs] : commandArgs;
const child = spawn(executable, executableArgs, { cwd: uiSmoke, env: childEnvironment, stdio: 'inherit', shell: false });
child.on('error', error => { console.error(`KPI report runner failed: ${error.message}`); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 1; });
