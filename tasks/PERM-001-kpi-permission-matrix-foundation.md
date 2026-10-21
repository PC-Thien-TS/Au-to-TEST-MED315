# Task

## Goal

Create the offline source-of-truth for MED315 KPI Dashboard permissions.

## Background

CONTROL-001 through CONTROL-006 provide registry-controlled execution and safe profile/branch context. Permission automation now needs a validated business matrix before any QA runtime implementation.

## Requirements

- Four semantic KPI feature definitions with explicit display order and QHT codes.
- Nine personas and role permission codes.
- Thirty-six explicit persona-feature permission cells.
- Typed access, scope, specialty, level, deny, cluster, and Doctor Lead contracts.
- Pure deterministic helpers and offline validation.
- QA-only future runtime contract; Staging and Production forbidden.

## Files likely affected

PERM-specific registry, documentation, task, and test files only.

## Acceptance Criteria

The business matrix and all 16 approved clusters validate offline, contain no credentials or patient PII, and all required regressions pass without accessing MED315.

## Safety Constraints

No QA, Staging, or Production runtime. No browser, HTTP, database, credential, Production Guard, HOT-001, commit, or push activity.

## Tests Required

Focused PERM-001 tests and all local platform regressions, Playwright discovery, dashboard typecheck/build, and `git diff --check`.

## Out of Scope

Runtime profiles, login, selectors, deep links, API authorization probes, data-scope fixtures, workbook normalization, and Doctor Lead branch matching.

## Implementation Result

Implemented typed KPI feature, persona, permission, cluster, Doctor Lead, environment-policy, validation, and pure lookup contracts. Runtime automation remains intentionally absent. The 70 focused PERM-001 tests and all requested offline platform regressions pass; Playwright still discovers 206 smoke tests in 14 files, and dashboard typecheck/build plus `git diff --check` pass.
