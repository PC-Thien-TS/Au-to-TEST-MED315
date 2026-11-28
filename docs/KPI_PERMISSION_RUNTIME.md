# KPI Permission Runtime

## Safety boundary

KPI permission automation runs on QA only at `https://devmeta.315healthcare.com`. The permission runner, Registry entry, profile catalog, and Playwright global setup all exclude Staging and Production. A non-QA environment or origin fails before the permission browser setup runs.

## Profiles and configuration

Nine semantic profiles bind one-to-one to the PERM-001 personas: `PERM_CEO`, `PERM_IT_DIRECTOR`, `PERM_GD_CM_NHI`, `PERM_GD_CM_SAN`, `PERM_TONG_QLVH`, `PERM_QLVH_CLUSTER_A`, `PERM_DOCTOR_LEAD`, `PERM_DOCTOR`, and `PERM_CSKH`.

Each profile uses server-side references following `MED315_QA_<PROFILE_ID>_USERNAME`, `_PASSWORD`, and `_COMPANY`. `MED315_QA_KPI_DASHBOARD_PATH` is also required until QA discovery establishes an authoritative route. Missing values make the profile `NOT_CONFIGURED`; the Control Center does not offer it and the backend cannot silently substitute `DEFAULT`.

Credentials remain in process environment or the ignored local `.env`. Browser metadata contains only safe profile identity, persona, compatibility, and configured status.

## Semantic feature contract

`registry/kpi-permission-runtime.ts` maps the four PERM-001 feature IDs to their supplied accessible names. Tests never use tab numbers. Deep links and backend endpoints remain `UNKNOWN` until they can be observed using a correctly configured QA persona.

For ALLOW, the UI contract requires a visible, enabled, actionable tab/link/button and successfully selects it. For DENY, no actionable feature control may exist in the rendered accessibility tree.

## Forbidden access

DENY requires both UI and backend enforcement. A hidden tab alone is not a security pass. Backend outcomes are:

- `PASS`: an approved read-only probe is explicitly denied, returns 401/403, or returns an intentionally empty/filtered response.
- `FAIL`: protected data is returned or denial cannot be established.
- `NOT_PROBED_SAFE_ENDPOINT_UNKNOWN`: no endpoint has yet been confirmed read-only. This is not PASS.

No endpoint is currently classified `READ_ONLY_CONFIRMED`, so PERM-002 does not replay requests. QA discovery must establish method, path, request semantics, and absence of mutation before a later probe is enabled.

## Evidence and data

The permission Playwright configuration reuses existing screenshots, retained traces, progress, and evidence reporters. Test names include persona, semantic feature ID, and expected access. Evidence must not contain credentials, cookies, tokens, protected payloads, or patient PII.

## PERM-003 boundary

PERM-002 verifies whether a persona can access a feature. Specialty, cluster, doctor ownership, CSKH linkage, and current-branch row scope remain PERM-003 work and QA-only.
