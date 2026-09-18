# Task

AUTO-003 – Production Read-only Enforcement

## Goal

Add a centralized Playwright network guard so MED315 Production smoke tests cannot accidentally send requests that mutate business data, including when Playwright is run directly without the PowerShell runner.

## Background

The PowerShell runner requires `-AllowProduction`, but direct Playwright execution can bypass that wrapper. The smoke suite is primarily read-only, yet no context-level network enforcement existed before this task.

## Requirements

1. Detect Production from the effective target hostname `phongkham.315healthcare.com`.
2. Do not classify QA or Staging as Production.
3. Allow normal safe HTTP methods and narrowly reviewed non-GET requests needed by authentication and read-only smoke behavior.
4. Block unknown `POST`, `PUT`, `PATCH`, and `DELETE` requests on Production before they reach the server.
5. Fail the test with method and pathname only; do not expose headers, query strings, bodies, cookies, tokens, or credentials.
6. Apply the same guard to global authentication setup and every test context.
7. Do not change QA or Staging network behavior.
8. Preserve AUTO-001 session reuse, AUTO-002 credential pre-check, and all 206 cases.

## Files likely affected

- `tests/ui_smoke/med315/shared/production-readonly.js`
- `tests/ui_smoke/med315/shared/test.ts`
- `tests/ui_smoke/med315/global-setup.ts`
- `tests/ui_smoke/med315/smoke/*.spec.ts`
- `scripts/tests/production-readonly.test.cjs`
- `docs/PROJECT_CONTEXT.md`
- `docs/ROADMAP.md`
- `tasks/AUTO-003-production-readonly.md`

## Acceptance Criteria

- Direct Playwright execution targeting Production installs the guard.
- Mutation requests are aborted before reaching the server.
- Known authentication and read-only operations remain explicitly allowed.
- Unknown mutating requests fail safe.
- QA and Staging are unchanged.
- Test discovery remains 206 cases.
- Offline tests cover detection, classification, blocking, error redaction, and non-Production behavior.
- No Production request is sent during implementation or verification.

## Safety Constraints

- Do not run Production.
- Do not send verification requests to Production.
- Do not run mutation tests against any live environment.
- Do not run the full 206-case suite.
- Do not commit or push.

## Tests Required

- Offline policy unit tests.
- Offline fake-route blocking verification.
- Playwright test discovery.
- Config and AUTO-001/AUTO-002 static regression checks.
- Git secret/session safety review.

## Out of Scope

- Proving every MED315 endpoint is read-only.
- Running the complete suite on Production.
- Adding mutation test coverage.
- Reworking the PowerShell Production approval flow.

## Implementation Result

### Files changed

- Created `tests/ui_smoke/med315/shared/production-readonly.js`.
- Created `tests/ui_smoke/med315/shared/test.ts`.
- Updated `tests/ui_smoke/med315/global-setup.ts`.
- Updated imports in all 14 smoke spec files to use the guarded fixture.
- Created `scripts/tests/production-readonly.test.cjs`.
- Updated `docs/PROJECT_CONTEXT.md`.
- Updated `docs/ROADMAP.md`.
- Created `tasks/AUTO-003-production-readonly.md`.

### Guard architecture

- A single policy module owns Production detection, exact allowlist classification, blocking, and sanitized errors.
- Global authentication setup installs the guard on both existing-state validation contexts and fresh-login contexts.
- An automatic custom Playwright fixture installs the same guard on every smoke test context.
- The 14 specs only change their `test`/`expect` import source; test titles, data, and business steps remain unchanged.

### Production detection

- Detection uses the effective base URL hostname.
- Only exact hostname `phongkham.315healthcare.com` enables the guard.
- `phongkham-stag.315healthcare.com`, `devmeta.315healthcare.com`, suffix lookalikes, and malformed URLs do not enable it.

### Request classification

- `GET`, `HEAD`, and `OPTIONS` are allowed.
- Reviewed non-GET operations are matched by exact method and pathname.
- Reviewed non-GET operations must also target the exact Production hostname; cross-origin mutations are blocked.
- All other Production methods, including unknown `POST`, `PUT`, `PATCH`, and `DELETE`, are blocked fail-safe.
- QA and Staging return an allow decision without installing a route.

### Reviewed allowlist

- `POST /api/Auth/login` — authentication session creation.
- `POST /api/Auth/refresh-token` — authentication session refresh.
- `POST /api/Auth/refreshToken` — authentication session refresh variant.
- `POST /api/LogLichSu/AddLogLichSu` — audit/navigation logging.
- `POST /api/NguoiDung/CanhBaoMoCa` — shift-opening warning query.
- `PUT /api/PhanQuyenHeThong/CheckPhanQuyenNguoiDung` — permission check.

The observed Staging login request `PUT /api/DiemThuong/UpdateDiemNamTruoc` is deliberately blocked because it is a potential business mutation. It remains blocked by the Production fail-safe policy pending backend/business confirmation.

### Failure behavior

- The route calls `abort('blockedbyclient')` and never calls `continue()` for a blocked request.
- The fixture/global setup later throws `ProductionReadOnlyGuardError`.
- The error contains only `Production read-only guard blocked request`, HTTP method, and pathname.
- Query strings, headers, bodies, tokens, cookies, and credentials are excluded.

### Tests executed

- Observed method and pathname only for one Staging login and one Staging revenue-report/export flow before implementation; no sensitive request data was logged.
- Ran `node --test scripts/tests/production-readonly.test.cjs`.
- Ran JavaScript syntax checks for policy, tests, and Playwright config.
- Ran `npx playwright test --list`.
- Ran `git diff --check`.
- No Production request, Production test, mutation test, or full smoke suite was run.

### Test results

- Offline policy tests: 6 passed, 0 failed.
- Exact Production detection: passed.
- QA/Staging exclusion: passed.
- Safe authentication/read-only classification: passed.
- Representative POST/PUT/PATCH/DELETE and unknown mutation blocking: passed.
- Abort-before-send behavior: passed.
- Sanitized failure message: passed.
- Playwright discovery: 206 tests in 14 files.
- AUTO-001 storageState/global-setup configuration: passed static regression checks.
- AUTO-002 credential pre-check and runner ordering: passed.
- All 14 specs use the guarded fixture: passed.
- Service workers are blocked in test and global-setup contexts so requests cannot bypass context-level routing: passed.
- Git diff check: passed; only expected Windows line-ending notices were emitted.
- Git security review: passed; no configured secret appears in the diff and neither `.env` nor auth state is tracked.

### Remaining risks

- Production was intentionally not contacted, so the allowlist has not been validated against live Production traffic.
- MED315 may add legitimate non-GET read-only endpoints; these will fail safe until explicitly reviewed.
- A fresh login was observed to trigger `PUT /api/DiemThuong/UpdateDiemNamTruoc`; the guard blocks it, so fresh Production authentication may fail the smoke run until application behavior or the safety decision is reviewed.
