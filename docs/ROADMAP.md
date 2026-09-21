# MED315 Automation Roadmap

## Purpose

This roadmap records the agreed implementation priorities for MED315 automation. It is a planning document only; creating or updating this file does not authorize implementation of any item.

## P0 — Reliability, Safety, and Runner Control

### Authentication session reuse

Implement Playwright authentication setup with `storageState` or an equivalent controlled session mechanism.

Expected outcomes:

- Avoid a full login for every case.
- Reduce suite runtime and login-service load.
- Support safe behavior with multiple workers.
- Detect an expired session and provide an actionable error.
- Keep session files and tokens out of Git.

### Credential pre-check

Status: implemented by AUTO-002; credentialed runtime verification remains pending.

Validate required credentials and environment configuration before Playwright starts the suite.

Expected outcomes:

- Fail once with a clear message when username or password is missing.
- Validate company and branch inputs when practical.
- Avoid producing 206 identical failures for missing configuration.
- Never print password or secret values.

### Production read-only enforcement

Status: implemented by AUTO-003 with independent runner approval and Playwright context-level enforcement; Production runtime execution was intentionally not performed.

Move Production safety from convention into enforceable test infrastructure.

Expected outcomes:

- Permit only explicitly tagged read-only cases on Production.
- Block mutation suites when the target is Production.
- Intercept unsafe HTTP methods with a reviewed allowlist for required authentication requests.
- Record blocked mutation attempts as clear test failures.
- Preserve the existing explicit Production opt-in requirement.
- Document any endpoint that must use POST for a read-only query or export.

### Runner module selection

Status: implemented by AUTO-004 with single-module selection, workers, retries, headed mode, and the existing result pipeline.

Extend the PowerShell runner so users can run selected modules without calling Playwright directly.

Expected outcomes:

- Select one or more modules/specs.
- Keep environment selection and Production protection active.
- Support a configurable worker count.
- Generate the same JSON, JUnit, artifact, and dashboard outputs for partial runs.
- Clearly identify partial runs in report metadata.

## P1 — Reporting and Dashboard

### Test-run history

Status: implemented by AUTO-005 using a generated static index plus individual run records with retention of 30 runs.

- Preserve multiple test runs instead of overwriting one latest result.
- Assign each run a stable ID.
- Store environment, selected modules, Git revision, timing, and summary.
- Define retention and cleanup rules.

### Direct screenshot and trace links

- Publish artifact files through the local dashboard safely.
- Link failures to their screenshots and Playwright traces.
- Clearly indicate missing or expired artifacts.

### Accurate statuses

- Represent `passed`, `failed`, `timedOut`, and `skipped` separately.
- Preserve retry outcomes if retries are introduced.
- Distinguish environment/connectivity failure from assertion failure where evidence allows.

### Accurate timing

- Read actual `started_at` and `finished_at` values from run metadata.
- Show wall-clock duration separately from the sum of individual test durations.
- Preserve timezone or ISO UTC semantics consistently.

### Dashboard filtering

- Filter by environment.
- Filter by module.
- Filter by status.
- Support combined filters and a clear reset action.
- Keep the latest-run summary visible while browsing history.

## P2 — Functional Coverage and Delivery

### Functional business workflows

- Move beyond screen availability checks.
- Validate field values, form rules, calculations, state changes, and business outcomes.
- Prioritize critical patient and financial workflows.

### Reception E2E

Build the first complete functional vertical slice around Reception, using dedicated QA test data.

Candidate coverage:

- Locate an existing patient.
- Validate patient details and visit history.
- Create or prepare a controlled QA-only reception record.
- Validate required fields and error states.
- Confirm downstream visibility where applicable.
- Clean up or uniquely isolate created data.

### Multi-role testing

- Define supported roles and expected permissions.
- Verify menu visibility and allowed actions per role.
- Test denied actions explicitly.
- Avoid sharing mutable sessions between incompatible roles.

### API testing

- Add direct API health and contract checks.
- Validate response status, schema, and important business fields.
- Correlate UI failures with API evidence.
- Add performance thresholds for critical endpoints.

### Test-data management

- Define synthetic-data naming and ownership conventions.
- Provide deterministic setup and cleanup.
- Separate QA mutation data from Staging verification data.
- Prevent automation data from reaching Production.
- Support parallel workers without data collisions.

### Database verification

- Add database checks only through approved read-only connections and controlled QA mutation workflows.
- Verify critical persisted states where API/UI evidence is insufficient.
- Keep database credentials outside the repository.

### CI/CD

- Run fast smoke coverage on relevant changes.
- Schedule broader QA regression runs.
- Run a release regression gate on Staging.
- Keep post-release Production checks read-only.
- Publish reports and artifacts with retention policies.
- Define pass/fail thresholds and ownership for failures.

## Suggested Delivery Order

1. Credential pre-check.
2. Authentication session reuse.
3. Production read-only enforcement.
4. Runner module and worker selection.
5. Accurate statuses and timestamps.
6. Run history and artifact links.
7. Dashboard filters.
8. Reception E2E as the first functional workflow.
9. Test-data management and multi-role coverage.
10. API, database verification, and CI/CD integration.

## Definition of Done for Roadmap Items

An item is complete only when:

- Its behavior and safety boundaries are documented.
- Relevant automated tests pass.
- Existing supported runner paths remain functional.
- Production behavior remains safe and explicitly controlled.
- Secrets and generated authentication state are ignored by Git.
- The task report lists changed files, implementation details, executed tests, results, and remaining issues.
