# MED315 Web Playwright Tests

Source tối giản chỉ để test web MED315 bằng Playwright.
Có kèm dashboard local để xem kết quả sau mỗi lần chạy, không cần FastAPI/backend riêng.

## Environments

- QA: `https://devmeta.315healthcare.com/`
- Staging: `https://phongkham-stag.315healthcare.com/`
- Production: `https://phongkham.315healthcare.com/`

Mặc định chỉ chạy Staging. Production bị chặn, chỉ chạy khi release và có yêu cầu rõ.

## Cấu trúc

- `tests/ui_smoke/med315/smoke`: smoke suite 01–14, tổng cộng 206 cases.
- `tests/ui_smoke/med315/shared`: login, navigation helper, route map.
- `scripts/run_med315_smoke.ps1`: chạy smoke trên QA/Staging/Production protected.
- `scripts/build_med315_dashboard_result.mjs`: chuyển Playwright JSON report thành dữ liệu cho dashboard.
- `scripts/record_med315_reception.ps1`: mở Playwright codegen để record luồng mới.
- `scripts/enable_med315_chrome_access.ps1`: hỗ trợ Chrome allow local network nếu cần.
- `dashboard`: Next.js dashboard đọc `dashboard/public/med315-smoke-latest.json`.

## Cài đặt

```powershell
cd F:\ai-test-system\med315-web-tests\tests\ui_smoke
npm install
npx playwright install chromium

cd F:\ai-test-system\med315-web-tests\dashboard
npm install
```

## Credential local

Ưu tiên cấu hình credential trong biến môi trường của PowerShell như các ví dụ bên dưới. Hoặc copy `tests/ui_smoke/.env.example` thành `tests/ui_smoke/.env` và điền giá trị local. File `.env` được Git ignore và không được commit.

Các biến bắt buộc:

- `MED315_USERNAME`
- `MED315_PASSWORD`

Các biến tùy chọn có giá trị mặc định trong `.env.example`:

- `MED315_COMPANY`
- `MED315_BRANCH`
- `MED315_BASE_URL`

Aliases cũ `MED315_USER` / `API_USER` và `MED315_PASS` / `API_PASS` vẫn được hỗ trợ. Biến môi trường đã có trong process được ưu tiên hơn giá trị trong `.env`.

Runner kiểm tra credential trước khi cài Chromium hoặc khởi động Playwright.
Khi dùng runner, tham số `-Environment` quyết định URL và được ưu tiên hơn `MED315_BASE_URL` trong `.env`. Khi chạy `npx playwright test` trực tiếp, `MED315_BASE_URL` trong process hoặc `.env` được sử dụng.

## Chạy smoke trên Staging

```powershell
cd F:\ai-test-system\med315-web-tests
$env:MED315_USERNAME = Read-Host "Tài khoản MED315"
$secret = Read-Host "Mật khẩu MED315" -AsSecureString
$env:MED315_PASSWORD = [System.Net.NetworkCredential]::new('', $secret).Password
.\scripts\run_med315_smoke.ps1 -Environment STAGING
```

Sau khi chạy xong, dashboard result sẽ được cập nhật tại:

```text
dashboard/public/med315-smoke-latest.json
```

Mỗi lần chạy cũng tạo một run record riêng dưới `dashboard/public/runs/` và cập nhật `dashboard/public/med315-smoke-history.json`. Dashboard giữ tối đa 30 run gần nhất; các file history này là runtime data và được Git ignore.

## Mở dashboard

```powershell
cd F:\ai-test-system\med315-web-tests\dashboard
npm run dev
```

Mở:

```text
http://localhost:3000
```

Khu vực **Run History** hiển thị environment, module đã chọn, trạng thái, counts, duration và timestamp. Chọn một dòng để xem chi tiết run đó. Dòng đầu tiên được đánh dấu `Latest`.

## Chạy smoke trên QA

```powershell
.\scripts\run_med315_smoke.ps1 -Environment QA
```

## Chọn module và tốc độ chạy

Runner mặc định chạy tất cả module với 1 worker, 0 retry và headless. QC có thể chọn module bằng tên mà không cần nhớ tên spec:

```powershell
.\scripts\run_med315_smoke.ps1 -Environment STAGING -Module Warehouse
.\scripts\run_med315_smoke.ps1 -Environment STAGING -Module Reception -Workers 4
.\scripts\run_med315_smoke.ps1 -Environment QA -Module Reports -Workers 2 -Retries 1
.\scripts\run_med315_smoke.ps1 -Environment STAGING -Module Clinic -Headed
```

Module hỗ trợ: `All`, `Login`, `System`, `Reception`, `Cashier`, `Clinic`, `Warehouse`, `ClinicalServices`, `Pharmacy`, `Vaccine`, `Lookup`, `Reports`, `MasterData`, `SmsZns`, `Other`.

`Workers` phải từ 1 trở lên. `Retries` phải từ 0 trở lên. Kết quả JSON/JUnit, artifact và dashboard vẫn được cập nhật cho lần chạy module.

## Production

Chỉ chạy sau release và khi có yêu cầu rõ:

```powershell
.\scripts\run_med315_smoke.ps1 -Environment PRODUCTION -AllowProduction -Module Login
```

## Record luồng tiếp nhận trên Staging

```powershell
.\scripts\record_med315_reception.ps1 -Environment STAGING
```

## Pregnancy Recommendation POC (QA/STAGING only)

HOT-001A nằm trong functional suite riêng và không làm thay đổi 206 smoke cases. Cấu hình local ba biến fixture trong `tests/ui_smoke/.env`: `MED315_PREG_TEST_PATIENT_CODE`, `MED315_PREG_TEST_DUE_DATE`, và `MED315_PREG_TEST_GESTATIONAL_AGE`. Không dùng dữ liệu bệnh nhân Production.

```powershell
cd tests\ui_smoke
$env:MED315_BASE_URL = 'https://devmeta.315healthcare.com'
npm run pregnancy:poc
```

Mutation helper tự từ chối mọi hostname ngoài QA và Staging. Nếu fixture hoặc baseline năm dịch vụ của block 6–11 tuần không phù hợp, POC dừng trước mutation hoặc báo discrepancy thay vì tự điều chỉnh expected result.
