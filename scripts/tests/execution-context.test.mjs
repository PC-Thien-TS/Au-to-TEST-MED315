import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { getAllProfiles, validateProfileCatalog } from '../../registry/med315-profiles.ts';
import { getBranchCatalog, resolveExecutionContext, validateBranchCatalog } from '../../registry/med315-execution-context.ts';
import { getBranchMetadata, getControlCenterMetadata, getProfileMetadata } from '../../dashboard/lib/control-center/metadata.ts';
import { buildChildEnvironment } from '../../dashboard/lib/runner-api/adapter.ts';
import { validateRunRequest } from '../../dashboard/lib/runner-api/validation.ts';
import { compatibleBranches, compatibleProfiles, buildRunPayload, parameterDefaults } from '../../dashboard/lib/control-center/model.ts';

process.env.MED315_USERNAME ||= 'synthetic-control-user';
process.env.MED315_PASSWORD ||= 'synthetic-control-password';

const values = { MED315_USERNAME: 'synthetic-user', MED315_PASSWORD: 'synthetic-password', MED315_COMPANY: 'Synthetic Company', MED315_BRANCH: 'Synthetic Branch' };
const profiles = getAllProfiles();
const branches = getBranchCatalog(values);
const tests = getControlCenterMetadata();
const login = tests.find(item => item.id === 'SMOKE-LOGIN');
const payload = { testId: 'SMOKE-LOGIN', environment: 'STAGING', profileId: 'DEFAULT', branchId: 'DEFAULT_BRANCH', parameters: { workers: 1, retries: 0, headed: false } };
const resolve = () => resolveExecutionContext({ profileId: 'DEFAULT', branchId: 'DEFAULT_BRANCH', environment: 'STAGING', testRoles: ['MED315_USER'], environmentValues: values });

test('Profile Catalog loads', () => assert.ok(profiles.length));
test('Profile IDs are unique', () => assert.equal(new Set(profiles.map(x => x.id)).size, profiles.length));
test('Profile Catalog stores references rather than actual secrets', () => {
  const serialized = JSON.stringify(profiles); assert.equal(serialized.includes('synthetic-password'), false); assert.match(serialized, /MED315_PASSWORD/);
});
test('DEFAULT profile resolves existing credential aliases', () => assert.equal(resolve().profile.id, 'DEFAULT'));
test('UI profile metadata contains no credential values or references', () => {
  const serialized = JSON.stringify(getProfileMetadata()); for (const value of ['synthetic-user', 'synthetic-password', 'credentialRefs', 'MED315_PASSWORD']) assert.equal(serialized.includes(value), false);
});
test('run-safe context metadata omits credential values', () => {
  const context = resolve(); const safe = { profile: context.profile, branch: context.branch }; assert.equal(JSON.stringify(safe).includes('synthetic-password'), false);
});
test('test roles filter compatible profiles', () => assert.deepEqual(compatibleProfiles(getProfileMetadata(), login, 'STAGING').map(x => x.id), ['DEFAULT']));
test('incompatible role is rejected server-side', () => assert.throws(() => resolveExecutionContext({ profileId: 'DEFAULT', branchId: 'DEFAULT_BRANCH', environment: 'STAGING', testRoles: ['DOCTOR_OB'], environmentValues: values }), /incompatible/));
test('unknown profile is rejected', () => assert.throws(() => resolveExecutionContext({ profileId: 'MISSING', branchId: 'DEFAULT_BRANCH', environment: 'STAGING', testRoles: ['MED315_USER'], environmentValues: values }), /Unknown profileId/));
test('unsupported profile environment is rejected', () => {
  const limited = [{ ...profiles[0], environments: ['QA'] }];
  assert.throws(() => resolveExecutionContext({ profileId: 'DEFAULT', branchId: 'DEFAULT_BRANCH', environment: 'STAGING', testRoles: ['MED315_USER'], environmentValues: values, profiles: limited }), /does not support/);
});
test('Branch Catalog loads', () => assert.ok(branches.length));
test('Branch IDs are unique', () => assert.equal(new Set(branches.map(x => x.id)).size, branches.length));
test('raw arbitrary branch value is not accepted by run API', () => assert.throws(() => validateRunRequest({ ...payload, branch: 'raw value' }), /Unknown request field/));
test('unknown branch is rejected', () => assert.throws(() => resolveExecutionContext({ profileId: 'DEFAULT', branchId: 'MISSING', environment: 'STAGING', testRoles: ['MED315_USER'], environmentValues: values }), /Unknown branchId/));
test('unsupported branch environment is rejected', () => {
  const limited = [{ ...branches[0], environments: ['QA'] }];
  assert.throws(() => resolveExecutionContext({ profileId: 'DEFAULT', branchId: 'DEFAULT_BRANCH', environment: 'STAGING', testRoles: ['MED315_USER'], environmentValues: values, branches: limited }), /does not support/);
});
test('browser payload cannot inject environment variables', () => assert.throws(() => validateRunRequest({ ...payload, environmentVariables: { MED315_PASSWORD: 'x' } }), /Unknown request field/));
test('only approved MED315 context overrides are created', () => assert.deepEqual(Object.keys(resolve().environmentOverrides).sort(), ['MED315_BRANCH', 'MED315_COMPANY', 'MED315_PASSWORD', 'MED315_USERNAME']));
test('per-run branch resolution does not mutate local env file', async () => {
  const file = path.resolve('tests/ui_smoke/.env'); const before = await stat(file); resolve(); const after = await stat(file); assert.equal(after.mtimeMs, before.mtimeMs);
});
test('per-run profile resolution does not mutate global process.env', () => {
  const before = process.env.MED315_USERNAME; resolve(); assert.equal(process.env.MED315_USERNAME, before);
});
test('profile and branch context reaches child process', () => {
  const context = resolve(); const request = { environmentOverrides: context.environmentOverrides };
  const child = buildChildEnvironment({ SAFE_BASE: '1' }, request, 'progress', 'evidence'); assert.equal(child.MED315_BRANCH, 'Synthetic Branch'); assert.equal(child.MED315_USERNAME, 'synthetic-user');
});
test('auth session identity remains username company and branch aware', async () => {
  const source = await readFile('tests/ui_smoke/playwright.config.js', 'utf8'); assert.match(source, /baseUrl.*username.*company.*branch/);
});
test('Production incompatible profile is rejected', () => {
  const limited = [{ ...profiles[0], environments: ['QA', 'STAGING'] }];
  assert.throws(() => resolveExecutionContext({ profileId: 'DEFAULT', branchId: 'DEFAULT_BRANCH', environment: 'PRODUCTION', testRoles: ['MED315_USER'], environmentValues: values, profiles: limited }), /does not support/);
});
test('Production incompatible branch is rejected', () => {
  const limited = [{ ...branches[0], environments: ['QA', 'STAGING'] }];
  assert.throws(() => resolveExecutionContext({ profileId: 'DEFAULT', branchId: 'DEFAULT_BRANCH', environment: 'PRODUCTION', testRoles: ['MED315_USER'], environmentValues: values, branches: limited }), /does not support/);
});
test('Production mutating test remains rejected', () => {
  const definition = { id: 'MUTATING', status: 'ACTIVE', environments: ['PRODUCTION'], roles: ['MED315_USER'], suite: 'Functional', execution: { readOnly: false, runnerType: 'SMART_SMOKE', runner: { module: 'Login', specFiles: [] } }, parameters: {} };
  assert.throws(() => validateRunRequest({ ...payload, testId: 'MUTATING', environment: 'PRODUCTION' }, () => definition), /read-only/);
});
test('UI profile selector filters correctly', () => assert.deepEqual(compatibleProfiles(getProfileMetadata(), login, 'STAGING').map(x => x.id), ['DEFAULT']));
test('UI branch selector filters correctly', () => assert.deepEqual(compatibleBranches(getBranchMetadata(), 'STAGING').map(x => x.id), ['DEFAULT_BRANCH']));
test('safe run payload includes profileId and branchId', () => assert.deepEqual(buildRunPayload(login, 'STAGING', 'DEFAULT', 'DEFAULT_BRANCH', parameterDefaults(login)), payload));
test('dynamic Registry test parameters still provide defaults', () => assert.deepEqual(parameterDefaults(login), { workers: 1, retries: 0, headed: false }));
test('serialized UI and run metadata contain no secrets', () => {
  const serialized = JSON.stringify({ tests, profiles: getProfileMetadata(), branches: getBranchMetadata() }); for (const secret of ['synthetic-password', 'MED315_PASSWORD', 'credentialRefs']) assert.equal(serialized.includes(secret), false);
});
test('existing DEFAULT Smoke context remains compatible', () => {
  validateProfileCatalog(profiles); validateBranchCatalog(branches); const context = resolve(); assert.deepEqual([context.profile.id, context.branch.id], ['DEFAULT', 'DEFAULT_BRANCH']);
});

test('Profile status is validated', () => assert.throws(() => validateProfileCatalog([{ ...profiles[0], status: 'BROKEN' }]), /invalid status/));
test('Profile environments are validated by resolver', () => assert.throws(() => resolveExecutionContext({ profileId: 'DEFAULT', branchId: 'DEFAULT_BRANCH', environment: 'STAGING', testRoles: ['MED315_USER'], environmentValues: values, profiles: [{ ...profiles[0], environments: [] }] }), /does not support/));
test('credentialRefs contain environment key names only', () => {
  for (const profile of profiles) for (const refs of Object.values(profile.credentialRefs)) for (const ref of refs) assert.match(ref, /^[A-Z][A-Z0-9_]+$/);
});
test('DISABLED profile is rejected', () => assert.throws(() => resolveExecutionContext({ profileId: 'DEFAULT', branchId: 'DEFAULT_BRANCH', environment: 'STAGING', testRoles: ['MED315_USER'], environmentValues: values, profiles: [{ ...profiles[0], status: 'DISABLED' }] }), /not active/));
test('Branch status is validated', () => assert.throws(() => validateBranchCatalog([{ ...branches[0], status: 'BROKEN' }]), /invalid status/));
test('DISABLED branch is rejected', () => assert.throws(() => resolveExecutionContext({ profileId: 'DEFAULT', branchId: 'DEFAULT_BRANCH', environment: 'STAGING', testRoles: ['MED315_USER'], environmentValues: values, branches: [{ ...branches[0], status: 'DISABLED' }] }), /not active/));
test('browser cannot send username', () => assert.throws(() => validateRunRequest({ ...payload, username: 'x' }), /Unknown request field/));
test('browser cannot send password', () => assert.throws(() => validateRunRequest({ ...payload, password: 'x' }), /Unknown request field/));
test('browser cannot send token', () => assert.throws(() => validateRunRequest({ ...payload, token: 'x' }), /Unknown request field/));
test('browser cannot send credentialRefs', () => assert.throws(() => validateRunRequest({ ...payload, credentialRefs: {} }), /Unknown request field/));
test('profile resolves approved username', () => assert.equal(resolve().environmentOverrides.MED315_USERNAME, values.MED315_USERNAME));
test('profile resolves approved password', () => assert.equal(resolve().environmentOverrides.MED315_PASSWORD, values.MED315_PASSWORD));
test('profile resolves approved company', () => assert.equal(resolve().environmentOverrides.MED315_COMPANY, values.MED315_COMPANY));
test('branch resolves approved branch', () => assert.equal(resolve().environmentOverrides.MED315_BRANCH, values.MED315_BRANCH));
test('resolved secrets are absent from command arguments', async () => {
  const { buildSmartSmokeInvocation } = await import('../../dashboard/lib/runner-api/adapter.ts');
  const request = validateRunRequest(payload); const command = buildSmartSmokeInvocation(request).args.join(' ');
  for (const secret of Object.values(request.environmentOverrides)) assert.equal(command.includes(secret), false);
});
test('safe run request metadata excludes environment overrides when serialized explicitly', () => {
  const request = validateRunRequest(payload); const safe = { profileId: request.profileId, profileName: request.profileName, branchId: request.branchId, branchName: request.branchName };
  assert.equal(JSON.stringify(safe).includes(request.environmentOverrides.MED315_PASSWORD), false);
});
test('disabled profiles are excluded from UI choices', () => assert.deepEqual(compatibleProfiles([{ ...getProfileMetadata()[0], status: 'DISABLED' }], login, 'STAGING'), []));
test('disabled branches are excluded from UI choices', () => assert.deepEqual(compatibleBranches([{ ...getBranchMetadata()[0], status: 'DISABLED' }], 'STAGING'), []));
test('branch model supports cluster context metadata', () => {
  const clustered = { ...branches[0], clusterId: 'SYNTHETIC_CLUSTER' }; validateBranchCatalog([clustered]); assert.equal(clustered.clusterId, 'SYNTHETIC_CLUSTER');
});
test('future permission role aliases are representable', () => {
  const roles = ['CEO', 'IT_DIRECTOR', 'GD_CM_NHI', 'GD_CM_SAN', 'TONG_QLVH', 'QLVH_CLUSTER', 'DOCTOR_LEAD', 'DOCTOR', 'CSKH'];
  for (const role of roles) validateProfileCatalog([{ ...profiles[0], id: `SYNTHETIC_${role}`, roles: [role] }]);
});
