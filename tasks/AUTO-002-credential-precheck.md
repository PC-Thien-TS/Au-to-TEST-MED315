# Task

AUTO-002 – Local Credential Configuration & Credential Pre-check

## Goal

Standardize secure local MED315 credential configuration and fail fast before Playwright installs or launches a browser and before a test suite begins.

## Background

AUTO-001 added reusable Playwright authentication state. Runtime verification was blocked because the local process had no MED315 credential. Before AUTO-002, the PowerShell runner started Playwright installation and global setup launched Chromium before missing credentials were reported.

## Requirements

1. Inspect existing environment-variable loading and the PowerShell runner before implementation.
2. Support local configuration for `MED315_USERNAME`, `MED315_PASSWORD`, `MED315_COMPANY`, `MED315_BRANCH`, and `MED315_BASE_URL`.
3. Keep `.env` Git-ignored and never create a real or fake `.env`.
4. Allow a documentation-only `.env.example` without secrets.
5. Fail fast on missing required credentials before browser installation, browser launch, Playwright execution, or suite execution.
6. Preserve aliases `MED315_USER` / `API_USER` and `MED315_PASS` / `API_PASS`.
7. Preserve the Production guard.
8. Keep `playwright test --list` available without credentials.
9. Avoid adding a dependency when the existing Node runtime provides a suitable mechanism.
10. Do not log credential, token, cookie, or session values.

## Files likely affected

- `scripts/check_med315_credentials.mjs`
- `scripts/run_med315_smoke.ps1`
- `tests/ui_smoke/playwright.config.js`
- `tests/ui_smoke/med315/global-setup.ts`
- `tests/ui_smoke/med315/shared/auth.ts`
- `tests/ui_smoke/.env.example`
- `.gitignore`
- `README.md`
- `docs/PROJECT_CONTEXT.md`
- `tasks/AUTO-002-credential-precheck.md`

## Acceptance Criteria

- Local `.env` configuration is loaded without an external package.
- Existing process environment variables remain supported.
- Missing username fails once with a clear variable name.
- Missing password fails once with a clear variable name.
- The runner performs the check before `playwright install` and Playwright execution.
- Direct test execution validates credentials before Chromium launch.
- Test discovery still reports all 206 tests without credentials.
- `.env` remains ignored and `.env.example` contains no secret.
- Production execution remains blocked without `-AllowProduction`.

## Safety Constraints

- Do not create or guess MED315 credentials.
- Do not create a local `.env`.
- Do not print secrets.
- Do not run Production.
- Do not run the full 206-case suite.
- Do not commit changes.

## Tests Required

- Missing username validation.
- Missing password validation.
- `.env` Git-ignore validation.
- `.env.example` content inspection.
- Production guard validation.
- Playwright discovery of 206 tests without credentials.
- Git diff secret scan.

## Out of Scope

- AUTO-001 credentialed runtime verification.
- Production read-only request enforcement.
- Runner module selection.
- Functional or mutation tests.
- CI/CD secret management.

## Implementation Result

### Files changed

- Created `scripts/check_med315_credentials.mjs`.
- Updated `scripts/run_med315_smoke.ps1`.
- Updated `tests/ui_smoke/playwright.config.js`.
- Updated `tests/ui_smoke/med315/global-setup.ts`.
- Updated `tests/ui_smoke/med315/shared/auth.ts`.
- Updated `tests/ui_smoke/.env.example`.
- Updated `.gitignore`.
- Updated `README.md`.
- Updated `docs/PROJECT_CONTEXT.md`.
- Updated `docs/ROADMAP.md`.
- Created `tasks/AUTO-002-credential-precheck.md`.

### Credential loading flow

- Existing process environment variables remain the first source of configuration.
- `tests/ui_smoke/.env` is loaded only when the developer creates it locally.
- Loading uses Node's built-in `process.loadEnvFile()`; no dependency was added.
- Canonical username/password variables and their existing aliases remain supported.
- The PowerShell runner sets the selected environment URL before validation, so `-Environment` remains authoritative.
- Direct Playwright execution uses `MED315_BASE_URL`, then `BASE_URL`, then the Staging default after local `.env` loading.

### Pre-check flow

- The PowerShell runner keeps the Production guard first.
- It then invokes `check_med315_credentials.mjs` before changing directory, installing Chromium, or invoking Playwright.
- Missing variables are named without printing values.
- Direct Playwright execution calls `validateMed315Credentials()` at the start of global setup before `chromium.launch()`.
- `playwright test --list` does not execute global setup and therefore remains credential-free.

### `.env` strategy

- No `.env` file was created.
- `tests/ui_smoke/.env` has an explicit Git-ignore rule in addition to the repository's general `.env` rules.
- `.env.example` contains empty credential fields and documented non-secret defaults for company, branch, and Staging URL.
- Authentication state remains separately ignored under `tests/ui_smoke/.auth/`.

### Validation results

- Missing username through the runner: passed; failed before Chromium installation or Playwright execution and named `MED315_USERNAME` plus aliases.
- Missing password through the runner: passed; failed before Chromium installation or Playwright execution and named `MED315_PASSWORD` plus aliases.
- Direct Playwright run without credentials: passed as a negative check; global setup failed in about one second before browser launch.
- Alias compatibility: passed using non-secret static validation markers; no browser or network activity occurred.
- `.env` ignore: passed.
- `.env.example` secret check: passed; credential assignments are empty.
- Production guard: passed; runner rejected Production without `-AllowProduction` before credential processing.
- Syntax checks for the credential script and Playwright config: passed.
- `git diff --check`: passed; only expected Windows line-ending notices were emitted.
- Git security review: passed; no `.env` or authentication state is tracked, and no credential/token/cookie value appears in the changed files.
- Full suite: not run.
- Production tests: not run.

### Discovery

`npx playwright test --list` completed without credentials and discovered 206 tests in 14 files.

### Remaining issues

- AUTO-001 still needs two credentialed Staging subset runs to verify live state creation and reuse.
- The built-in `.env` loader requires a Node runtime with `process.loadEnvFile()`; the current machine uses Node 24.18.0.
- Production read-only enforcement remains a separate P0 task.
