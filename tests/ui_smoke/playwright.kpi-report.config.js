const path = require('path');
const base = require('./playwright.config.js');

module.exports = {
  ...base,
  testDir: path.resolve(__dirname, 'med315', 'permissions'),
  testMatch: ['kpi-report-permission.spec.ts'],
  testIgnore: [],
  globalSetup: path.resolve(__dirname, 'med315', 'permissions', 'kpi-report-global-setup.ts'),
  use: { ...base.use, navigationTimeout: 60_000 },
  workers: 1
};
