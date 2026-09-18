import { chromium, FullConfig } from '@playwright/test';
import { access, mkdir } from 'node:fs/promises';
import path from 'node:path';
import {
  authenticateMed315,
  loginMed315,
  med315Config,
  validateMed315Credentials
} from './shared/auth';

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
        const existingContext = await browser.newContext({ storageState: statePath });
        try {
          const page = await existingContext.newPage();
          await loginMed315(page);
          return;
        } finally {
          await existingContext.close();
        }
      } catch {
        // Missing, malformed, or expired state is recreated below.
      }
    }

    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await authenticateMed315(page);
      await mkdir(path.dirname(statePath), { recursive: true });
      await context.storageState({ path: statePath });
    } finally {
      await context.close();
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Unable to prepare MED315 authentication state for ${new URL(med315Config.baseUrl).origin}: ${reason}`
    );
  } finally {
    await browser.close();
  }
}

export default globalSetup;
