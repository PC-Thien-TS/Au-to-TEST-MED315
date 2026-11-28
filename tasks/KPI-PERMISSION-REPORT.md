# Task

KPI-PERMISSION-REPORT — Dedicated Work Performance Report Permission Suite

## Goal

Validate QA authorization for `Báo cáo → Báo cáo hiệu suất làm việc` without expanding into other menus or KPI formula validation.

## Requirements

- QA exact-origin enforcement before browser launch.
- Dedicated profile credentials resolved server-side and kept out of command arguments.
- Semantic coverage for CARD_ADVISORY, CARE_PRINT, CHECKLIST, and FOLLOWUP_CALL.
- PASS, FAIL, BLOCKED, and NOT_APPLICABLE result semantics.
- Cluster A branch protection for PERM_QLVH_CLUSTER_A.
- No mutation, Production access, Staging access, credential persistence, commit, or push.

## Implementation Result

- Added a dedicated registry contract, Playwright config/spec/global setup, secure profile runner, and offline tests.
- Suite discovery: 42 tests in one dedicated spec.
- Only PERM_QLVH_CLUSTER_A is locally configured; the other eight profiles remain BLOCKED_CONFIGURATION.
- Runtime used QA and the approved Cluster A application branch `Lý Thường Kiệt - Nhi Full` without changing the global branch configuration.
- Authentication succeeded, but the target report menu was absent from both the rendered QA menu and the authenticated menu response.
- Fresh-auth verification found no effective QLVH Cụm, Cluster A, CARD_ADVISORY, CARE_PRINT, or FOLLOWUP_CALL rights in user-info, menu bootstrap, application storage, or rendered UI. The result is therefore `BLOCKED_TEST_DATA`, not a product `MENU_ACCESS` failure.
- Remaining runtime scenarios were not marked PASS. They remain blocked by the missing effective permission assignment, missing profiles, or unconfirmed safe endpoint/test-data contracts.
- Permission-assignment verification supports `-ForceFreshAuth`, which invalidates only the selected profile/origin/company/branch storageState before login. It does not disable reuse for smoke or unrelated suites.
