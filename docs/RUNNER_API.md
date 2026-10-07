# MED315 Local Runner API

The local Runner API connects the CONTROL-001 Test Registry to the existing Smart Runner:

```text
POST /api/runs -> registry validation -> runner controller -> SMART_SMOKE adapter -> run_med315_smoke.ps1
GET /api/runs/{runId} -> in-memory controller status
```

Create a run with:

```json
{
  "testId": "SMOKE-LOGIN",
  "environment": "STAGING",
  "parameters": { "workers": 1, "retries": 0, "headed": false }
}
```

The POST response is HTTP 202 and contains a sanitized run record. Poll `GET /api/runs/{runId}` for `QUEUED`, `RUNNING`, `PASSED`, `FAILED`, or `ERROR`.

Only registry-defined test IDs, environments, modules, and parameters reach the launcher. Shell commands, paths, arbitrary arguments, and arbitrary environment variables are rejected. The adapter uses a fixed executable and an argument array with `shell: false`.

Only one run may be active. A second request receives HTTP 409 `RUNNER_BUSY`. Controller state is in memory and is separate from AUTO-005 dashboard history.

Production requires an ACTIVE registry entry that supports Production and is marked read-only. The adapter then uses the existing `-AllowProduction` path; the AUTO-003 browser guard remains authoritative.

This API is intended only for local/internal QA use. It has same-origin execution checks and must not be deployed publicly without separate authentication and authorization. It never returns credentials, environment variables, cookies, tokens, or storage state.

CONTROL-003 can consume these two endpoints to render registry-driven controls and poll run status. Live streaming and cancellation remain out of scope.
