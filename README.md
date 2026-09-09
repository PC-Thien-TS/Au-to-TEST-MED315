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

## Mở dashboard

```powershell
cd F:\ai-test-system\med315-web-tests\dashboard
npm run dev
```

Mở:

```text
http://localhost:3000
```

## Chạy smoke trên QA

```powershell
.\scripts\run_med315_smoke.ps1 -Environment QA
```

## Production

Chỉ chạy sau release và khi có yêu cầu rõ:

```powershell
.\scripts\run_med315_smoke.ps1 -Environment PRODUCTION -AllowProduction
```

## Record luồng tiếp nhận trên Staging

```powershell
.\scripts\record_med315_reception.ps1 -Environment STAGING
```
