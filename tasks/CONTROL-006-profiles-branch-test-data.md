# Task

## Goal

Add safe Profile, role, branch and registry-driven execution context selection to the MED315 Control Center.

## Background

CONTROL-001 through CONTROL-005 provide registry-controlled execution, live status and evidence. Functional automation needs explicit account-role and branch context without exposing credentials.

## Requirements

- Typed Profile and Branch catalogs.
- Server-side secret and branch resolution.
- Role and environment compatibility enforcement.
- Per-run child environment overrides without global mutation.
- Profile and Branch selectors driven by sanitized metadata.
- Existing registry parameters remain the test-data schema.

## Files likely affected

Registry context files, Control Center metadata/model/UI, Runner API validation/types/adapter/controller, focused tests and documentation.

## Acceptance Criteria

The browser submits only approved IDs and parameters. The server resolves execution context, stores only safe display metadata, and the existing DEFAULT STAGING Login flow passes.

## Safety Constraints

No Production run, Production Guard changes, real credentials in source/output, `.env` mutation, full smoke run, commit or push.

## Tests Required

Thirty focused CONTROL-006 tests, prior control/registry/safety regressions, 206-case discovery, dashboard typecheck/build, diff check and one STAGING Login run from Control Center.

## Out of Scope

Pregnancy, Reception and other business workflows, patient creation, DB fixtures, CI/CD, cancellation, rerun and multi-run concurrency.

## Implementation Result

Implemented typed catalogs, server-side context resolution, safe run contract/record metadata, per-run child overrides and UI selectors.

Validation completed with 50/50 CONTROL-006 tests, all prior control/registry/safety regressions passing, 206 tests discovered in 14 files, and dashboard typecheck/build passing. A real STAGING Login run selected `DEFAULT` and `DEFAULT_BRANCH` in the Control Center and completed 1/1 passed in 18.2 seconds. Profile and branch status enforcement plus optional branch cluster metadata are covered.
