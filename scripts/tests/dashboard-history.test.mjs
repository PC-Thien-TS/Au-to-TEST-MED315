import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRunId, parseReport, persistDashboardRun } from "../build_med315_dashboard_result.mjs";

function report(file, passed, failed = 0, startedAt = "2026-09-18T11:35:00.000Z") {
  const tests = [];
  for (let index = 0; index < passed + failed; index += 1) {
    const didFail = index >= passed;
    tests.push({
      status: didFail ? "unexpected" : "expected",
      results: [{ status: didFail ? "failed" : "passed", duration: 100,
        error: didFail ? { message: "expected failure" } : undefined }]
    });
  }
  return {
    suites: [{ specs: [{ file, title: "synthetic", ok: failed === 0, tests }] }],
    errors: [], stats: { startTime: startedAt, duration: (passed + failed) * 100 }
  };
}

test("persists Login then Warehouse without counting unselected tests", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "med315-history-"));
  try {
    const latest = path.join(root, "med315-smoke-latest.json");
    const login = parseReport(report("01-login.spec.ts", 1), "STAGING", "Login", "login-run");
    await persistDashboardRun(login, latest);
    let history = JSON.parse(await readFile(path.join(root, "med315-smoke-history.json"), "utf8"));
    assert.equal(history.runs.length, 1);
    assert.equal(history.runs[0].total, 1);

    const warehouse = parseReport(report("06-warehouse.spec.ts", 32), "STAGING", "Warehouse", "warehouse-run");
    await persistDashboardRun(warehouse, latest);
    history = JSON.parse(await readFile(path.join(root, "med315-smoke-history.json"), "utf8"));
    const latestPayload = JSON.parse(await readFile(latest, "utf8"));
    assert.deepEqual(history.runs.map((run) => run.run_id), ["warehouse-run", "login-run"]);
    assert.equal(history.runs[0].total, 32);
    assert.equal(history.runs[0].skipped, 0);
    assert.equal(latestPayload.result.selected_module, "Warehouse");
    assert.equal(latestPayload.result.total, 32);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("derives failed status from the selected execution", () => {
  const response = parseReport(report("06-warehouse.spec.ts", 30, 2), "STAGING", "Warehouse", "failed-run");
  assert.equal(response.result.total, 32);
  assert.equal(response.result.passed, 30);
  assert.equal(response.result.failed, 2);
  assert.equal(response.result.status, "failed");
});

test("retains only 30 newest run records", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "med315-retention-"));
  try {
    const latest = path.join(root, "med315-smoke-latest.json");
    for (let index = 0; index < 31; index += 1) {
      const response = parseReport(report("01-login.spec.ts", 1), "STAGING", "Login", `run-${index}`);
      await persistDashboardRun(response, latest);
    }
    const history = JSON.parse(await readFile(path.join(root, "med315-smoke-history.json"), "utf8"));
    const files = await readdir(path.join(root, "runs"));
    assert.equal(history.runs.length, 30);
    assert.equal(files.length, 30);
    assert.equal(history.runs[0].run_id, "run-30");
    assert.equal(history.runs.some((run) => run.run_id === "run-0"), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("creates unique filesystem-safe run IDs", () => {
  const first = createRunId("2026-09-18T11:35:00.000Z", "STAGING", "Warehouse");
  const second = createRunId("2026-09-18T11:35:00.000Z", "STAGING", "Warehouse");
  assert.notEqual(first, second);
  assert.match(first, /^20260918-113500-staging-warehouse-[a-f0-9]{6}$/);
});

test("redacts configured credentials and common token forms from history", async () => {
  const previousUser = process.env.MED315_USERNAME;
  const previousPassword = process.env.MED315_PASSWORD;
  process.env.MED315_USERNAME = "history-test-user";
  process.env.MED315_PASSWORD = "history-test-password";
  const root = await mkdtemp(path.join(os.tmpdir(), "med315-secret-"));
  try {
    const payload = report("01-login.spec.ts", 0, 1);
    payload.suites[0].specs[0].tests[0].results[0].error.message =
      "history-test-user history-test-password Authorization: Bearer abc.def.ghi Cookie: session=secret ?token=secret";
    const response = parseReport(payload, "STAGING", "Login", "secret-run");
    await persistDashboardRun(response, path.join(root, "med315-smoke-latest.json"));
    const serialized = JSON.stringify(response);
    assert.doesNotMatch(serialized, /history-test-user|history-test-password|session=secret|token=secret/);
  } finally {
    if (previousUser === undefined) delete process.env.MED315_USERNAME; else process.env.MED315_USERNAME = previousUser;
    if (previousPassword === undefined) delete process.env.MED315_PASSWORD; else process.env.MED315_PASSWORD = previousPassword;
    await rm(root, { recursive: true, force: true });
  }
});
