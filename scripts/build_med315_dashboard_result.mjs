import { randomBytes } from "node:crypto";
import { readFile, writeFile, mkdir, unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const HISTORY_RETENTION = 30;

const moduleNames = {
  "01-login.spec.ts": "Login", "02-system.spec.ts": "System",
  "03-customer-reception.spec.ts": "Reception", "04-cashier.spec.ts": "Cashier",
  "05-clinic.spec.ts": "Clinic", "06-warehouse.spec.ts": "Warehouse",
  "07-clinical-services.spec.ts": "ClinicalServices", "08-pharmacy.spec.ts": "Pharmacy",
  "09-vaccine.spec.ts": "Vaccine", "10-lookup.spec.ts": "Lookup",
  "11-reports.spec.ts": "Reports", "12-master-data.spec.ts": "MasterData",
  "13-sms-zns.spec.ts": "SmsZns", "14-other.spec.ts": "Other"
};

function walk(suites) {
  const specs = [];
  for (const suite of suites || []) {
    specs.push(...(suite.specs || []), ...walk(suite.suites || []));
  }
  return specs;
}

function statusOf(spec, result) {
  const testStatus = spec.tests?.[0]?.status;
  if (result.status === "skipped" || testStatus === "skipped") return "skipped";
  if (result.status === "failed" || result.status === "timedOut" || testStatus === "unexpected") return "failed";
  return "passed";
}

function moduleOf(fileName) {
  return moduleNames[path.basename(fileName || "")] || "Other";
}

function slug(value) {
  return String(value || "unknown").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "unknown";
}

function sanitizeText(value) {
  let output = String(value || "");
  for (const name of ["MED315_USERNAME", "MED315_USER", "API_USER", "MED315_PASSWORD", "MED315_PASS", "API_PASS"]) {
    const secret = process.env[name];
    if (secret && secret.length >= 3) output = output.split(secret).join("[REDACTED]");
  }
  return output
    .replace(/(authorization|cookie)\s*[:=]\s*[^\r\n]+/gi, "$1: [REDACTED]")
    .replace(/([?&](?:token|access_token|password|passwd|pwd)=)[^&#\s]+/gi, "$1[REDACTED]")
    .replace(/\bBearer\s+[A-Za-z0-9._~+\/-]+=*/gi, "Bearer [REDACTED]")
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, "[REDACTED]");
}

export function createRunId(timestamp, environment, selectedModule) {
  const compactTime = new Date(timestamp).toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
  return `${compactTime}-${slug(environment)}-${slug(selectedModule)}-${randomBytes(3).toString("hex")}`;
}

export function parseReport(payload, environment, selectedModule = "All", runId) {
  const tests = [];
  for (const spec of walk(payload.suites || [])) {
    const fileName = String(spec.file || "");
    const title = String(spec.title || "");
    for (const test of spec.tests || []) {
      const result = (test.results || [{}]).at(-1) || {};
      const error = result.error || {};
      tests.push({
        title,
        module: moduleOf(fileName),
        spec_file: fileName,
        status: statusOf(spec, result),
        duration_ms: Number(result.duration || 0),
        error: sanitizeText(typeof error === "object" ? error.message : error),
        stack: sanitizeText(typeof error === "object" ? error.stack : ""),
        artifacts: (result.attachments || []).filter((item) => item.path || item.name)
          .map((item) => ({ name: item.name, path: item.path, content_type: item.contentType }))
      });
    }
  }

  const counts = {
    passed: tests.filter((test) => test.status === "passed").length,
    failed: tests.filter((test) => test.status === "failed").length,
    skipped: tests.filter((test) => test.status === "skipped").length
  };
  const modules = [...new Set(tests.map((test) => test.module))].map((name) => {
    const rows = tests.filter((test) => test.module === name);
    const moduleCounts = {
      passed: rows.filter((test) => test.status === "passed").length,
      failed: rows.filter((test) => test.status === "failed").length,
      skipped: rows.filter((test) => test.status === "skipped").length
    };
    return { name, ...moduleCounts, duration_ms: rows.reduce((sum, test) => sum + test.duration_ms, 0),
      status: moduleCounts.failed ? "failed" : moduleCounts.passed ? "passed" : "skipped" };
  });

  const startedAt = payload.stats?.startTime || new Date().toISOString();
  const durationMs = Number(payload.stats?.duration ?? tests.reduce((sum, test) => sum + test.duration_ms, 0));
  const finishedAt = new Date(new Date(startedAt).getTime() + durationMs).toISOString();
  const status = counts.failed || (payload.errors || []).length ? "failed" : counts.passed ? "passed" : "skipped";
  const identity = runId || createRunId(startedAt, environment, selectedModule);

  return { available: true, result: {
    run_id: identity, timestamp: startedAt, project: "MED315", suite: "Web Smoke", environment,
    selected_module: selectedModule, started_at: startedAt, finished_at: finishedAt, duration_ms: durationMs,
    total: tests.length, ...counts, status, modules, tests, source: "playwright-json"
  } };
}

function summaryOf(response) {
  const result = response.result;
  return {
    run_id: result.run_id, timestamp: result.timestamp, environment: result.environment,
    module: result.selected_module, status: result.status, passed: result.passed, failed: result.failed,
    skipped: result.skipped, total: result.total, duration_ms: result.duration_ms,
    detail: `/runs/${result.run_id}.json`
  };
}

async function readHistory(historyIndex) {
  try {
    const payload = JSON.parse(await readFile(historyIndex, "utf8"));
    return Array.isArray(payload.runs) ? payload.runs : [];
  } catch (error) {
    if (error?.code === "ENOENT") return [];
    throw error;
  }
}

export async function persistDashboardRun(response, latestOutput, retention = HISTORY_RETENTION) {
  const publicDir = path.dirname(latestOutput);
  const runsDir = path.join(publicDir, "runs");
  const historyIndex = path.join(publicDir, "med315-smoke-history.json");
  await mkdir(runsDir, { recursive: true });
  const runFile = path.join(runsDir, `${response.result.run_id}.json`);
  await writeFile(runFile, JSON.stringify(response, null, 2), "utf8");
  await writeFile(latestOutput, JSON.stringify(response, null, 2), "utf8");

  const priorRuns = await readHistory(historyIndex);
  const uniqueRuns = [summaryOf(response), ...priorRuns.filter((run) => run.run_id !== response.result.run_id)];
  const retained = uniqueRuns.slice(0, retention);
  const removed = uniqueRuns.slice(retention);
  await writeFile(historyIndex, JSON.stringify({ available: true, retention, runs: retained }, null, 2), "utf8");
  await Promise.all(removed.map((run) => unlink(path.join(runsDir, `${run.run_id}.json`)).catch((error) => {
    if (error?.code !== "ENOENT") throw error;
  })));
  return { runFile, historyIndex, retained: retained.length };
}

async function main() {
  const [, , input, output, environment = "STAGING", selectedModule = "All"] = process.argv;
  if (!input || !output) {
    console.error("Usage: node scripts/build_med315_dashboard_result.mjs <playwright-report.json> <dashboard-json> [environment] [module]");
    process.exitCode = 2;
    return;
  }
  const payload = JSON.parse(await readFile(input, "utf8"));
  const response = parseReport(payload, environment, selectedModule);
  const persisted = await persistDashboardRun(response, output);
  console.log(JSON.stringify({ runId: response.result.run_id, environment, module: selectedModule,
    total: response.result.total, passed: response.result.passed, failed: response.result.failed,
    skipped: response.result.skipped, latest: output, history: persisted.historyIndex }));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
