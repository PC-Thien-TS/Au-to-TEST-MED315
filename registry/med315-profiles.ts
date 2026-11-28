import type { TestEnvironment } from './med315-test-registry.ts';
import type { KpiPersonaId } from './kpi-permissions.ts';

export interface Med315ProfileDefinition {
  id: string;
  name: string;
  roles: readonly string[];
  environments: readonly TestEnvironment[];
  credentialRefs: {
    username: readonly string[];
    password: readonly string[];
    company: readonly string[];
  };
  status: 'ACTIVE' | 'DISABLED';
  personaId?: KpiPersonaId;
}

const permissionProfile = (id: string, name: string, personaId: KpiPersonaId): Med315ProfileDefinition => Object.freeze({
  id,
  name,
  roles: Object.freeze([personaId]),
  environments: Object.freeze(['QA'] as const),
  credentialRefs: Object.freeze({
    username: Object.freeze([`MED315_QA_${id}_USERNAME`]),
    password: Object.freeze([`MED315_QA_${id}_PASSWORD`]),
    company: Object.freeze([`MED315_QA_${id}_COMPANY`, 'MED315_COMPANY'])
  }),
  status: 'ACTIVE',
  personaId
});

const profiles: readonly Med315ProfileDefinition[] = Object.freeze([Object.freeze({
  id: 'DEFAULT',
  name: 'Default Smoke Account',
  roles: Object.freeze(['MED315_USER']),
  environments: Object.freeze(['QA', 'STAGING', 'PRODUCTION'] as const),
  credentialRefs: Object.freeze({
    username: Object.freeze(['MED315_USERNAME', 'MED315_USER', 'API_USER']),
    password: Object.freeze(['MED315_PASSWORD', 'MED315_PASS', 'API_PASS']),
    company: Object.freeze(['MED315_COMPANY'])
  }),
  status: 'ACTIVE'
}),
permissionProfile('PERM_CEO', 'KPI Permission — CEO', 'CEO'),
permissionProfile('PERM_IT_DIRECTOR', 'KPI Permission — IT Director', 'IT_DIRECTOR'),
permissionProfile('PERM_GD_CM_NHI', 'KPI Permission — GĐ Chuyên môn Nhi', 'GD_CM_NHI'),
permissionProfile('PERM_GD_CM_SAN', 'KPI Permission — GĐ Chuyên môn Sản', 'GD_CM_SAN'),
permissionProfile('PERM_TONG_QLVH', 'KPI Permission — Tổng QLVH', 'TONG_QLVH'),
permissionProfile('PERM_QLVH_CLUSTER_A', 'KPI Permission — QLVH Cụm A', 'QLVH_CLUSTER'),
permissionProfile('PERM_DOCTOR_LEAD', 'KPI Permission — Bác sĩ trưởng', 'DOCTOR_LEAD'),
permissionProfile('PERM_DOCTOR', 'KPI Permission — Bác sĩ', 'DOCTOR'),
permissionProfile('PERM_CSKH', 'KPI Permission — CSKH', 'CSKH')
]);

export function validateProfileCatalog(definitions: readonly Med315ProfileDefinition[]): void {
  const ids = new Set<string>();
  for (const profile of definitions) {
    if (!profile.id || ids.has(profile.id)) throw new Error(`Invalid or duplicate profile ID: ${profile.id}`);
    ids.add(profile.id);
    if (!profile.roles.length || !profile.environments.length) throw new Error(`Profile '${profile.id}' requires roles and environments.`);
    if (!['ACTIVE', 'DISABLED'].includes(profile.status)) throw new Error(`Profile '${profile.id}' has an invalid status.`);
  }
}

validateProfileCatalog(profiles);
export function getAllProfiles(): readonly Med315ProfileDefinition[] { return profiles; }
export function getProfileById(id: string): Med315ProfileDefinition | undefined { return profiles.find(profile => profile.id === id); }
export function isProfileConfigured(profile: Med315ProfileDefinition, environment: Record<string, string | undefined>): boolean {
  const configured = (refs: readonly string[]) => refs.some(ref => Boolean(environment[ref]?.trim()));
  return configured(profile.credentialRefs.username) && configured(profile.credentialRefs.password) && (!profile.personaId || Boolean(environment.MED315_QA_KPI_DASHBOARD_PATH?.trim()));
}
