# Task

AUTO-004 – Smart Smoke Runner

## Goal

Allow QC to select a MED315 environment, module, worker count, retry count, and headed mode through the PowerShell runner without knowing Playwright spec filenames.

## Background

The runner previously executed all 14 specs with the Playwright defaults. Direct CLI use was required for partial or parallel runs, which bypassed the normal runner workflow and dashboard conversion.

## Requirements

- Centralize friendly module names and their 14 spec mappings in the runner.
- Preserve QA, Staging, and explicitly approved Production selection.
- Add validated worker and retry parameters.
- Add optional headed execution.
- Preserve credential pre-check, session reuse, Production read-only enforcement, reports, and dashboard conversion.

## Files likely affected

- `scripts/run_med315_smoke.ps1`
- `scripts/tests/smart-runner.test.ps1`
- `README.md`
- `docs/PROJECT_CONTEXT.md`
- `docs/ROADMAP.md`

## Acceptance Criteria

- Friendly module selection covers all 14 specs and defaults to `All`.
- Invalid modules and numeric values fail before browser/test execution.
- Selected runs still generate the standard Playwright reports and dashboard result.
- Production still requires `-AllowProduction`; the Playwright read-only guard remains independent.
- Discovery remains 206 tests in 14 files.

## Safety Constraints

- Do not run Production or the full smoke suite.
- Do not weaken AUTO-001, AUTO-002, or AUTO-003.
- Do not expose or commit secrets, sessions, or generated artifacts.

## Tests Required

- Offline module mapping and runner ordering validation.
- PowerShell parameter validation for workers and retries.
- Playwright discovery.
- Production opt-in static/offline validation.
- `git diff --check`.

## Out of Scope

- Dashboard redesign or history.
- Changes to the 206 smoke cases.
- Production policy changes.
- Multi-module selection and sharding.

## Implementation Result

Implemented a centralized friendly-name mapping for all 14 smoke specs. The runner defaults to `All`, one worker, zero retries, and headless mode, and accepts `-Module`, `-Workers`, `-Retries`, and `-Headed` overrides. It prints a non-sensitive execution summary before credential validation.

The existing environment URL selection, Production `-AllowProduction` requirement, credential pre-check ordering, environment-specific storage state, Playwright Production network guard, JSON/JUnit reports, artifacts, dashboard conversion, and exit-code behavior remain in place. Selected-module runs use the same result pipeline as full runs.

Validation completed without starting a browser or sending Production traffic:

- Offline runner validation passed for all mappings, defaults, numeric ranges, Playwright argument forwarding, Production opt-in, credential ordering, and dashboard conversion.
- Invalid module, zero workers, negative workers, and negative retries fail before execution.
- Workers 1/4 and retries 0/1 are accepted by the declared ranges.
- AUTO-003 policy tests passed: 6 passed, 0 failed.
- Playwright discovery passed: 206 tests in 14 files.
- `git diff --check` passed with Windows line-ending warnings only.

Remaining scope: the runner selects one named module or all modules; multi-module selection, tags, and sharding remain outside AUTO-004.
