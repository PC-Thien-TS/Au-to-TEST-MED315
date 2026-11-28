import { chromium, FullConfig } from '@playwright/test';
import { access, mkdir } from 'node:fs/promises';
import path from 'node:path';
import {
  authenticateMed315,
  loginMed315,
  med315Config,
  validateMed315Credentials
} from './shared/auth';
import {
  installProductionReadOnlyGuard,
  isProductionReadOnlyGuardError
} from './shared/production-readonly';

async function fileExists(filePath: string): Promise<boolean> {
  return access(filePath).then(() => true).catch(() => false);
}

function storageStatePath(config: FullConfig): string {
  const configuredState = config.projects[0]?.use.storageState;
  if (typeof configuredState !== 'string') {
    throw new Error('Playwright storageState path is not configured for MED315.');
  }
  return configuredState;
}

async function globalSetup(config: FullConfig): Promise<void> {
  // Keep direct Playwright execution fail-fast too. Playwright does not run
  // global setup for --list, so discovery remains available without secrets.
  validateMed315Credentials();
  const statePath = storageStatePath(config);
  const browser = await chromium.launch({
    headless: true,
    channel: process.env.MED315_USE_CHROME === '1' ? 'chrome' : undefined,
    args: [
      '--start-maximized',
      '--unsafely-treat-insecure-origin-as-secure=https://devmeta.315healthcare.com,https://phongkham-stag.315healthcare.com',
      '--disable-features=BlockInsecurePrivateNetworkRequests'
    ]
  });

  try {
    if (await fileExists(statePath)) {
      try {
        const existingContext = await browser.newContext({
          storageState: statePath,
          serviceWorkers: 'block'
        });
        try {
          const guard = await installProductionReadOnlyGuard(existingContext, med315Config.baseUrl);
          const page = await existingContext.newPage();
          await loginMed315(page);
          guard.assertNoBlockedRequests();
          return;
        } finally {
          await existingContext.close();
        }
      } catch (error) {
        if (isProductionReadOnlyGuardError(error)) {
          throw error;
        }
        if (error instanceof Error &&
            (error.message.includes('BLOCKED_ENVIRONMENT:') || error.message.includes('BLOCKED_AUTHORIZATION:'))) {
          throw error;
        }
        // Invalid or expired state is recreated below; transient frontend failure is not auth failure.
      }
    }

    const context = await browser.newContext({ serviceWorkers: 'block' });
    try {
      const guard = await installProductionReadOnlyGuard(context, med315Config.baseUrl);
      const page = await context.newPage();
      await authenticateMed315(page);
      guard.assertNoBlockedRequests();
      await mkdir(path.dirname(statePath), { recursive: true });
      await context.storageState({ path: statePath });
    } finally {
      await context.close();
    }
  } catch (error) {
    if (isProductionReadOnlyGuardError(error)) {
      throw error;
    }
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Unable to prepare MED315 authentication state for ${new URL(med315Config.baseUrl).origin}: ${reason}`
    );
  } finally {
    await browser.close();
  }
}

export default globalSetup;
