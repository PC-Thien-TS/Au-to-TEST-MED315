param([string]$FixtureFile = (Join-Path $PSScriptRoot '..\tests\ui_smoke\.env.qa'), [switch]$PreflightOnly)

$ErrorActionPreference = 'Stop'
$playwrightRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\tests\ui_smoke')).Path
$expectedCategory = 'Kh' + [char]0x00E1 + 'm b' + [char]0x1EC7 + 'nh'
$expectedService = 'Ph' + [char]0x00ED + ' kh' + [char]0x00E1 + 'm b' + [char]0x1EC7 + 'nh'
if (-not (Test-Path -LiteralPath $FixtureFile -PathType Leaf)) {
  throw 'BLOCKED_PRECONDITION: tests/ui_smoke/.env.qa is required for FULL_E2E.'
}
$qaValues = @{}
foreach ($line in Get-Content -LiteralPath $FixtureFile -Encoding UTF8) {
  if ($line -match '^\s*([A-Z][A-Z0-9_]*)=(.*)$') {
    $qaValues[$Matches[1]] = $Matches[2].Trim()
  }
}
foreach ($name in $qaValues.Keys) {
  if ($qaValues[$name]) {
    Set-Item -Path "Env:$name" -Value $qaValues[$name]
  }
}
# Safety inputs must come from the persistent QA file, not a previous terminal.
$qaNotifications = $qaValues['MED315_QA_NOTIFICATIONS_DISABLED_CONFIRMED']
$qaPhones = $qaValues['MED315_APPROVED_SYNTHETIC_PHONES']
Set-Item -Path 'Env:MED315_QA_NOTIFICATIONS_DISABLED_CONFIRMED' -Value $qaNotifications
Set-Item -Path 'Env:MED315_APPROVED_SYNTHETIC_PHONES' -Value $qaPhones
$env:MED315_RECEPTION_MODE = 'FULL_E2E'
if (-not $env:MED315_BASE_URL) { $env:MED315_BASE_URL = 'https://devmeta.315healthcare.com' }
if (-not $env:MED315_PATIENT_PROFILE) { $env:MED315_PATIENT_PROFILE = 'PEDIATRIC' }
if (-not $env:MED315_SERVICE_SELECTION_MODE) { $env:MED315_SERVICE_SELECTION_MODE = 'FIXED' }
if (-not $env:MED315_SERVICE_CATEGORY) { $env:MED315_SERVICE_CATEGORY = $expectedCategory }
if (-not $env:MED315_SERVICE_NAME) { $env:MED315_SERVICE_NAME = $expectedService }
Write-Host ("SERVICE_CONFIG: mode={0}; category={1}; name={2}" -f $env:MED315_SERVICE_SELECTION_MODE,
  $env:MED315_SERVICE_CATEGORY, $env:MED315_SERVICE_NAME)

if (([uri]$env:MED315_BASE_URL).Host -cne 'devmeta.315healthcare.com') {
  throw 'BLOCKED_ENVIRONMENT: MED315_BASE_URL must use devmeta.315healthcare.com.'
}
$missing = @()
if ($qaPhones) {
  $phones = @($qaPhones -split ',' | ForEach-Object { $_.Trim() })
  if ($phones.Count -ne 2 -or $phones[0] -notmatch '^0\d{9}$' -or
      $phones[1] -notmatch '^0\d{9}$' -or $phones[0] -eq $phones[1]) {
    $missing += 'MED315_APPROVED_SYNTHETIC_PHONES=<QA_PHONE_1>,<QA_PHONE_2> (two distinct, controlled 10-digit QA fixtures)'
  }
} elseif ($qaNotifications -cne 'YES') {
  $missing += 'MED315_QA_NOTIFICATIONS_DISABLED_CONFIRMED=YES (only after verifying QA SMS/ZNS/calls are disabled or mocked), or configure MED315_APPROVED_SYNTHETIC_PHONES with two controlled QA fixtures'
}
if ($missing.Count) { throw ('BLOCKED_PRECONDITION: missing ' + ($missing -join '; ')) }
if ($env:MED315_SERVICE_SELECTION_MODE -cne 'FIXED' -or
    $env:MED315_SERVICE_CATEGORY -cne $expectedCategory -or
    -not $env:MED315_SERVICE_NAME) {
  throw 'BLOCKED_TEST_DATA: FULL_E2E requires FIXED / Khám bệnh / a configured service name.'
}

Write-Host 'Preflight PASS: QA host and safe phone source.'
if ($PreflightOnly) { return }
Write-Host 'Starting exactly one CASH FULL_E2E test.'
Push-Location $playwrightRoot
try {
  & npx --no-install playwright test med315/reception/reception-create-patient-success.spec.ts --grep 'FULL_E2E - CASH receipt verified in HIS' --headed --workers=1 --retries=0 --trace=off
  exit $LASTEXITCODE
} finally { Pop-Location }
