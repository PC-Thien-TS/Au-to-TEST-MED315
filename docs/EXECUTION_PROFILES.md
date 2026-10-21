# MED315 Execution Profiles and Branch Context

## Profile aliases

The typed Profile Catalog is defined in `registry/med315-profiles.ts`. Profiles contain public metadata, compatible role aliases, environments, an `ACTIVE`/`DISABLED` status, plus names of server-side credential variables. They never contain credential values.

`DEFAULT` preserves the existing credential lookup order:

- Username: `MED315_USERNAME`, `MED315_USER`, `API_USER`
- Password: `MED315_PASSWORD`, `MED315_PASS`, `API_PASS`
- Company: `MED315_COMPANY`

The server reads process environment values first and falls back to the existing untracked `tests/ui_smoke/.env`. It does not mutate `process.env` or rewrite `.env`.

## Branch catalog

The branch catalog currently exposes `DEFAULT_BRANCH`. Its value comes from the effective `MED315_BRANCH` configuration, with the existing source default as fallback. Browser requests contain the branch ID; the server resolves the approved MED315 branch value.

The catalog data model supports adding more allowlisted branches with explicit environment compatibility, `ACTIVE`/`DISABLED` status, and optional `clusterId`, specialty and tags. Do not accept free-text branch values from the browser.

## Run contract and isolation

The Control Center submits `profileId`, `branchId`, the registry test ID, environment, and registry-approved parameters. The server checks test roles and environment compatibility, resolves secrets, and passes only these per-run overrides to the child process:

- `MED315_USERNAME`
- `MED315_PASSWORD`
- `MED315_COMPANY` when configured
- `MED315_BRANCH`

Secrets are not stored in the run record, progress, evidence, or UI metadata. Existing Playwright authentication state remains isolated by origin, username, company and branch.

## Production restrictions

Production still requires an ACTIVE, read-only registry test, an environment-compatible profile and branch, UI confirmation, internal `-AllowProduction`, and the unchanged Production Read-only Guard.

## Test-data parameters

The Test Registry remains the only parameter schema. Future functional tests should use non-PII aliases such as `PREG_FIXTURE_01` or `RECEPTION_FIXTURE_01`. Do not request or store patient names, phone numbers, national IDs, or raw patient codes through generic Control Center parameters.

## Adding a profile

Add catalog metadata and credential reference names to `registry/med315-profiles.ts`, then configure the referenced values only in process environment or the ignored local `.env`. Add role/environment compatibility tests. Never commit real values.

The role model accepts the future permission aliases `CEO`, `IT_DIRECTOR`, `GD_CM_NHI`, `GD_CM_SAN`, `TONG_QLVH`, `QLVH_CLUSTER`, `DOCTOR_LEAD`, `DOCTOR`, and `CSKH`. CONTROL-006 defines only the representation and compatibility rule; it does not define accounts or permission assertions.

## Adding a branch

Add a stable branch ID, display name/value source and supported environments to the server-side branch catalog. Keep browser input restricted to the ID and add validation tests for incompatible environments.
