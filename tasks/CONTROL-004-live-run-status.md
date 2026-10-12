# Task

## Goal

Add live Playwright test progress to the existing MED315 Control Center run status.

## Background

CONTROL-002 exposes the local Runner API and CONTROL-003 provides the run UI. Before this task, the UI displayed only controller lifecycle status.

## Requirements

- Use structured Playwright events and a run-specific ignored sidecar.
- Extend the current status response with progress and elapsed time.
- Display live and final counts without redesigning the Control Center.
- Count logical tests correctly when retries occur.

## Files likely affected

Runner API types/controller/adapter, Playwright reporter configuration, Control Center status card, focused tests, and documentation.

## Acceptance Criteria

The UI shows discovered total, completed, passed, failed, skipped, current test, percent, and elapsed time while a run is active and preserves final counts afterward.

## Safety Constraints

No Production execution, Production Guard changes, secret output, arbitrary command/path support, full smoke execution, commit, or push.

## Tests Required

Focused CONTROL-004 tests, existing CONTROL-001/002/003 and safety regression tests, discovery, typecheck, build, and one small multi-test STAGING UI run.

## Out of Scope

WebSocket/SSE, stdout, cancellation, rerun, evidence viewer, roles, branches, test data, Pregnancy, and CI/CD.

## Implementation Result

Implemented a run-specific atomic progress sidecar through a custom Playwright reporter. The controller exposes live progress and elapsed time through the existing status API, and the Current Run card renders queued, running, and final progress. Retry attempts are collapsed by logical test ID.

Validation completed with 18/18 CONTROL-004 tests, all CONTROL-001/002/003 and safety regressions passing, 206 tests discovered in 14 files, dashboard typecheck/build passing, and `git diff --check` passing. A real Control Center run of STAGING Vaccine observed intermediate progress at 1/4 and completed 4/4 passed.
