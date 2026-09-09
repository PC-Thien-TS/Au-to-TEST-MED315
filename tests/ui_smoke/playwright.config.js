const path = require("path");
const { defineConfig } = require("@playwright/test");

const artifactDir =
  process.env.UI_SMOKE_ARTIFACT_DIR ||
  path.resolve(__dirname, "..", "..", "artifacts", "test-results", "ui-smoke");

module.exports = defineConfig({
  testDir: __dirname,
  timeout: 60_000,
  retries: 0,
  workers: 1,
  reporter: [
    ["list"],
    ["json", { outputFile: path.join(artifactDir, "playwright-report.json") }],
    ["junit", { outputFile: path.join(artifactDir, "playwright-junit.xml") }]
  ],
  use: {
    baseURL: process.env.BASE_URL,
    headless: true,
    channel: process.env.MED315_USE_CHROME === "1" ? "chrome" : undefined,
    viewport: null,
    launchOptions: {
      args: [
        '--start-maximized',
        '--unsafely-treat-insecure-origin-as-secure=https://devmeta.315healthcare.com,https://phongkham-stag.315healthcare.com',
        '--disable-features=BlockInsecurePrivateNetworkRequests'
      ]
    },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    video: "off"
  },
  outputDir: path.join(artifactDir, "test-output")
});
