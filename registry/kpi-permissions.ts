export const KPI_RUNTIME_ENVIRONMENTS = ['QA'] as const;
export const KPI_FEATURE_IDS = ['CARD_ADVISORY', 'CARE_PRINT', 'CHECKLIST', 'FOLLOWUP_CALL'] as const;
export const KPI_PERSONA_IDS = ['CEO', 'IT_DIRECTOR', 'GD_CM_NHI', 'GD_CM_SAN', 'TONG_QLVH', 'QLVH_CLUSTER', 'DOCTOR_LEAD', 'DOCTOR', 'CSKH'] as const;
export const KPI_ACCESS_STATES = ['ALLOW', 'DENY'] as const;
export const KPI_LEVELS = ['SUMMARY', 'DETAIL'] as const;
export const KPI_SPECIALTIES = ['ANY', 'NHI', 'SAN'] as const;
export const KPI_SCOPE_IDS = [
  'ALL_SYSTEM_BS_AND_CSKH', 'ALL_SYSTEM', 'DOCTOR_SPECIALTY_NHI', 'DOCTOR_SPECIALTY_SAN',
  'CSKH_ALL_SYSTEM', 'CSKH_CLUSTER', 'CLUSTER_ALL_CALLS', 'DOCTOR_MANAGED_BRANCH',
  'SELF_DOCTOR_VISITS', 'SELF_CSKH_LINKED_VISITS', 'CURRENT_BRANCH_ALL_CALLS', 'NONE'
] as const;

export type KpiFeatureId = typeof KPI_FEATURE_IDS[number];
export type KpiPersonaId = typeof KPI_PERSONA_IDS[number];
export type KpiAccessState = typeof KPI_ACCESS_STATES[number];
export type KpiLevel = typeof KPI_LEVELS[number];
export type KpiSpecialty = typeof KPI_SPECIALTIES[number];
export type KpiScopeId = typeof KPI_SCOPE_IDS[number];

export interface KpiFeatureDefinition {
  id: KpiFeatureId;
  name: string;
  displayOrder: number;
  permissionCode: `QHT${number}`;
}

export interface KpiPersonaDefinition {
  id: KpiPersonaId;
  name: string;
  rolePermissionCode: `QHT${number}`;
}

export interface KpiPermissionCell {
  persona: KpiPersonaId;
  feature: KpiFeatureId;
  access: KpiAccessState;
  scope: KpiScopeId;
  specialty: KpiSpecialty;
  levels: readonly KpiLevel[];
  denyPolicy: { readonly uiHidden: boolean; readonly backendBlocked: boolean };
}

export interface DoctorLeadAssignment {
  specialty: Extract<KpiSpecialty, 'NHI' | 'SAN'>;
  branchKey: string;
  doctorAlias: string;
  sourceRef: string;
  active: boolean;
}

export const DOCTOR_LEAD_SOURCES = Object.freeze({
  NHI: Object.freeze({ sourceRef: 'BS Full Đông Nam Bộ.xlsx', branchField: 'Chi Nhánh', doctorField: 'Họ và tên' }),
  SAN: Object.freeze({ sourceRef: 'Danh sách BS trưởng.xlsx', branchField: 'Địa Chỉ PK', doctorField: 'BS phụ trách chuyên môn', requiresSnapshotSelection: true })
});

export const KPI_FEATURES: readonly KpiFeatureDefinition[] = Object.freeze([
  Object.freeze({ id: 'CARD_ADVISORY', name: 'Đề nghị / Tư vấn thẻ', displayOrder: 1, permissionCode: 'QHT1002' }),
  Object.freeze({ id: 'CARE_PRINT', name: 'In phiếu CS/KN', displayOrder: 2, permissionCode: 'QHT1001' }),
  Object.freeze({ id: 'CHECKLIST', name: '% thực hiện dịch vụ Checklist', displayOrder: 3, permissionCode: 'QHT1003' }),
  Object.freeze({ id: 'FOLLOWUP_CALL', name: '% Call CSKH tái khám', displayOrder: 4, permissionCode: 'QHT1004' })
]);

export const KPI_PERSONAS: readonly KpiPersonaDefinition[] = Object.freeze([
  Object.freeze({ id: 'CEO', name: 'CEO', rolePermissionCode: 'QHT1005' }),
  Object.freeze({ id: 'IT_DIRECTOR', name: 'IT Director', rolePermissionCode: 'QHT1005' }),
  Object.freeze({ id: 'GD_CM_NHI', name: 'Giám đốc chuyên môn Nhi', rolePermissionCode: 'QHT1006' }),
  Object.freeze({ id: 'GD_CM_SAN', name: 'Giám đốc chuyên môn Sản', rolePermissionCode: 'QHT1007' }),
  Object.freeze({ id: 'TONG_QLVH', name: 'Tổng Quản lý vận hành', rolePermissionCode: 'QHT1008' }),
  Object.freeze({ id: 'QLVH_CLUSTER', name: 'Quản lý vận hành Cụm', rolePermissionCode: 'QHT1009' }),
  Object.freeze({ id: 'DOCTOR_LEAD', name: 'Bác sĩ trưởng', rolePermissionCode: 'QHT1010' }),
  Object.freeze({ id: 'DOCTOR', name: 'Bác sĩ', rolePermissionCode: 'QHT1011' }),
  Object.freeze({ id: 'CSKH', name: 'CSKH / Lễ tân', rolePermissionCode: 'QHT1012' })
]);

const allow = (persona: KpiPersonaId, feature: KpiFeatureId, scope: Exclude<KpiScopeId, 'NONE'>, specialty: KpiSpecialty = 'ANY'): KpiPermissionCell =>
  Object.freeze({ persona, feature, access: 'ALLOW', scope, specialty, levels: Object.freeze(['SUMMARY', 'DETAIL'] as const), denyPolicy: Object.freeze({ uiHidden: false, backendBlocked: false }) });
const deny = (persona: KpiPersonaId, feature: KpiFeatureId): KpiPermissionCell =>
  Object.freeze({ persona, feature, access: 'DENY', scope: 'NONE', specialty: 'ANY', levels: Object.freeze([]), denyPolicy: Object.freeze({ uiHidden: true, backendBlocked: true }) });

export const KPI_PERMISSION_MATRIX: readonly KpiPermissionCell[] = Object.freeze([
  allow('CEO', 'CARD_ADVISORY', 'ALL_SYSTEM_BS_AND_CSKH'),
  allow('CEO', 'CARE_PRINT', 'ALL_SYSTEM_BS_AND_CSKH'),
  allow('CEO', 'CHECKLIST', 'ALL_SYSTEM'),
  allow('CEO', 'FOLLOWUP_CALL', 'ALL_SYSTEM'),

  allow('IT_DIRECTOR', 'CARD_ADVISORY', 'ALL_SYSTEM_BS_AND_CSKH'),
  allow('IT_DIRECTOR', 'CARE_PRINT', 'ALL_SYSTEM_BS_AND_CSKH'),
  allow('IT_DIRECTOR', 'CHECKLIST', 'ALL_SYSTEM'),
  allow('IT_DIRECTOR', 'FOLLOWUP_CALL', 'ALL_SYSTEM'),

  allow('GD_CM_NHI', 'CARD_ADVISORY', 'DOCTOR_SPECIALTY_NHI', 'NHI'),
  allow('GD_CM_NHI', 'CARE_PRINT', 'DOCTOR_SPECIALTY_NHI', 'NHI'),
  allow('GD_CM_NHI', 'CHECKLIST', 'DOCTOR_SPECIALTY_NHI', 'NHI'),
  deny('GD_CM_NHI', 'FOLLOWUP_CALL'),

  allow('GD_CM_SAN', 'CARD_ADVISORY', 'DOCTOR_SPECIALTY_SAN', 'SAN'),
  allow('GD_CM_SAN', 'CARE_PRINT', 'DOCTOR_SPECIALTY_SAN', 'SAN'),
  allow('GD_CM_SAN', 'CHECKLIST', 'DOCTOR_SPECIALTY_SAN', 'SAN'),
  deny('GD_CM_SAN', 'FOLLOWUP_CALL'),

  allow('TONG_QLVH', 'CARD_ADVISORY', 'CSKH_ALL_SYSTEM'),
  allow('TONG_QLVH', 'CARE_PRINT', 'CSKH_ALL_SYSTEM'),
  deny('TONG_QLVH', 'CHECKLIST'),
  allow('TONG_QLVH', 'FOLLOWUP_CALL', 'ALL_SYSTEM'),

  allow('QLVH_CLUSTER', 'CARD_ADVISORY', 'CSKH_CLUSTER'),
  allow('QLVH_CLUSTER', 'CARE_PRINT', 'CSKH_CLUSTER'),
  deny('QLVH_CLUSTER', 'CHECKLIST'),
  allow('QLVH_CLUSTER', 'FOLLOWUP_CALL', 'CLUSTER_ALL_CALLS'),

  allow('DOCTOR_LEAD', 'CARD_ADVISORY', 'DOCTOR_MANAGED_BRANCH'),
  allow('DOCTOR_LEAD', 'CARE_PRINT', 'DOCTOR_MANAGED_BRANCH'),
  allow('DOCTOR_LEAD', 'CHECKLIST', 'DOCTOR_MANAGED_BRANCH'),
  deny('DOCTOR_LEAD', 'FOLLOWUP_CALL'),

  allow('DOCTOR', 'CARD_ADVISORY', 'SELF_DOCTOR_VISITS'),
  allow('DOCTOR', 'CARE_PRINT', 'SELF_DOCTOR_VISITS'),
  allow('DOCTOR', 'CHECKLIST', 'SELF_DOCTOR_VISITS'),
  deny('DOCTOR', 'FOLLOWUP_CALL'),

  allow('CSKH', 'CARD_ADVISORY', 'SELF_CSKH_LINKED_VISITS'),
  allow('CSKH', 'CARE_PRINT', 'SELF_CSKH_LINKED_VISITS'),
  deny('CSKH', 'CHECKLIST'),
  allow('CSKH', 'FOLLOWUP_CALL', 'CURRENT_BRANCH_ALL_CALLS')
]);

function requirePersona(persona: string): asserts persona is KpiPersonaId {
  if (!(KPI_PERSONA_IDS as readonly string[]).includes(persona)) throw new Error(`Unknown KPI persona: ${persona}`);
}
function requireFeature(feature: string): asserts feature is KpiFeatureId {
  if (!(KPI_FEATURE_IDS as readonly string[]).includes(feature)) throw new Error(`Unknown KPI feature: ${feature}`);
}

export function getPermissionCell(persona: string, feature: string): KpiPermissionCell {
  requirePersona(persona); requireFeature(feature);
  const cell = KPI_PERMISSION_MATRIX.find(item => item.persona === persona && item.feature === feature);
  if (!cell) throw new Error(`Missing KPI permission cell: ${persona}/${feature}`);
  return cell;
}
export function canViewFeature(persona: string, feature: string): boolean { return getPermissionCell(persona, feature).access === 'ALLOW'; }
export function getExpectedScope(persona: string, feature: string): KpiScopeId { return getPermissionCell(persona, feature).scope; }
export function getExpectedSpecialty(persona: string, feature: string): KpiSpecialty { return getPermissionCell(persona, feature).specialty; }
export function getExpectedLevels(persona: string, feature: string): readonly KpiLevel[] { return getPermissionCell(persona, feature).levels; }
export function getExpectedDenyPolicy(persona: string, feature: string): KpiPermissionCell['denyPolicy'] { return getPermissionCell(persona, feature).denyPolicy; }

export function validateKpiPermissionModel(): void {
  if (KPI_FEATURES.length !== 4 || KPI_PERSONAS.length !== 9 || KPI_PERMISSION_MATRIX.length !== 36) throw new Error('KPI catalog dimensions are invalid.');
  const keys = new Set<string>();
  for (const cell of KPI_PERMISSION_MATRIX) {
    const key = `${cell.persona}/${cell.feature}`;
    if (keys.has(key)) throw new Error(`Duplicate KPI permission cell: ${key}`);
    keys.add(key);
    if (cell.access === 'DENY' && (cell.scope !== 'NONE' || cell.levels.length || !cell.denyPolicy.uiHidden || !cell.denyPolicy.backendBlocked)) throw new Error(`Invalid deny cell: ${key}`);
    if (cell.access === 'ALLOW' && (cell.scope === 'NONE' || !cell.levels.includes('SUMMARY') || !cell.levels.includes('DETAIL'))) throw new Error(`Invalid allow cell: ${key}`);
  }
  for (const persona of KPI_PERSONA_IDS) for (const feature of KPI_FEATURE_IDS) if (!keys.has(`${persona}/${feature}`)) throw new Error(`Missing KPI permission cell: ${persona}/${feature}`);
}

validateKpiPermissionModel();
