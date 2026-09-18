import { expect, test as base } from '@playwright/test';
import { med315Config } from './auth';
import { installProductionReadOnlyGuard } from './production-readonly';

type Med315Fixtures = {
  productionReadOnlyGuard: void;
};

export const test = base.extend<Med315Fixtures>({
  productionReadOnlyGuard: [async ({ context }, use) => {
    const guard = await installProductionReadOnlyGuard(context, med315Config.baseUrl);
    try {
      await use();
    } finally {
      guard.assertNoBlockedRequests();
    }
  }, { auto: true }]
});

export { expect };
