import type { FullConfig } from '@playwright/test';
import { chromium } from '@playwright/test';
import { access, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { assertKpiReportQaRuntime, isApprovedClusterABranch } from '../../../../registry/kpi-report-permission';
import { authenticateMed315, loginMed315, validateMed315Credentials } from '../shared/auth';

const exists = (filePath: string) => access(filePath).then(() => true).catch(() => false);

export default async function kpiReportGlobalSetup(config: FullConfig): Promise<void> {
  const environment = process.env.MED315_RUN_ENVIRONMENT ?? '';
  const baseUrl = process.env.MED315_BASE_URL ?? '';
  const persona = process.env.MED315_PERMISSION_PERSONA ?? '';
  const branch = process.env.MED315_BRANCH ?? '';
  assertKpiReportQaRuntime(environment, baseUrl);
  if (persona === 'QLVH_CLUSTER' && !isApprovedClusterABranch(branch)) throw new Error('BLOCKED_BRANCH_CONFIGURATION');
  validateMed315Credentials();
  const statePath = config.projects[0]?.use.storageState;
  if (typeof statePath !== 'string') throw new Error('Permission report storageState path is not configured.');
  const forceFreshAuth = process.env.MED315_PERMISSION_FORCE_FRESH_AUTH === 'true';
  if (forceFreshAuth) await rm(statePath, { force: true });
  const browser = await chromium.launch({
    headless: true,
    args: ['--unsafely-treat-insecure-origin-as-secure=https://devmeta.315healthcare.com', '--disable-features=BlockInsecurePrivateNetworkRequests']
  });
  try {
    if (!forceFreshAuth && await exists(statePath)) {
      const existing = await browser.newContext({ storageState: statePath, serviceWorkers: 'block' });
      try {
        const page = await existing.newPage();
        page.setDefaultNavigationTimeout(60_000);
        await loginMed315(page);
        return;
      } catch {
        // Recreate an expired or invalid profile/branch-specific state below.
      } finally { await existing.close(); }
    }
    const context = await browser.newContext({ serviceWorkers: 'block' });
    try {
      const page = await context.newPage();
      page.setDefaultNavigationTimeout(60_000);
      await authenticateMed315(page);
      await mkdir(path.dirname(statePath), { recursive: true });
      await context.storageState({ path: statePath });
    } finally { await context.close(); }
  } finally { await browser.close(); }
}
