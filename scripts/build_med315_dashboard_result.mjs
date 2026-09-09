import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

const moduleNames = {
  "01-login.spec.ts": "Login",
  "02-system.spec.ts": "System",
  "03-customer-reception.spec.ts": "Customer / Reception",
  "04-cashier.spec.ts": "Cashier",
  "05-clinic.spec.ts": "Clinic",
  "06-warehouse.spec.ts": "Warehouse",
  "07-clinical-services.spec.ts": "Clinical Services",
  "08-pharmacy.spec.ts": "Pharmacy",
  "09-vaccine.spec.ts": "Vaccine",
  "10-lookup.spec.ts": "Lookup",
  "11-reports.spec.ts": "Reports",
  "12-master-data.spec.ts": "Master Data",
  "13-sms-zns.spec.ts": "SMS / ZNS",
  "14-other.spec.ts": "Other"
};

function walk(suites) {
  const specs = [];
  for (const suite of suites || []) {
    specs.push(...(suite.specs || []));
    specs.push(...walk(suite.suites || []));
  }
  return specs;
}

function statusOf(spec, result) {
  const testStatus = spec.tests?.[0]?.status;
  if (result.status === "skipped" || testStatus === "skipped") return "skipped";
  if (result.status === "failed" || spec.ok === false) return "failed";
  return "passed";
}

function moduleOf(fileName) {
  const name = path.basename(fileName || "");
  return moduleNames[name] || (fileName.toLowerCase().includes("reception") ? "Reception" : "Other");
}

function parseReport(payload, environment) {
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
        error: typeof error === "object" ? error.message : String(error || ""),
        stack: typeof error === "object" ? error.stack : undefined,
        artifacts: (result.attachments || [])
          .filter((item) => item.path || item.name)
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
    return {
      name,
      ...moduleCounts,
      duration_ms: rows.reduce((sum, test) => sum + test.duration_ms, 0),
      status: moduleCounts.failed ? "failed" : moduleCounts.passed ? "passed" : "skipped"
    };
  });

  const now = new Date().toISOString();
  return {
    available: true,
    result: {
      project: "MED315",
      suite: "Web Smoke",
      environment,
      started_at: now,
      finished_at: now,
      duration_ms: tests.reduce((sum, test) => sum + test.duration_ms, 0),
      total: tests.length,
      ...counts,
      status: counts.failed ? "failed" : counts.passed ? "passed" : "skipped",
      modules,
      tests,
      source: "playwright-json"
    }
  };
}

const [, , input, output, environment = "STAGING"] = process.argv;
if (!input || !output) {
  console.error("Usage: node scripts/build_med315_dashboard_result.mjs <playwright-report.json> <dashboard-json> [environment]");
  process.exit(2);
}

const payload = JSON.parse(await readFile(input, "utf8"));
const result = parseReport(payload, environment);
await mkdir(path.dirname(output), { recursive: true });
await writeFile(output, JSON.stringify(result, null, 2), "utf8");
console.log(JSON.stringify({
  environment,
  total: result.result.total,
  passed: result.result.passed,
  failed: result.result.failed,
  skipped: result.result.skipped,
  output
}));
