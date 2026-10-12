# Task

## Goal

Expose safe Playwright failure evidence through the MED315 Control Center.

## Background

CONTROL-002 through CONTROL-004 provide local execution, UI control, and live progress. Failed test artifacts previously required manual filesystem browsing.

## Requirements

- Collect final failed-test screenshot, trace, error context, and sanitized error summary.
- Associate evidence with the controller run ID.
- Serve artifacts by opaque ID through a constrained local endpoint.
- Show evidence only for FAILED Playwright runs.

## Files likely affected

Playwright reporter configuration, runner evidence model/controller/adapter, controlled artifact API, Control Center status UI, tests, and documentation.

## Acceptance Criteria

Final failed logical tests expose safe evidence metadata; supported artifacts can be viewed or downloaded without exposing filesystem paths or cross-run access.

## Safety Constraints

No Production execution or guard changes, arbitrary filesystem access, external upload, full smoke run, commit, or push.

## Tests Required

Focused CONTROL-005 tests, prior control/registry/safety regressions, 206-case discovery, typecheck/build, and one controlled read-only STAGING intentional-failure artifact validation.

## Out of Scope

Roles, accounts, branches, test data, cancellation, rerun, CI/CD, Pregnancy, remote storage, public sharing, and embedded trace rendering.

## Implementation Result

Implemented a structured failure-evidence reporter, per-run manifest and copied evidence files, safe artifact resolver/API, sanitized public evidence metadata, and Control Center failure evidence UI.

Validation completed with 20/20 CONTROL-005 tests, all prior control/registry/safety regressions passing, 206 tests discovered in 14 files, dashboard typecheck/build passing, and `git diff --check` passing. A controlled read-only STAGING failure produced screenshot, trace, and error-context evidence under one run ID without entering normal smoke discovery.
