# Task

AUTO-005 – Dashboard Run History

## Goal

Persist each MED315 smoke result as a distinct run and let QC browse recent run summaries and details while preserving the existing latest-result contract.

## Background

The result converter previously replaced `med315-smoke-latest.json` after every execution. No prior run remained available to the dashboard.

## Requirements

- Generate a unique, filesystem-safe run ID without user or credential data.
- Keep the latest result and up to 30 individual run records.
- Generate a compact history index for the browser.
- Preserve selected-module counts without treating unselected cases as skipped or failed.
- Display history and selectable run details using the existing dashboard visual language.
- Keep runtime history out of Git and sanitize sensitive error text.

## Files likely affected

- `scripts/build_med315_dashboard_result.mjs`
- `scripts/run_med315_smoke.ps1`
- `dashboard/app/page.tsx`
- `dashboard/lib/types.ts`
- `.gitignore`
- project documentation and offline tests

## Acceptance Criteria

- Latest remains backward compatible.
- Previous runs persist and the newest run is identifiable.
- History summaries include environment, selected module, status, counts, duration, and timestamp.
- Retention keeps 30 newest records.
- Dashboard build and existing automation regression checks pass.

## Safety Constraints

- Do not run Production or the full smoke suite.
- Do not store credentials, tokens, cookies, request headers/bodies, or storage state.
- Do not commit generated latest/history/run files.

## Tests Required

- Synthetic first, second, failed, retention, uniqueness, and secret-redaction tests.
- Dashboard build.
- Playwright discovery and AUTO-003/AUTO-004 regression checks.
- `git diff --check`.

## Out of Scope

- Backend/database storage.
- Browser-triggered test execution.
- Dashboard authentication, filters, and artifact serving.

## Implementation Result

Implemented static run history without adding a backend or database. The converter derives real run timing from Playwright stats, creates a readable unique run ID with a random collision suffix, writes an individual detail record, preserves the latest response, and maintains a compact newest-first index. Retention is centralized at 30 records and removes only expired run JSON files.

The runner now passes the selected module to the converter. Counts and status derive only from cases present in that execution. Error text retains the existing diagnostic behavior while redacting configured MED315 credentials, authorization/cookie values, common credential query parameters, bearer values, and JWT-shaped tokens.

The dashboard adds a Run History table using the current cards and styling. Each row shows timestamp, environment, module, status, counts, and duration; the newest row is marked Latest and rows load their detail JSON when selected. A missing history index falls back to the legacy latest-only view.

Offline validation passed for sequential persistence, selected-module totals, failed status, 30-run retention, unique run IDs, and secret redaction. Dashboard production build, 206-test discovery, AUTO-003 unit tests, AUTO-004 offline tests, and Git diff checks passed. No Production or full-suite execution was performed.
