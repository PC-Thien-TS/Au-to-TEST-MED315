import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  DOCTOR_LEAD_SOURCES, KPI_FEATURES, KPI_FEATURE_IDS, KPI_LEVELS, KPI_PERMISSION_MATRIX,
  KPI_PERSONAS, KPI_PERSONA_IDS, KPI_RUNTIME_ENVIRONMENTS, canViewFeature, getExpectedDenyPolicy,
  getExpectedLevels, getExpectedScope, getExpectedSpecialty, getPermissionCell, validateKpiPermissionModel
} from '../../registry/kpi-permissions.ts';
import { KPI_CLUSTERS, KPI_CLUSTER_IDS, getCluster, validateKpiClusterCatalog } from '../../registry/kpi-clusters.ts';

const feature = id => KPI_FEATURES.find(item => item.id === id);
const persona = id => KPI_PERSONAS.find(item => item.id === id);
const allowed = personaId => KPI_PERMISSION_MATRIX.filter(cell => cell.persona === personaId && cell.access === 'ALLOW');
const sources = await Promise.all(['registry/kpi-permissions.ts', 'registry/kpi-clusters.ts'].map(path => readFile(path, 'utf8')));
const source = sources.join('\n');

test('exactly four KPI features', () => assert.equal(KPI_FEATURES.length, 4));
test('semantic feature IDs unique', () => assert.equal(new Set(KPI_FEATURES.map(x => x.id)).size, 4));
test('display orders unique', () => assert.equal(new Set(KPI_FEATURES.map(x => x.displayOrder)).size, 4));
test('QHT tab permission codes unique', () => assert.equal(new Set(KPI_FEATURES.map(x => x.permissionCode)).size, 4));
test('CARD_ADVISORY maps to QHT1002', () => assert.equal(feature('CARD_ADVISORY').permissionCode, 'QHT1002'));
test('CARE_PRINT maps to QHT1001', () => assert.equal(feature('CARE_PRINT').permissionCode, 'QHT1001'));
test('CHECKLIST maps to QHT1003', () => assert.equal(feature('CHECKLIST').permissionCode, 'QHT1003'));
test('FOLLOWUP_CALL maps to QHT1004', () => assert.equal(feature('FOLLOWUP_CALL').permissionCode, 'QHT1004'));

test('all required personas exist', () => assert.deepEqual(KPI_PERSONAS.map(x => x.id), [...KPI_PERSONA_IDS]));
test('persona IDs unique', () => assert.equal(new Set(KPI_PERSONAS.map(x => x.id)).size, 9));
test('expected role permission codes correct', () => assert.deepEqual(Object.fromEntries(KPI_PERSONAS.map(x => [x.id, x.rolePermissionCode])), { CEO:'QHT1005', IT_DIRECTOR:'QHT1005', GD_CM_NHI:'QHT1006', GD_CM_SAN:'QHT1007', TONG_QLVH:'QHT1008', QLVH_CLUSTER:'QHT1009', DOCTOR_LEAD:'QHT1010', DOCTOR:'QHT1011', CSKH:'QHT1012' }));

test('matrix contains all 36 persona-feature cells', () => assert.equal(KPI_PERMISSION_MATRIX.length, 36));
test('no duplicate cells', () => assert.equal(new Set(KPI_PERMISSION_MATRIX.map(x => `${x.persona}/${x.feature}`)).size, 36));
test('no missing cells', () => { for (const p of KPI_PERSONA_IDS) for (const f of KPI_FEATURE_IDS) assert.ok(KPI_PERMISSION_MATRIX.some(x => x.persona === p && x.feature === f)); });
test('DENY always has NONE scope', () => KPI_PERMISSION_MATRIX.filter(x => x.access === 'DENY').forEach(x => assert.equal(x.scope, 'NONE')));
test('ALLOW always has non-NONE scope', () => KPI_PERMISSION_MATRIX.filter(x => x.access === 'ALLOW').forEach(x => assert.notEqual(x.scope, 'NONE')));
test('every allowed entry contains SUMMARY and DETAIL', () => allowedCells().forEach(x => assert.deepEqual(x.levels, [...KPI_LEVELS])));

test('GD_CM_NHI uses NHI specialty on permitted features', () => allowed('GD_CM_NHI').forEach(x => assert.equal(x.specialty, 'NHI')));
test('GD_CM_SAN uses SAN specialty on permitted features', () => allowed('GD_CM_SAN').forEach(x => assert.equal(x.specialty, 'SAN')));
test('GD_CM_NHI FOLLOWUP_CALL denied', () => assert.equal(canViewFeature('GD_CM_NHI', 'FOLLOWUP_CALL'), false));
test('GD_CM_SAN FOLLOWUP_CALL denied', () => assert.equal(canViewFeature('GD_CM_SAN', 'FOLLOWUP_CALL'), false));

test('TONG_QLVH CHECKLIST denied', () => assert.equal(canViewFeature('TONG_QLVH', 'CHECKLIST'), false));
test('TONG_QLVH CARD_ADVISORY uses CSKH system-wide scope', () => assert.equal(getExpectedScope('TONG_QLVH', 'CARD_ADVISORY'), 'CSKH_ALL_SYSTEM'));
test('TONG_QLVH CARE_PRINT uses CSKH system-wide scope', () => assert.equal(getExpectedScope('TONG_QLVH', 'CARE_PRINT'), 'CSKH_ALL_SYSTEM'));
test('TONG_QLVH FOLLOWUP_CALL uses system-wide scope', () => assert.equal(getExpectedScope('TONG_QLVH', 'FOLLOWUP_CALL'), 'ALL_SYSTEM'));

test('QLVH_CLUSTER CHECKLIST denied', () => assert.equal(canViewFeature('QLVH_CLUSTER', 'CHECKLIST'), false));
test('QLVH_CLUSTER CARD_ADVISORY uses CSKH cluster scope', () => assert.equal(getExpectedScope('QLVH_CLUSTER', 'CARD_ADVISORY'), 'CSKH_CLUSTER'));
test('QLVH_CLUSTER CARE_PRINT uses CSKH cluster scope', () => assert.equal(getExpectedScope('QLVH_CLUSTER', 'CARE_PRINT'), 'CSKH_CLUSTER'));
test('QLVH_CLUSTER FOLLOWUP_CALL uses cluster-all-calls scope', () => assert.equal(getExpectedScope('QLVH_CLUSTER', 'FOLLOWUP_CALL'), 'CLUSTER_ALL_CALLS'));

test('DOCTOR_LEAD FOLLOWUP_CALL denied', () => assert.equal(canViewFeature('DOCTOR_LEAD', 'FOLLOWUP_CALL'), false));
test('DOCTOR_LEAD allowed features use managed-clinic scope', () => allowed('DOCTOR_LEAD').forEach(x => assert.equal(x.scope, 'DOCTOR_MANAGED_BRANCH')));
test('DOCTOR FOLLOWUP_CALL denied', () => assert.equal(canViewFeature('DOCTOR', 'FOLLOWUP_CALL'), false));
test('DOCTOR allowed features use self-doctor-visits scope', () => allowed('DOCTOR').forEach(x => assert.equal(x.scope, 'SELF_DOCTOR_VISITS')));

test('CSKH CHECKLIST denied', () => assert.equal(canViewFeature('CSKH', 'CHECKLIST'), false));
test('CSKH CARD_ADVISORY uses self-linked-visits scope', () => assert.equal(getExpectedScope('CSKH', 'CARD_ADVISORY'), 'SELF_CSKH_LINKED_VISITS'));
test('CSKH CARE_PRINT uses self-linked-visits scope', () => assert.equal(getExpectedScope('CSKH', 'CARE_PRINT'), 'SELF_CSKH_LINKED_VISITS'));
test('CSKH FOLLOWUP_CALL uses current-branch-all-calls scope', () => assert.equal(getExpectedScope('CSKH', 'FOLLOWUP_CALL'), 'CURRENT_BRANCH_ALL_CALLS'));

test('cluster IDs valid', () => KPI_CLUSTERS.forEach(x => assert.ok(KPI_CLUSTER_IDS.includes(x.id))));
test('cluster IDs unique', () => assert.equal(new Set(KPI_CLUSTERS.map(x => x.id)).size, 16));
test('no cluster O', () => assert.equal(KPI_CLUSTERS.some(x => x.id === 'O'), false));
test('cluster permission codes unique', () => assert.equal(new Set(KPI_CLUSTERS.map(x => x.permissionCode)).size, 16));
test('Cluster A = QHT1013', () => assert.equal(getCluster('A').permissionCode, 'QHT1013'));
test('Cluster Q = QHT1028', () => assert.equal(getCluster('Q').permissionCode, 'QHT1028'));
test('all expected clinic counts match actual clinic arrays', () => KPI_CLUSTERS.forEach(x => assert.equal(x.clinics.length, x.expectedClinicCount)));
test('no empty clinic name', () => KPI_CLUSTERS.flatMap(x => x.clinics).forEach(x => assert.ok(x.trim())));
test('manager display name exists', () => KPI_CLUSTERS.forEach(x => assert.ok(x.managerName.trim())));
test('cluster permission-code mapping is correct', () => KPI_CLUSTER_IDS.forEach((id, i) => assert.equal(getCluster(id).permissionCode, `QHT${1013 + i}`)));

test('deny policy requires uiHidden true', () => KPI_PERMISSION_MATRIX.filter(x => x.access === 'DENY').forEach(x => assert.equal(x.denyPolicy.uiHidden, true)));
test('deny policy requires backendBlocked true', () => KPI_PERMISSION_MATRIX.filter(x => x.access === 'DENY').forEach(x => assert.equal(x.denyPolicy.backendBlocked, true)));
test('helper lookup returns deterministic result', () => assert.equal(getPermissionCell('CEO', 'CHECKLIST'), getPermissionCell('CEO', 'CHECKLIST')));
test('unknown persona rejected', () => assert.throws(() => getPermissionCell('UNKNOWN', 'CHECKLIST'), /Unknown KPI persona/));
test('unknown feature rejected', () => assert.throws(() => getPermissionCell('CEO', 'UNKNOWN'), /Unknown KPI feature/));
test('unknown cluster rejected', () => assert.throws(() => getCluster('O'), /Unknown KPI cluster/));

test('no passwords stored in permission source', () => assert.doesNotMatch(source, /password\s*[:=]/i));
test('no tokens stored in permission source', () => assert.doesNotMatch(source, /(?:bearer|accessToken|refreshToken)\s*[:=]/i));
test('no cookies or storageState stored', () => assert.doesNotMatch(source, /(?:cookie|storageState)\s*[:=]/i));
test('no patient PII introduced', () => assert.doesNotMatch(source, /(?:patientName|phone|cccd)\s*[:=]/i));
test('Doctor Lead model excludes email and phone fields', () => assert.deepEqual(Object.keys(DOCTOR_LEAD_SOURCES.NHI).sort(), ['branchField','doctorField','sourceRef']));
test('no runtime environment mutation', () => assert.doesNotMatch(source, /process\.env\s*[.=]/));
test('no network or MED315 runtime access required', () => assert.doesNotMatch(source, /(?:fetch\s*\(|https?:\/\/|playwright|chromium)/i));

test('PERM-001 requires no QA runtime', () => assert.equal(source.includes('QA runtime'), false));
test('PERM-001 requires no STAGING runtime', () => assert.equal(source.includes('STAGING runtime'), false));
test('PERM-001 requires no PRODUCTION runtime', () => assert.equal(source.includes('PRODUCTION runtime'), false));
test('future permission runtime environment contract is QA only', () => assert.deepEqual(KPI_RUNTIME_ENVIRONMENTS, ['QA']));
test('STAGING excluded from permission runtime environments', () => assert.equal(KPI_RUNTIME_ENVIRONMENTS.includes('STAGING'), false));
test('PRODUCTION excluded from permission runtime environments', () => assert.equal(KPI_RUNTIME_ENVIRONMENTS.includes('PRODUCTION'), false));

function allowedCells() { return KPI_PERMISSION_MATRIX.filter(x => x.access === 'ALLOW'); }

test('model validators pass approved catalogs', () => { validateKpiPermissionModel(); validateKpiClusterCatalog(); });
test('specialty helper returns semantic value', () => assert.equal(getExpectedSpecialty('GD_CM_NHI', 'CHECKLIST'), 'NHI'));
test('levels helper returns summary and detail', () => assert.deepEqual(getExpectedLevels('CEO', 'CARD_ADVISORY'), ['SUMMARY', 'DETAIL']));
test('deny helper returns both enforcement expectations', () => assert.deepEqual(getExpectedDenyPolicy('DOCTOR', 'FOLLOWUP_CALL'), { uiHidden: true, backendBlocked: true }));
