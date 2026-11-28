import { KPI_FEATURES, KPI_FEATURE_IDS, KPI_PERMISSION_MATRIX, KPI_PERSONA_IDS, type KpiAccessState, type KpiFeatureId, type KpiPersonaId } from './kpi-permissions.ts';

export const MED315_QA_ORIGIN = 'https://devmeta.315healthcare.com';
export const KPI_PERMISSION_PROFILE_IDS = ['PERM_CEO','PERM_IT_DIRECTOR','PERM_GD_CM_NHI','PERM_GD_CM_SAN','PERM_TONG_QLVH','PERM_QLVH_CLUSTER_A','PERM_DOCTOR_LEAD','PERM_DOCTOR','PERM_CSKH'] as const;
export type BackendProbeResult = 'PASS' | 'FAIL' | 'NOT_PROBED_SAFE_ENDPOINT_UNKNOWN';

export interface KpiFeatureRuntimeContract {
  featureId: KpiFeatureId;
  accessibleName: string;
  deepLink: null;
  backendEndpoint: null;
  endpointClassification: 'UNKNOWN';
}

export const KPI_FEATURE_RUNTIME: Readonly<Record<KpiFeatureId, KpiFeatureRuntimeContract>> = Object.freeze(Object.fromEntries(
  KPI_FEATURES.map(feature => [feature.id, Object.freeze({ featureId: feature.id, accessibleName: feature.name, deepLink: null, backendEndpoint: null, endpointClassification: 'UNKNOWN' })])
) as Record<KpiFeatureId, KpiFeatureRuntimeContract>);

export interface KpiAccessCase { personaId: KpiPersonaId; featureId: KpiFeatureId; expected: KpiAccessState; }
export function generateKpiAccessCases(): readonly KpiAccessCase[] {
  return KPI_PERMISSION_MATRIX.map(({ persona, feature, access }) => Object.freeze({ personaId: persona, featureId: feature, expected: access }));
}

export function assertQaPermissionRuntime(environment: string, baseUrl: string): void {
  if (environment !== 'QA') throw new Error('KPI permission runtime is restricted to QA.');
  let url: URL; try { url = new URL(baseUrl); } catch { throw new Error('KPI permission runtime requires the approved QA URL.'); }
  if (url.origin !== MED315_QA_ORIGIN) throw new Error('KPI permission runtime requires the approved QA origin.');
}

export function assertPermissionPersona(value: string): asserts value is KpiPersonaId {
  if (!(KPI_PERSONA_IDS as readonly string[]).includes(value)) throw new Error('Unknown KPI permission persona.');
}

export function evaluateDeniedBackendProbe(input: { performed: boolean; status?: number; protectedDataReturned?: boolean; explicitDenied?: boolean }): BackendProbeResult {
  if (!input.performed) return 'NOT_PROBED_SAFE_ENDPOINT_UNKNOWN';
  if (input.status === 200 && input.protectedDataReturned) return 'FAIL';
  return input.explicitDenied || input.status === 401 || input.status === 403 || (input.status === 200 && input.protectedDataReturned === false) ? 'PASS' : 'FAIL';
}

export function validateKpiRuntimeContract(): void {
  if (Object.keys(KPI_FEATURE_RUNTIME).length !== 4 || KPI_FEATURE_IDS.some(id => !KPI_FEATURE_RUNTIME[id])) throw new Error('KPI feature runtime catalog is incomplete.');
  if (generateKpiAccessCases().length !== 36) throw new Error('KPI access case generation is incomplete.');
}
validateKpiRuntimeContract();
