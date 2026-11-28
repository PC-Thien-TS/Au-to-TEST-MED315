import type { FullConfig } from '@playwright/test';
import med315GlobalSetup from '../global-setup';
import { assertPermissionPersona, assertQaPermissionRuntime } from '../../../../registry/kpi-permission-runtime';

export default async function permissionGlobalSetup(config: FullConfig): Promise<void> {
  const environment = process.env.MED315_RUN_ENVIRONMENT ?? '';
  const baseUrl = process.env.MED315_BASE_URL ?? '';
  const persona = process.env.MED315_PERMISSION_PERSONA ?? '';
  assertQaPermissionRuntime(environment, baseUrl);
  assertPermissionPersona(persona);
  if (!process.env.MED315_QA_KPI_DASHBOARD_PATH?.trim()) throw new Error('MED315_QA_KPI_DASHBOARD_PATH is required for QA permission runtime.');
  await med315GlobalSetup(config);
}
