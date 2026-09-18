# Task

AUTO-001 – Playwright Authentication Session Reuse

## Goal

Optimize the MED315 smoke suite so it does not repeat the complete UI login flow for every test case. Use Playwright authentication/session reuse, preferring `storageState` after validating that it fits the existing architecture.

## Background

The suite contains 206 smoke cases. Most cases currently call `loginMed315(page)`, which performs the complete login flow each time. This increases runtime, login requests, and timeout risk on QA and Staging.

## Requirements

1. Analyze the existing authentication flow before changing it.
2. Implement session reuse with an appropriate Playwright mechanism.
3. Do not hardcode username or password.
4. Continue using the existing environment variables.
5. Keep QA, Staging, and Production session state independent.
6. Do not weaken the current Production protection.
7. Preserve all 206 smoke cases and their coverage.
8. Preserve test business behavior.
9. Recreate authentication state when it is missing or invalid.
10. Git-ignore all authentication state containing cookies, sessions, or tokens.
11. Make the smallest architecture change that satisfies the task.

## Files likely affected

- `tests/ui_smoke/playwright.config.js`
- `tests/ui_smoke/med315/global-setup.ts`
- `tests/ui_smoke/med315/shared/auth.ts`
- `.gitignore`
- `docs/PROJECT_CONTEXT.md`
- `tasks/AUTO-001-session-reuse.md`

## Acceptance Criteria

- Playwright still discovers all 206 tests.
- A valid session avoids repeating full UI login for every smoke case.
- Authentication state is reused safely.
- QA, Staging, and Production state cannot be used across environments.
- Credentials continue to come from environment variables.
- Authentication state is not tracked by Git.
- The existing runner remains functional.
- The Production guard is not bypassed or weakened.
- Relevant tests pass.

## Safety Constraints

- Do not run the full 206-case suite.
- Do not mutate business data.
- Do not run functional or mutation flows on Production.
- Do not commit credentials, sessions, cookies, or tokens.
- Do not create a Git commit.

## Tests Required

- Load the Playwright configuration successfully.
- Run Playwright test discovery/list and confirm 206 tests.
- Validate environment-specific authentication-state paths.
- Validate authentication setup/state handling statically.
- Run only a small QA or Staging smoke subset if credentials are available in the current process.

## Out of Scope

- Credential pre-check improvements beyond errors required to recreate state.
- Production mutation enforcement.
- Runner module selection.
- Changes to smoke coverage or business workflows.
- Dashboard and report enhancements.
- Full-suite execution.

## Implementation Result

### Files changed

- Created `tests/ui_smoke/med315/global-setup.ts`.
- Updated `tests/ui_smoke/med315/shared/auth.ts`.
- Updated `tests/ui_smoke/playwright.config.js`.
- Updated `.gitignore`.
- Updated `docs/PROJECT_CONTEXT.md`.
- Created `tasks/AUTO-001-session-reuse.md`.

### Implementation summary

- Added Playwright global setup that validates an existing authentication state before the suite starts.
- Added one-time UI authentication and state creation when state is missing, malformed, or expired.
- Configured every test context to load the generated `storageState`.
- Preserved all existing spec files, test titles, screen lists, and calls to `loginMed315(page)`.
- Changed `loginMed315(page)` to verify the reused authenticated session instead of submitting the login form for every case.
- Retained the complete UI login flow as `authenticateMed315(page)` for global setup.
- Stored state under the Git-ignored `tests/ui_smoke/.auth/` directory.
- Derived each state filename from the environment hostname and a SHA-256 hash of origin, username, company, and branch. No credential value is included in the filename.
- Left the PowerShell runner and its Production `-AllowProduction` guard unchanged.

### Tests executed

1. Loaded `playwright.config.js` directly with Node.
2. Loaded the config for QA, Staging, and Production and inspected only generated state filenames.
3. Ran `git check-ignore -v tests/ui_smoke/.auth/example.json`.
4. Ran `npx playwright test --list`.
5. Ran one login spec without credentials or existing state to exercise Playwright compilation and the missing-state refresh failure path.
6. Ran `scripts/run_med315_smoke.ps1 -Environment PRODUCTION` without `-AllowProduction`.
7. Ran `git diff --check`.
8. Attempted standalone `npx tsc --noEmit`, but the UI smoke package does not include the TypeScript compiler dependency; Playwright's own loader subsequently compiled and executed the TypeScript global setup in check 5.

### Test results

- Config load: passed.
- Environment separation: passed; QA, Staging, and Production produced distinct hostname-prefixed state files.
- Git ignore validation: passed.
- Discovery: passed; 206 tests in 14 files.
- Missing/invalid state handling without credentials: passed as a negative-path check; global setup stopped once with a clear environment-specific credential error before any test case ran.
- Production guard: passed as a negative-path check; execution was rejected without `-AllowProduction`.
- Diff validation: passed; only line-ending notices were reported.
- Online smoke subset: not run because no MED315 credential was available in the current process.
- Full 206-case suite: not run, as required.

### Remaining issues

- A credentialed QA or Staging subset is still needed to prove live state creation, reuse on a second run, and expired-state refresh against MED315.
- Authentication state is reusable sensitive material even though it is Git-ignored; local retention/cleanup policy is not yet defined.
- The runner still launches Chromium before reporting missing credentials when no valid state exists. A runner-level credential pre-check remains a separate P0 roadmap item.
- Production read-only network enforcement remains a separate P0 roadmap item; this task preserves the existing runner guard without expanding it.
