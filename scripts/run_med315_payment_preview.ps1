param([string]$FixtureFile = (Join-Path $PSScriptRoot '..\tests\ui_smoke\.env.qa'))

$ErrorActionPreference = 'Stop'
$playwrightRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\tests\ui_smoke')).Path
function Write-ServiceConfig($stage) {
  Write-Host ("SERVICE_CONFIG {0}: mode={1}; category={2}; name={3}" -f $stage,
    $env:MED315_SERVICE_SELECTION_MODE, $env:MED315_SERVICE_CATEGORY, $env:MED315_SERVICE_NAME)
}
Write-ServiceConfig 'before-env-qa'
if (Test-Path -LiteralPath $FixtureFile -PathType Leaf) {
  foreach ($line in Get-Content -LiteralPath $FixtureFile -Encoding UTF8) {
    if ($line -match '^\s*([A-Z][A-Z0-9_]*)=(.*)$') {
      $name = $Matches[1]
      $value = $Matches[2].Trim()
      if ($value -and -not (Get-Item "Env:$name" -ErrorAction SilentlyContinue).Value) {
        Set-Item -Path "Env:$name" -Value $value
      }
    }
  }
}
$env:MED315_BASE_URL = if ($env:MED315_BASE_URL) { $env:MED315_BASE_URL } else { 'https://devmeta.315healthcare.com' }
$env:MED315_RECEPTION_MODE = 'PAYMENT_PREVIEW'
if (-not $env:MED315_PATIENT_PROFILE) { $env:MED315_PATIENT_PROFILE = 'PEDIATRIC' }
if (-not $env:MED315_SERVICE_SELECTION_MODE) { $env:MED315_SERVICE_SELECTION_MODE = 'FIXED' }
if (-not $env:MED315_SERVICE_CATEGORY) { $env:MED315_SERVICE_CATEGORY = 'Khám bệnh' }
if (-not $env:MED315_SERVICE_NAME) { $env:MED315_SERVICE_NAME = 'Phí khám bệnh' }

Write-ServiceConfig 'before-playwright'
$baseHost = ([uri]$env:MED315_BASE_URL).Host
if ($baseHost -ne 'devmeta.315healthcare.com') {
  throw 'BLOCKED_ENVIRONMENT: MED315_BASE_URL must use devmeta.315healthcare.com.'
}
if ($env:MED315_SERVICE_SELECTION_MODE -cne 'FIXED') {
  throw 'BLOCKED_PRECONDITION: MED315_SERVICE_SELECTION_MODE must be FIXED for this script.'
}
if ($env:MED315_SERVICE_CATEGORY -cne 'Khám bệnh') {
  throw 'BLOCKED_PRECONDITION: MED315_SERVICE_CATEGORY must be exactly Khám bệnh.'
}
if ($env:MED315_SERVICE_NAME -cne 'Phí khám bệnh') {
  throw 'BLOCKED_PRECONDITION: MED315_SERVICE_NAME must be exactly Phí khám bệnh.'
}

if ($env:MED315_APPROVED_SYNTHETIC_PHONES) {
  $phones = @($env:MED315_APPROVED_SYNTHETIC_PHONES -split ',' | ForEach-Object { $_.Trim() })
  if ($phones.Count -ne 2 -or $phones[0] -notmatch '^0\d{9}$' -or
      $phones[1] -notmatch '^0\d{9}$' -or $phones[0] -eq $phones[1]) {
    throw 'BLOCKED_TEST_DATA: MED315_APPROVED_SYNTHETIC_PHONES must contain two distinct HIS-format QA phones.'
  }
} elseif ($env:MED315_QA_NOTIFICATIONS_DISABLED_CONFIRMED -ne 'YES') {
  throw 'BLOCKED_NOTIFICATION_SAFETY: verify QA SMS, ZNS and calls are disabled or mocked; then set MED315_QA_NOTIFICATIONS_DISABLED_CONFIRMED=YES. Random phones are not generated.'
}

foreach ($name in @('MED315_APPROVED_PROFILE_ROOMS_JSON', 'MED315_APPROVED_PATIENT_PROFILES_JSON')) {
  $value = (Get-Item "Env:$name" -ErrorAction SilentlyContinue).Value
  if ($value) {
    try { $null = ConvertFrom-Json -InputObject $value } catch { throw "BLOCKED_TEST_DATA: $name is invalid JSON." }
  }
}

Write-Host 'Preflight PASS: QA host and notification safety verified; starting one PAYMENT_PREVIEW test.'
Push-Location $playwrightRoot
try {
  & npx --no-install playwright test med315/reception/reception-create-patient-success.spec.ts --grep PAYMENT_PREVIEW --headed --workers=1 --retries=0 --trace=off
  exit $LASTEXITCODE
} finally { Pop-Location }
