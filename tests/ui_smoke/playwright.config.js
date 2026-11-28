const path = require("path");
const crypto = require("crypto");
const fs = require("fs");
const { defineConfig } = require("@playwright/test");

const localEnvFile = path.resolve(__dirname, ".env");
if (fs.existsSync(localEnvFile)) {
  process.loadEnvFile(localEnvFile);
}

const artifactDir =
  process.env.UI_SMOKE_ARTIFACT_DIR ||
  path.resolve(__dirname, "..", "..", "artifacts", "test-results", "ui-smoke");
const baseUrl =
  process.env.MED315_BASE_URL ||
  process.env.BASE_URL ||
  "https://phongkham-stag.315healthcare.com";
const username =
  process.env.MED315_USERNAME ||
  process.env.MED315_USER ||
  process.env.API_USER ||
  "missing-user";
const company = process.env.MED315_COMPANY || "Công ty Cổ phần Y tế Chấn Văn";
const branch = process.env.MED315_BRANCH || "Lý Thường Kiệt - Nhi Full";
const stateIdentity = [new URL(baseUrl).origin, username, company, branch].join("|");
const stateHash = crypto.createHash("sha256").update(stateIdentity).digest("hex").slice(0, 12);
const stateHost = new URL(baseUrl).hostname.replace(/[^a-z0-9.-]/gi, "-").toLowerCase();
const authStatePath = path.resolve(__dirname, ".auth", `${stateHost}-${stateHash}.json`);
const reporters = [
  ["list"],
  ["json", { outputFile: path.join(artifactDir, "playwright-report.json") }],
  ["junit", { outputFile: path.join(artifactDir, "playwright-junit.xml") }]
];
if (process.env.MED315_CONTROL_PROGRESS_FILE) {
  reporters.push([path.resolve(__dirname, "reporters", "live-progress.cjs"), {
    outputFile: process.env.MED315_CONTROL_PROGRESS_FILE
  }]);
}
if (process.env.MED315_CONTROL_EVIDENCE_FILE) {
  reporters.push([path.resolve(__dirname, "reporters", "run-evidence.cjs"), {
    outputFile: process.env.MED315_CONTROL_EVIDENCE_FILE
  }]);
}
if (process.env.MED315_BATCH_DIR) {
  reporters.push([path.resolve(__dirname, "reporters", "med315-batch.cjs")]);
}

module.exports = defineConfig({
  testDir: __dirname,
  testIgnore: ["**/functional/**", "**/permissions/**"],
  globalSetup: path.resolve(__dirname, "med315", "global-setup.ts"),
  timeout: 60_000,
  retries: 0,
  workers: 1,
  reporter: reporters,
  use: {
    baseURL: baseUrl,
    storageState: authStatePath,
    serviceWorkers: "block",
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
    screenshot: ["PAYMENT_PREVIEW", "FULL_E2E"].includes(process.env.MED315_RECEPTION_MODE) ? "off" : "only-on-failure",
    trace: ["PAYMENT_PREVIEW", "FULL_E2E"].includes(process.env.MED315_RECEPTION_MODE) ? "off" : "retain-on-failure",
    video: "off"
  },
  outputDir: path.join(artifactDir, "test-output")
});
