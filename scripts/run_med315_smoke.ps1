[CmdletBinding()]
param(
  [ValidateSet('QA', 'STAGING', 'PRODUCTION')]
  [string]$Environment = 'STAGING',
  [string]$Module = 'All',
  [ValidateRange(1, [int]::MaxValue)]
  [int]$Workers = 1,
  [ValidateRange(0, [int]::MaxValue)]
  [int]$Retries = 0,
  [switch]$Headed,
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

$moduleSpecs = [ordered]@{
  Login = 'med315/smoke/01-login.spec.ts'
  System = 'med315/smoke/02-system.spec.ts'
  Reception = 'med315/smoke/03-customer-reception.spec.ts'
  Cashier = 'med315/smoke/04-cashier.spec.ts'
  Clinic = 'med315/smoke/05-clinic.spec.ts'
  Warehouse = 'med315/smoke/06-warehouse.spec.ts'
  ClinicalServices = 'med315/smoke/07-clinical-services.spec.ts'
  Pharmacy = 'med315/smoke/08-pharmacy.spec.ts'
  Vaccine = 'med315/smoke/09-vaccine.spec.ts'
  Lookup = 'med315/smoke/10-lookup.spec.ts'
  Reports = 'med315/smoke/11-reports.spec.ts'
  MasterData = 'med315/smoke/12-master-data.spec.ts'
  SmsZns = 'med315/smoke/13-sms-zns.spec.ts'
  Other = 'med315/smoke/14-other.spec.ts'
}

function Resolve-Med315SmokeSpecs {
  param([string]$SelectedModule)

  if ($SelectedModule -ieq 'All') {
    return @($moduleSpecs.Values)
  }

  $canonicalModule = $moduleSpecs.Keys | Where-Object { $_ -ieq $SelectedModule } | Select-Object -First 1
  if (-not $canonicalModule) {
    $validModules = @('All') + @($moduleSpecs.Keys)
    throw "Invalid MED315 module '$SelectedModule'. Valid modules: $($validModules -join ', ')."
  }

  return @($moduleSpecs[$canonicalModule])
}

# Dot-sourcing exposes the centralized mapping to offline validation without
# starting Chromium, Playwright, or any network traffic.
if ($MyInvocation.InvocationName -eq '.') {
  return
}

if ($Environment -eq 'PRODUCTION' -and -not $AllowProduction) {
  throw 'Production MED315 smoke is blocked by default. Re-run with -Environment PRODUCTION -AllowProduction only after release approval.'
}

$previousArtifactDir = $env:UI_SMOKE_ARTIFACT_DIR
$previousBaseUrl = $env:MED315_BASE_URL

$env:UI_SMOKE_ARTIFACT_DIR = $reportDir
$env:MED315_BASE_URL = $environmentUrls[$Environment]

$safeSmokeSpecs = Resolve-Med315SmokeSpecs $Module
$playwrightArguments = @($safeSmokeSpecs)
$playwrightArguments += "--workers=$Workers"
$playwrightArguments += "--retries=$Retries"
if ($Headed) {
  $playwrightArguments += '--headed'
}

Write-Host 'MED315 Smoke Runner'
Write-Host "Environment : $Environment"
Write-Host "Module      : $Module"
Write-Host "Workers     : $Workers"
Write-Host "Retries     : $Retries"
Write-Host "Mode        : $(if ($Headed) { 'Headed' } else { 'Headless' })"

$pushedLocation = $false
try {
  node $credentialCheck $localEnvFile
  if ($LASTEXITCODE -ne 0) {
    throw 'MED315 credential pre-check failed. Chromium and the test suite were not started.'
  }

  Push-Location $uiSmoke
  $pushedLocation = $true
  npx playwright install chromium
  npm run smoke -- @playwrightArguments
  $testExit = $LASTEXITCODE
  if (Test-Path $report) {
    node (Join-Path $PSScriptRoot 'build_med315_dashboard_result.mjs') $report $dashboardResult $Environment $Module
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

