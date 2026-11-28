import { expect, test as base } from '@playwright/test';
import { loginMed315, med315Config } from './auth';
import { installProductionReadOnlyGuard } from './production-readonly';

type Med315Fixtures = {
  productionReadOnlyGuard: void;
  med315ApiHeaders: Record<string, string>;
};

export const test = base.extend<Med315Fixtures>({
  productionReadOnlyGuard: [async ({ context }, use) => {
    const guard = await installProductionReadOnlyGuard(context, med315Config.baseUrl);
    try {
      await use();
    } finally {
      guard.assertNoBlockedRequests();
    }
  }, { auto: true }],
  med315ApiHeaders: async ({ page }, use) => {
    let resolveHeaders!: (headers: Record<string, string>) => void;
    const headersPromise = new Promise<Record<string, string>>((resolve) => {
      resolveHeaders = resolve;
    });
    const listener = (request: import('@playwright/test').Request) => {
      if (!['xhr', 'fetch'].includes(request.resourceType())) return;
      const observed = request.headers();
      const headers: Record<string, string> = {};
      if (observed.accept) headers.accept = observed.accept;
      if (observed.authorization) headers.authorization = observed.authorization;
      if (observed['x-api-key']) headers['x-api-key'] = observed['x-api-key'];
      if (observed.cookie) headers.cookie = observed.cookie;
      if (Object.keys(headers).length > 0) resolveHeaders(headers);
    };
    page.on('request', listener);
    await loginMed315(page);
    const headers = await Promise.race([
      headersPromise,
      new Promise<never>((_, reject) => setTimeout(
        () => reject(new Error('Authenticated browser request headers were not observed')),
        20_000
      ))
    ]);
    page.off('request', listener);
    await use(headers);
  }
});

export { expect };
