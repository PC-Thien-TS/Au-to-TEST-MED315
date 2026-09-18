[CmdletBinding()]
param(
  [ValidateSet('QA', 'STAGING', 'PRODUCTION')]
  [string]$Environment = 'STAGING',
  [switch]$AllowProduction
)

$ErrorActionPreference = 'Stop'

$uiSmoke = Join-Path $PSScriptRoot '..\tests\ui_smoke'
$reportDir = Join-Path $PSScriptRoot '..\artifacts\test-results\ui-smoke'
$report = Join-Path $reportDir 'playwright-report.json'
$dashboardResult = Join-Path $PSScriptRoot '..\dashboard\public\med315-smoke-latest.json'
$localEnvFile = Join-Path $uiSmoke '.env'
$credentialCheck = Join-Path $PSScriptRoot 'check_med315_credentials.mjs'

$environmentUrls = @{
  QA = 'https://devmeta.315healthcare.com'
  STAGING = 'https://phongkham-stag.315healthcare.com'
  PRODUCTION = 'https://phongkham.315healthcare.com'
}

if ($Environment -eq 'PRODUCTION' -and -not $AllowProduction) {
  throw 'Production MED315 smoke is blocked by default. Re-run with -Environment PRODUCTION -AllowProduction only after release approval.'
}

$previousArtifactDir = $env:UI_SMOKE_ARTIFACT_DIR
$previousBaseUrl = $env:MED315_BASE_URL

$env:UI_SMOKE_ARTIFACT_DIR = $reportDir
$env:MED315_BASE_URL = $environmentUrls[$Environment]

$safeSmokeSpecs = @(
  'med315/smoke/01-login.spec.ts',
  'med315/smoke/02-system.spec.ts',
  'med315/smoke/03-customer-reception.spec.ts',
  'med315/smoke/04-cashier.spec.ts',
  'med315/smoke/05-clinic.spec.ts',
  'med315/smoke/06-warehouse.spec.ts',
  'med315/smoke/07-clinical-services.spec.ts',
  'med315/smoke/08-pharmacy.spec.ts',
  'med315/smoke/09-vaccine.spec.ts',
  'med315/smoke/10-lookup.spec.ts',
  'med315/smoke/11-reports.spec.ts',
  'med315/smoke/12-master-data.spec.ts',
  'med315/smoke/13-sms-zns.spec.ts',
  'med315/smoke/14-other.spec.ts'
)

Write-Host "Running MED315 smoke on ${Environment}: $($environmentUrls[$Environment])"

$pushedLocation = $false
try {
  node $credentialCheck $localEnvFile
  if ($LASTEXITCODE -ne 0) {
    throw 'MED315 credential pre-check failed. Chromium and the test suite were not started.'
  }

  Push-Location $uiSmoke
  $pushedLocation = $true
  npx playwright install chromium
  npm run smoke -- @safeSmokeSpecs
  $testExit = $LASTEXITCODE
  if (Test-Path $report) {
    node (Join-Path $PSScriptRoot 'build_med315_dashboard_result.mjs') $report $dashboardResult $Environment
    Write-Host 'Dashboard result updated. Refresh the MED315 dashboard.'
  } else {
    Write-Warning "Playwright report was not produced: $report"
  }
  exit $testExit
}
finally {
  $env:UI_SMOKE_ARTIFACT_DIR = $previousArtifactDir
  $env:MED315_BASE_URL = $previousBaseUrl
  if ($pushedLocation) { Pop-Location }
}

