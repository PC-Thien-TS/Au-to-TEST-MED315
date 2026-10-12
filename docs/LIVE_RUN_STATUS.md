# MED315 Live Run Status

## Architecture

CONTROL-004 adds structured live progress to the existing local Runner API and Control Center. It does not add an endpoint or change the run lifecycle.

When a controller run starts, the launcher provides a run-specific path through `MED315_CONTROL_PROGRESS_FILE`. A custom Playwright reporter writes atomic JSON snapshots to:

```text
artifacts/control-runs/<controllerRunId>/progress.json
```

The launcher reads that sidecar while Playwright is active and updates the in-memory controller record. `GET /api/runs/{runId}` returns the existing record plus `progress` and `elapsedMs`. The Control Center continues polling approximately every 1.5 seconds.

## Progress events and fields

The reporter updates on suite start, test begin, test end, and run end. The progress object contains:

- `total`: logical tests discovered by Playwright.
- `completed`, `passed`, `failed`, and `skipped`: final logical test outcomes observed so far.
- `running`: currently active test attempts.
- `currentTest`: bounded, sanitized static test title when available.
- `percent`: rounded `completed / total` percentage.
- `lastUpdatedAt`: reporter snapshot timestamp.

`elapsedMs` is calculated by the controller from its own start and completion timestamps.

## Retry semantics

Progress is keyed by Playwright logical test ID. A failed attempt with retries remaining is not completed or failed yet. The final attempt replaces the logical outcome, so retries do not increase total or completed counts.

## Data safety

The reporter records test metadata only. It does not inspect or persist browser requests, bodies, headers, credentials, cookies, tokens, storage state, stdout, or application data. Test titles are sanitized for sensitive-looking assignments and truncated to 200 characters.

## Current limitations

- Polling is used; there is no WebSocket or SSE stream.
- Runner stdout is not exposed.
- Runs cannot be cancelled or rerun from the status card.
- Evidence and artifacts are not shown in the live card.
- The controller supports one active run at a time.
- `currentTest` represents the most recently started active test when workers run in parallel.
