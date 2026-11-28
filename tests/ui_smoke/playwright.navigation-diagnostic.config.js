const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: __dirname,
  testMatch: '**/med315/reception/navigation-diagnostic.spec.ts',
  timeout: 45_000,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: {
    headless: false,
    trace: 'retain-on-failure',
    screenshot: 'off',
    serviceWorkers: 'block'
  },
  outputDir: '../../artifacts/navigation-diagnostic'
});
