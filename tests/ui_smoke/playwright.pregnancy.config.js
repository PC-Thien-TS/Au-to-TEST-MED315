const base = require("./playwright.config");

module.exports = {
  ...base,
  testDir: __dirname,
  testMatch: ["**/functional/*.spec.ts"],
  testIgnore: []
};
