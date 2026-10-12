# MED315 Run Evidence

## Architecture

CONTROL-005 collects failure evidence from structured Playwright `TestResult.attachments`. The runner gives the evidence reporter a run-specific manifest path:

```text
artifacts/control-runs/<controllerRunId>/evidence.json
```

Supported attachments are copied into the same run's `evidence/` directory. The controller exposes only safe metadata and controlled URLs in `GET /api/runs/{runId}`. Raw source paths remain private in the ignored runtime manifest.

## Supported evidence

- Failure screenshots as `image/png`.
- Playwright traces as `application/zip`.
- Playwright error context as `text/markdown` or `text/plain`.
- A sanitized and bounded Playwright error summary.

Only final failed logical tests appear. A failed retry attempt that later passes is removed from final failure evidence.

## Safe artifact endpoint

Artifacts are served through:

```text
GET /api/runs/<runId>/evidence/<artifactId>
```

Both identifiers must be UUIDs. The run must exist in the local in-memory controller, the artifact must appear in that run's trusted manifest, and its resolved file must remain inside that run's evidence directory. Absolute paths, traversal, unknown identifiers, foreign-run artifacts, and unsupported content types are rejected.

PNG evidence is displayed inline. Trace ZIP files use attachment disposition. Error context is served as non-executable text with a sandbox Content Security Policy. To inspect a downloaded trace:

```powershell
npx playwright show-trace <trace.zip>
```

## Privacy and safety

Evidence remains on the local machine and is never uploaded. Screenshots and error context may contain sensitive MED315 UI data, so the dashboard and artifacts must remain local/internal. The reporter never records request bodies, headers, cookies, tokens, storage state, or process environment dumps.

## Current limitations

- Evidence is available only while the in-memory controller knows the run; restart persistence is not included.
- There is no remote artifact store or public sharing.
- Trace ZIP files are downloaded rather than rendered by the dashboard.
- There is no evidence retention policy separate from the ignored runtime artifact directory.
- Cancellation, rerun, roles, accounts, branches, and test-data controls are outside this task.
