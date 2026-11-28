import { KPI_FEATURE_RUNTIME } from './kpi-permission-runtime.ts';
import { KPI_FEATURE_IDS, KPI_PERSONAS, getPermissionCell, type KpiFeatureId, type KpiPersonaId } from './kpi-permissions.ts';

export const KPI_REPORT_SUITE_ID = 'KPI-PERMISSION-REPORT';
export const KPI_REPORT_MENU = Object.freeze({ parent: 'Báo cáo', item: 'Báo cáo hiệu suất làm việc' });
export const KPI_REPORT_RESULTS = ['PASS', 'FAIL', 'BLOCKED', 'NOT_APPLICABLE'] as const;
export type KpiReportResult = typeof KPI_REPORT_RESULTS[number];

export const KPI_REPORT_PROFILE_BY_PERSONA: Readonly<Record<KpiPersonaId, string>> = Object.freeze({
  CEO: 'PERM_CEO',
  IT_DIRECTOR: 'PERM_IT_DIRECTOR',
  GD_CM_NHI: 'PERM_GD_CM_NHI',
  GD_CM_SAN: 'PERM_GD_CM_SAN',
  TONG_QLVH: 'PERM_TONG_QLVH',
  QLVH_CLUSTER: 'PERM_QLVH_CLUSTER_A',
  DOCTOR_LEAD: 'PERM_DOCTOR_LEAD',
  DOCTOR: 'PERM_DOCTOR',
  CSKH: 'PERM_CSKH'
});

export const CLUSTER_A_APPLICATION_BRANCHES = Object.freeze([
  'Lý Thường Kiệt - Nhi Full',
  'Đặng Thúc Vịnh - Nhi Full',
  'Lê Thị Hà - Nhi Full',
  'Lê Văn Khương - Nhi Full',
  'Dương Công Khi - Nhi Full',
  'Lê Trọng Tấn - Nhi Full',
  '759 Nguyễn Ảnh Thủ - Nhi Full',
  'Lê Văn Khương - Sản Part',
  'Lê Thị Hà - Sản Full'
] as const);

export interface KpiReportCase {
  personaId: KpiPersonaId;
  profileId: string;
  featureId: KpiFeatureId;
  permissionCode: string;
  expected: 'ALLOW' | 'DENY';
  accessibleName: string;
}

export function generateKpiReportTabCases(): readonly KpiReportCase[] {
  return KPI_PERSONAS.flatMap(persona => KPI_FEATURE_IDS.map(featureId => Object.freeze({
    personaId: persona.id,
    profileId: KPI_REPORT_PROFILE_BY_PERSONA[persona.id],
    featureId,
    permissionCode: KPI_FEATURE_RUNTIME[featureId].featureId === featureId
      ? ({ CARD_ADVISORY: 'QHT1002', CARE_PRINT: 'QHT1001', CHECKLIST: 'QHT1003', FOLLOWUP_CALL: 'QHT1004' } as const)[featureId]
      : '',
    expected: getPermissionCell(persona.id, featureId).access,
    accessibleName: KPI_FEATURE_RUNTIME[featureId].accessibleName
  })));
}

export function isApprovedClusterABranch(value: string): boolean {
  const normalized = value.trim().normalize('NFC');
  return CLUSTER_A_APPLICATION_BRANCHES.some(branch => branch.normalize('NFC') === normalized);
}

export function assertKpiReportQaRuntime(environment: string, baseUrl: string): void {
  const url = new URL(baseUrl);
  if (environment !== 'QA' || url.origin !== 'https://devmeta.315healthcare.com') {
    throw new Error('KPI permission report suite is restricted to the approved QA origin.');
  }
}

export function validateKpiReportContract(): void {
  if (generateKpiReportTabCases().length !== 36) throw new Error('KPI report tab matrix must contain 36 cases.');
  if (new Set(Object.values(KPI_REPORT_PROFILE_BY_PERSONA)).size !== 9) throw new Error('Each KPI persona requires a dedicated profile.');
}

validateKpiReportContract();
