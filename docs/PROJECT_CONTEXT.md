# MED315 Automation Project Context

## Purpose

This document is the canonical context for the MED315 web automation repository. Read it before analyzing or changing the project so routine tasks do not require another full repository review.

The current goal is to provide fast, repeatable browser smoke coverage for MED315 across QA, Staging, and Production. The existing suite primarily verifies that users can authenticate, navigate to MED315 modules, open screens and tabs, and avoid obvious fatal UI errors. Production use must remain read-only.

The next stage is to improve reliability, execution safety, reporting, and runner ergonomics before expanding into functional business workflows.

## Repository Scope

The active repository is:

```text
F:\ai-test-system\med315-web-tests
```

The parent `F:\ai-test-system\README.md` describes a larger historical AI Test System, but the corresponding backend, orchestrator, knowledge-base, and API source are not present in the current workspace. Do not assume those documented components are available.

Current repository structure:

```text
med315-web-tests/
├── dashboard/                       # Local Next.js result dashboard
│   ├── app/                         # App Router UI
│   ├── components/                  # Dashboard and UI components
│   ├── lib/                         # Types and utility functions
│   └── public/
│       └── med315-smoke-latest.json # Latest converted smoke result
├── scripts/
│   ├── build_med315_dashboard_result.mjs
│   ├── enable_med315_chrome_access.ps1
│   ├── record_med315_reception.ps1
│   └── run_med315_smoke.ps1
├── tests/ui_smoke/
│   ├── med315/
│   │   ├── shared/                  # Authentication, navigation, routes, test data
│   │   └── smoke/                   # 14 Playwright spec files
│   ├── .env.example
│   ├── package.json
│   └── playwright.config.js
├── artifacts/                       # Generated reports, screenshots and traces; ignored
├── docs/                            # Project context, rules and roadmap
├── tasks/                           # Task templates
└── README.md
```

## Tech Stack

### Test automation

- Playwright Test `^1.54.2`
- TypeScript test files
- Chromium in headless mode by default
- PowerShell orchestration on Windows
- Playwright JSON and JUnit reporters

### Dashboard

- Next.js `^16.2.3`
- React and React DOM `^18.3.0`
- TypeScript `^5.4.0`
- Tailwind CSS `^3.4.0`
- Lucide React icons
- Static JSON as the data source; there is no dashboard backend or database

## Environments

| Environment | Base URL | Runner behavior |
|---|---|---|
| QA | `https://devmeta.315healthcare.com` | Explicitly selected with `-Environment QA` |
| STAGING | `https://phongkham-stag.315healthcare.com` | Default runner environment |
| PRODUCTION | `https://phongkham.315healthcare.com` | Requires `-Environment PRODUCTION -AllowProduction` |

The base URL used by tests comes from `MED315_BASE_URL`, then `BASE_URL`, and otherwise defaults to Staging.

## Playwright Smoke Suite

The suite contains 206 cases across 14 spec files under `tests/ui_smoke/med315/smoke`.

| Module | Cases | Spec file |
|---|---:|---|
| Login | 1 | `01-login.spec.ts` |
| System | 10 | `02-system.spec.ts` |
| Customer / Reception | 11 | `03-customer-reception.spec.ts` |
| Cashier | 9 | `04-cashier.spec.ts` |
| Clinic | 13 | `05-clinic.spec.ts` |
| Warehouse | 32 | `06-warehouse.spec.ts` |
| Clinical Services | 8 | `07-clinical-services.spec.ts` |
| Pharmacy | 11 | `08-pharmacy.spec.ts` |
| Vaccine | 4 | `09-vaccine.spec.ts` |
| Lookup | 5 | `10-lookup.spec.ts` |
| Reports | 49 | `11-reports.spec.ts` |
| Master Data | 28 | `12-master-data.spec.ts` |
| SMS / ZNS | 9 | `13-sms-zns.spec.ts` |
| Other | 16 | `14-other.spec.ts` |
| **Total** | **206** | |

The Reports total consists of 48 screen-opening cases and one Excel export case.

Screen lists live in `tests/ui_smoke/med315/shared/smoke-data.ts`. Menu, page, nested link, and tab mappings live in `tests/ui_smoke/med315/shared/screen-routes.ts`.

Most cases perform these checks:

1. Authenticate through the MED315 login page.
2. Open the expected sidebar menu.
3. Open the target page or nested tab.
4. Verify the expected navigation element is visible or selected.
5. Check that the rendered body does not contain known fatal error text such as `Internal Server Error`, `Application Error`, `502 Bad Gateway`, or `503 Service Unavailable`.

The suite does not currently validate complete business outcomes. The only deeper interaction is an optional revenue-report Excel download that may select a summary tab, run a search, and initiate a download.

## Authentication

Authentication is implemented in `tests/ui_smoke/med315/shared/auth.ts`.

Credential lookup order:

```text
Username: MED315_USERNAME -> MED315_USER -> API_USER
Password: MED315_PASSWORD -> MED315_PASS -> API_PASS
```

Additional configuration:

```text
MED315_COMPANY  default: Công ty Cổ phần Y tế Chấn Văn
MED315_BRANCH   default: Lý Thường Kiệt - Nhi Full
MED315_BASE_URL default: Staging URL
```

Local developers may set these values in the current process or create an untracked `tests/ui_smoke/.env` from `.env.example`. The Playwright config loads that file with Node's built-in `process.loadEnvFile()`; no `dotenv` dependency is used. Existing process variables take precedence. The PowerShell runner's `-Environment` selection sets `MED315_BASE_URL` explicitly and therefore takes precedence over the local file.

`MED315_USERNAME` and `MED315_PASSWORD` are required to execute tests. Their existing aliases remain supported. Company, branch, and base URL have documented defaults.

Playwright global setup now prepares an environment- and identity-specific `storageState` before tests run. It validates an existing state by opening MED315 and checking the authenticated layout. If state is missing, malformed, or expired, global setup performs the complete UI login once and saves the refreshed state.

Every test context loads that state. The existing `loginMed315(page)` calls remain in all 206 cases to preserve their structure, but the helper now opens MED315 and verifies the reused authenticated session instead of filling and submitting the login form again.

State files are stored under `tests/ui_smoke/.auth/`. Their filenames contain the target hostname plus a non-reversible hash of the origin, username, company, and branch. This prevents state reuse across QA, Staging, Production, users, companies, or branches. The directory is Git-ignored because state files contain sensitive cookies or tokens.

The PowerShell runner invokes `scripts/check_med315_credentials.mjs` before installing Chromium or invoking Playwright. Direct Playwright runs perform the same validation at the beginning of global setup, before `chromium.launch()`. Playwright does not execute global setup for `--list`, so discovery remains available without credentials.

## Playwright Configuration

Current defaults in `tests/ui_smoke/playwright.config.js`:

```text
Timeout:      60 seconds per test
Retries:      0
Workers:      1
Headless:     true
Global setup: validates or creates environment-specific authentication state
StorageState: tests/ui_smoke/.auth/<host>-<identity-hash>.json
Screenshots:  only on failure
Traces:       retained on failure
Video:        disabled
Viewport:     explicitly set to 1440x900 during login
```

The PowerShell runner can override workers and retries and can request Playwright headed mode. If omitted, the runner preserves the config defaults of one worker, zero retries, and headless execution.

## PowerShell Runner

The main runner is `scripts/run_med315_smoke.ps1`.

It currently:

- Accepts `QA`, `STAGING`, or `PRODUCTION`.
- Defaults to `STAGING`.
- Requires `-AllowProduction` for Production.
- Sets `MED315_BASE_URL` for the selected environment.
- Loads local credentials from process variables or `tests/ui_smoke/.env`.
- Validates required credentials before installing Chromium or starting Playwright.
- Sets a common artifact output directory.
- Installs Playwright Chromium before each run.
- Runs all 14 smoke spec files by default or one selected friendly module name.
- Accepts validated worker and retry counts and an optional headed mode.
- Converts the Playwright JSON report into dashboard JSON.
- Returns the Playwright process exit code.
- Restores the previous base URL and artifact-directory environment variables.

Module selection, worker overrides, retries, and headed mode still use the same JSON/JUnit and dashboard conversion pipeline. The runner does not currently support selecting multiple modules, tags, or shards.

Running Playwright directly bypasses the runner's Production confirmation and does not update the dashboard JSON automatically.

## Reports and Artifacts

Playwright produces:

- Console list output.
- `playwright-report.json`.
- `playwright-junit.xml`.
- Failure screenshots.
- Retained trace ZIP files.
- Test output directories.

The default location is:

```text
artifacts/test-results/ui-smoke
```

Artifacts are ignored by Git. Direct Playwright runs may overwrite the latest raw report. The dashboard is updated only when the conversion script runs.

Each conversion writes an individual `dashboard/public/runs/<runId>.json` record, updates the backward-compatible `med315-smoke-latest.json`, and updates the compact `med315-smoke-history.json` index. History retains the 30 newest records and removes only older run JSON files; external screenshots and traces are not deleted.

The report converter is `scripts/build_med315_dashboard_result.mjs`. It groups cases by module and writes:

```text
dashboard/public/med315-smoke-latest.json
dashboard/public/med315-smoke-history.json
dashboard/public/runs/<runId>.json
```

Known report limitations:

- Timeout is not represented as a distinct dashboard status.
- Artifact metadata is captured, but the dashboard does not provide usable screenshot or trace links.
- Local history is intentionally limited to 30 runs and has no long-term archive or trend aggregation.

## Dashboard

The dashboard is a local Next.js application under `dashboard/`.

It displays:

- Target environment.
- Overall status.
- Passed and failed counts.
- Aggregate duration.
- Module-level counts and status.
- Failed test names, error messages, and stack details.

It reads `public/med315-smoke-latest.json` and the generated history index with `cache: no-store`. Selecting a history row loads its individual run detail. It has no API, database, authentication, trend chart, realtime updates, or filtering.

Run it with:

```powershell
cd F:\ai-test-system\med315-web-tests\dashboard
npm run dev
```

Then open `http://localhost:3000`.

## Production Safety

Production now has two independent safeguards:

- **Runner approval guard:** the PowerShell runner blocks Production unless `-AllowProduction` is supplied.
- **Playwright network guard:** every global-setup and test browser context detects Production from the exact effective hostname `phongkham.315healthcare.com` and enforces a centralized read-only policy. This also applies to direct `npx playwright test` execution.

The network guard:

- Allows `GET`, `HEAD`, and `OPTIONS`.
- Allows a centralized exact endpoint/method list for reviewed session, audit, warning-query, and permission-check operations.
- Aborts unknown `POST`, `PUT`, `PATCH`, and `DELETE` requests before they reach the server.
- Fails the test with `Production read-only guard blocked request`, method, and pathname.
- Never includes query strings, request bodies, headers, cookies, tokens, or credentials in its error.
- Does not install routes or change request behavior for QA and Staging.

The current allowlist was based on observed Staging login, navigation, revenue-report query, and Excel-export traffic. Any new legitimate non-GET read-only endpoint must be reviewed and added explicitly. A blocked automatic Production request is a safety failure and must not be bypassed casually.

The application was observed sending `PUT /api/DiemThuong/UpdateDiemNamTruoc` after a fresh login. This is not allowlisted because it appears to update business data. A fresh Production login that triggers it will fail safe even if the authentication request itself succeeds.

## Existing Capabilities

- Automated MED315 authentication.
- Environment- and identity-specific Playwright `storageState` reuse.
- Automatic recreation of missing, malformed, or expired authentication state.
- Secure local `.env` loading through Node without an added package.
- Fail-fast credential validation in both the runner and direct Playwright execution.
- Configurable company and branch selection.
- Coverage for 206 screen and tab checks.
- Centralized screen data and navigation mappings.
- Detection of common fatal UI error messages.
- Optional report Excel download verification.
- QA, Staging, and guarded Production runner targets.
- Centralized Production read-only network enforcement for runner and direct Playwright execution.
- JSON and JUnit reporting.
- Failure screenshots and traces.
- Local summary dashboard.
- Static dashboard run history with selectable details and 30-run retention.
- Playwright code generation helper for reception flows.
- Chrome local-network permission helper.
- CLI worker override for parallel execution.
- Runner module selection with friendly names, configurable workers/retries, and optional headed mode.
- Separate QA/STAGING pregnancy functional foundation with dynamic IDs, exact-set recommendation assertions, and fail-closed mutation helpers.

## Capabilities Not Yet Implemented

- Runner-level multi-module selection, tags, or shard selection.
- Functional form validation.
- Create, update, delete, and state-transition tests in safe environments.
- End-to-end business workflows across modules.
- Runtime-verified pregnancy recommendation POC; local dedicated fixture configuration is still required.
- Test-data setup, isolation, cleanup, or synthetic-data conventions.
- Multi-role and permission-matrix testing.
- API contract, schema, and UI/API consistency testing.
- Database verification.
- Visual regression, accessibility, performance, or security testing.
- CI/CD execution.
- Flaky-test classification and controlled retry policy.
- Long-term historical storage and trend analysis beyond the 30-run local retention window.
- Dashboard filters or direct artifact viewing.

## Technical Debt and Known Issues

1. Every case still opens the MED315 root page and verifies authentication, although it no longer repeats the full UI login flow.
2. The safe runner default remains one worker; QC must choose higher parallelism explicitly.
3. Large spec files, especially Reports, cannot fully benefit from file-level parallelism without restructuring or explicit parallel mode.
4. Local `.env` loading relies on Node's built-in `process.loadEnvFile()` and therefore requires a Node version that provides that API; the current local runtime is Node 24.
5. Production read-only enforcement depends on a reviewed exact allowlist; newly introduced legitimate non-GET read operations will fail until reviewed.
6. A fresh Production login currently appears to trigger a business-data update request, which the guard intentionally blocks and reports.
7. The smoke assertions are shallow and do not verify business correctness or API responses.
8. There are no test tags or formal smoke/regression/functional suite boundaries.
9. Timeout is folded into failed status rather than displayed separately.
10. Runner executions update latest and history; direct Playwright CLI runs still leave dashboard data stale until conversion is invoked.
12. Artifact paths are displayed as metadata but are not exposed as working dashboard links.
13. There is no standardized test-data ownership or cleanup strategy.
14. Retries are disabled and there is no distinction between product defects, environment failures, and flaky automation.
15. The parent workspace README describes source that is absent, which can mislead future analysis.
16. `tests/ui_smoke/prod-login-smoke.png` is currently an untracked local file and is unrelated to the documentation changes.

## Current Operating Guidance

- Use the PowerShell runner for normal environment runs and dashboard generation.
- Use the PowerShell runner for single-module and worker/retry overrides; use direct Playwright commands only for unsupported tooling such as last-failed reruns.
- Do not run the complete 206-case suite unless a task or release check explicitly requires it.
- Keep Production execution read-only and avoid mutation tests entirely.
- Do not store credentials in tracked files; provide them through environment variables.
- If local persistence is needed, copy `tests/ui_smoke/.env.example` to `tests/ui_smoke/.env`; never commit the resulting file.
- Never commit files under `tests/ui_smoke/.auth/`; they contain reusable session material.
- Consult `docs/CODEX_RULES.md` before making repository changes.
- Use `docs/ROADMAP.md` to select improvements in the agreed priority order.
