const path = require('path');
const base = require('./playwright.config.js');
module.exports = {
  ...base,
  testDir: path.resolve(__dirname, 'med315', 'permissions'),
  testIgnore: [],
  globalSetup: path.resolve(__dirname, 'med315', 'permissions', 'global-setup.ts'),
  workers: 1
};
