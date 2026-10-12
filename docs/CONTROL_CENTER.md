# MED315 Automation Control Center

Open `/control-center` in the local dashboard to start registry-approved automation. The server page reads CONTROL-001 directly and passes only sanitized test metadata to the client; runner type, spec paths, commands, credentials, and environment secrets are not exposed.

Environment, suite, module, and test selectors cascade from registry support. Parameter controls are generated from each registry parameter schema. ACTIVE tests are runnable; QUARANTINED and DISABLED tests remain unavailable.

RUN posts only `testId`, `environment`, and approved parameters to the same-origin `/api/runs` endpoint. The page polls `/api/runs/{runId}` every 1.5 seconds while status is QUEUED or RUNNING and stops at PASSED, FAILED, or ERROR.

Production shows a read-only warning and requires explicit confirmation. The backend and AUTO-003 Production Guard remain authoritative.

Current limitations: one concurrent run, no cancel, rerun, live logs, per-test progress, screenshot/trace viewer, role/profile selector, branch selector, or functional test-data UI.
