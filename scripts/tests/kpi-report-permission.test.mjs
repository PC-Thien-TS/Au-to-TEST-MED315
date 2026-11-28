import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CLUSTER_A_APPLICATION_BRANCHES, KPI_REPORT_MENU, KPI_REPORT_PROFILE_BY_PERSONA, assertKpiReportQaRuntime, generateKpiReportTabCases, isApprovedClusterABranch } from '../../registry/kpi-report-permission.ts';

test('dedicated report menu contract is exact', () => assert.deepEqual(KPI_REPORT_MENU, { parent: 'Báo cáo', item: 'Báo cáo hiệu suất làm việc' }));
test('all nine personas map to dedicated profiles', () => assert.equal(new Set(Object.values(KPI_REPORT_PROFILE_BY_PERSONA)).size, 9));
test('tab matrix contains 36 semantic cases', () => { const cases=generateKpiReportTabCases(); assert.equal(cases.length,36); assert.equal(cases.some(x=>/^TAB\d/.test(x.featureId)),false); });
test('feature permission codes are exact', () => assert.deepEqual(Object.fromEntries(generateKpiReportTabCases().slice(0,4).map(x=>[x.featureId,x.permissionCode])), { CARD_ADVISORY:'QHT1002', CARE_PRINT:'QHT1001', CHECKLIST:'QHT1003', FOLLOWUP_CALL:'QHT1004' }));
test('QA guard accepts only exact approved origin', () => { assert.doesNotThrow(()=>assertKpiReportQaRuntime('QA','https://devmeta.315healthcare.com')); assert.throws(()=>assertKpiReportQaRuntime('STAGING','https://devmeta.315healthcare.com')); assert.throws(()=>assertKpiReportQaRuntime('QA','https://phongkham.315healthcare.com')); });
test('Cluster A branch guard rejects current outside-cluster branch', () => { assert.equal(isApprovedClusterABranch('Lý Thường Kiệt - Nhi Full'),true); assert.equal(isApprovedClusterABranch('Huỳnh Tấn Phát - Sản Part'),false); assert.equal(CLUSTER_A_APPLICATION_BRANCHES.length,9); });
test('runner does not put credential values in command arguments', async () => { const source=await readFile('scripts/run_med315_kpi_permission_report.mjs','utf8'); assert.match(source,/resolveExecutionContext/); assert.doesNotMatch(source,/--username|--password|Authorization|Cookie/); });
test('suite does not invent backend or export endpoint', async () => { const source=await readFile('tests/ui_smoke/med315/permissions/kpi-report-permission.spec.ts','utf8'); assert.doesNotMatch(source,/\/api\//); assert.match(source,/TEST_DATA_OR_ENDPOINT_CONTRACT_NOT_CONFIRMED/); });
test('fresh auth is isolated to the dedicated permission state', async () => { const setup=await readFile('tests/ui_smoke/med315/permissions/kpi-report-global-setup.ts','utf8'); const runner=await readFile('scripts/run_med315_kpi_permission_report.mjs','utf8'); assert.match(setup,/MED315_PERMISSION_FORCE_FRESH_AUTH/); assert.match(setup,/rm\(statePath, \{ force: true \}\)/); assert.match(runner,/MED315_PERMISSION_FORCE_FRESH_AUTH/); });
