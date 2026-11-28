# Task

## Goal

Implement QA-only KPI tab access and forbidden-access automation derived from PERM-001.

## Background

PERM-001 defines four features, nine personas, and 36 explicit permission cells. CONTROL-006 provides server-side profile and branch resolution.

## Requirements

- Nine QA-only permission profiles with safe configuration status.
- QA-only Registry and runner enforcement.
- Semantic feature locator and access-case generation.
- UI ALLOW/DENY contracts and safe backend probe outcomes.
- Existing authentication isolation and failure evidence.

## Files likely affected

Permission registry/runtime files, profile metadata, Registry, runner integration, isolated Playwright permission files, focused tests, and documentation.

## Acceptance Criteria

Non-QA execution fails closed before browser launch, missing profiles are never treated as PASS, all 36 cases derive from PERM-001, and configured profiles can run serially through the Control Center.

## Safety Constraints

QA only. No Staging or Production access, business mutation, credential exposure, Production Guard change, HOT-001 change, commit, or push.

## Tests Required

Focused PERM-002 offline tests and all existing offline regressions. Runtime runs only for genuinely configured QA permission profiles.

## Out of Scope

Detailed business data scope, unconfirmed backend probes, Doctor Lead normalization, database validation, Staging, and Production.

## Implementation Result

Implemented the QA-only permission execution architecture. All nine local permission profiles are currently `NOT_CONFIGURED`, so no browser runtime was started and validation is `BLOCKED_CONFIGURATION` rather than PASS.
