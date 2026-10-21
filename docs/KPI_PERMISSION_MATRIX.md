# MED315 KPI Permission Matrix

## Environment policy

PERM-001 is offline-only. It does not authenticate, open a browser, call MED315, or require a live session. Future permission automation in PERM-002, PERM-003, and PERM-004 is restricted to **QA only**. Staging and Production are forbidden for permission automation.

The machine-readable runtime contract is `KPI_RUNTIME_ENVIRONMENTS = ['QA']`.

## KPI features

Business permissions use semantic feature IDs. Tab numbers are deliberately excluded because UI display order and permission-code order differ.

| Display order | Feature ID | Business label | Permission code |
|---:|---|---|---|
| 1 | `CARD_ADVISORY` | Đề nghị / Tư vấn thẻ | `QHT1002` |
| 2 | `CARE_PRINT` | In phiếu CS/KN | `QHT1001` |
| 3 | `CHECKLIST` | % thực hiện dịch vụ Checklist | `QHT1003` |
| 4 | `FOLLOWUP_CALL` | % Call CSKH tái khám | `QHT1004` |

## Personas and role codes

The matrix contains separate personas for `CEO`, `IT_DIRECTOR`, `GD_CM_NHI`, `GD_CM_SAN`, `TONG_QLVH`, `QLVH_CLUSTER`, `DOCTOR_LEAD`, `DOCTOR`, and `CSKH`. CEO and IT Director intentionally remain separate even though their current business scopes match.

Their role permission codes are `QHT1005` through `QHT1012`, with CEO and IT Director both using `QHT1005` as supplied by the business requirements.

## Access, scope, specialty, and levels

Every persona-feature pair has an explicit `ALLOW` or `DENY` cell. There are 36 cells and no fallback permission.

- `ALLOW` always has a semantic non-`NONE` scope and both `SUMMARY` and `DETAIL` levels.
- `DENY` always has `NONE` scope, no levels, and requires both `uiHidden` and `backendBlocked`.
- `ANY`, `NHI`, and `SAN` model specialty directly. Permission logic does not infer specialty from a branch name.
- “Toàn bộ” means summary and detail within the cell's declared scope. It does not automatically mean all system data.

Distinct scope IDs preserve business differences between system-wide doctor/CSKH data, specialty data, cluster data, managed-branch data, self-assigned doctor visits, CSKH-linked visits, and all calls in the currently active branch.

## Cluster catalog

The typed cluster catalog contains A–N, P, and Q. Cluster O is intentionally absent. Permission codes map sequentially from A=`QHT1013` through Q=`QHT1028` over the approved ID list. Each entry records manager display name, expected clinic count, approved clinic names, and an optional non-secret account reference when supplied.

Manager display names and account references are business metadata, not credentials.

## Doctor Lead source contract

`DoctorLeadAssignment` contains only specialty, normalized branch key, doctor alias, source reference, and active status. It excludes email, phone, and unrelated HR or personal data.

- Nhi source contract: `BS Full Đông Nam Bộ.xlsx`, with `Chi Nhánh` and `Họ và tên` source fields.
- Sản source contract: `Danh sách BS trưởng.xlsx`, with `Địa Chỉ PK` and `BS phụ trách chuyên môn` source fields.

PERM-001 does not copy workbook rows, choose a Sản snapshot, fuzzy-match branches, or create runtime assignments. Normalization belongs to PERM-004.

## Business policy versus runtime profiles

The matrix defines expected business authorization independently of credentials and execution profiles. It contains no usernames, passwords, tokens, cookies, storage state, browser code, API calls, or database access. A later QA-only task will map approved runtime profiles to personas.

## Roadmap

- PERM-002, QA only: feature visibility plus direct/deep-link and backend denial.
- PERM-003, QA only: specialty, cluster, doctor, and CSKH data scopes.
- PERM-004, QA only: extended A–Q coverage, Doctor Lead normalization, and branch mapping.

Staging and Production remain prohibited throughout this permission roadmap.
