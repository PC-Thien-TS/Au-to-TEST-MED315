# Task

HOT-001A – Pregnancy Recommendation Core POC

## Goal

Create a reusable QA/STAGING-only foundation for pregnancy episode, checklist, and doctor recommendation validation, with one 6–11 week exact-set POC.

## Implementation Result

- Added a functional Playwright suite excluded from the existing smoke discovery.
- Reused AUTO-001 authentication and the guarded Playwright fixture.
- Added dynamic fixture resolution from `MED315_PREG_TEST_PATIENT_CODE` through current application APIs.
- Added fail-closed mutation enforcement for exact QA and Staging hosts.
- Implemented current API contracts discovered from the QA application bundle for gestational age, episodes, checklist updates, and doctor recommendations.
- Added normalization and exact-set assertions that detect missing, unexpected, duplicate, completed, and expired recommendations.
- The runtime POC is blocked until a dedicated fixture code, due-date value, and application-format gestational-age value are configured locally. No IDs or patient data are hard-coded.

Current QA application bundle evidence used by the implementation:

- `GET /api/BenhNhanTTC/BenhNhan/{patientCode}` resolves the fixture patient.
- `GET /api/BenhNhanTTC/GetByIDBN?id={idbn}` resolves the pregnancy encounter.
- `GET /api/BenhNhanSan/GetBenhNhanSanByIDBNTTC?idbnttc={idbnttc}` and `PUT /api/BenhNhanSan/UpdateBenhNhanSanByIDBNTTC` read/update gestational state.
- `POST /api/GoiXetNghiemThai` creates an episode only when an application-derived full payload is supplied; the POC does not guess it.
- `GET /api/GoiXetNghiemThai/{idbn}` selects the latest active episode dynamically.
- `GET /api/CheckListDotThai/{idgxnt}?idBnTtc={idbnttc}` reads checklist blocks.
- `PUT /api/CheckListDotThai[?maChiDinh=...]` uses the current checklist fields and history shape observed in the application bundle.
- `GET /api/DanhSachKhuyenNghiKham/GetDanhSachKhuyenNghiSauKham/{idbnttc}` reads the doctor recommendation output.

Validation result: two offline functional checks passed on QA configuration, while the single business POC was skipped before mutation because the dedicated fixture variables are absent. Existing smoke discovery remains 206 tests in 14 files.

## Safety Constraints

- Never run pregnancy mutations on Production.
- Never add pregnancy mutation endpoints to the AUTO-003 allowlist.
- Never print or commit patient identifiers, credentials, tokens, cookies, or storage state.
- Stop before mutation if the 6–11 week block differs from the documented five-service baseline.
