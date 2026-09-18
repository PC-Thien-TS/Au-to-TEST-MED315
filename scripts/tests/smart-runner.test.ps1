$ErrorActionPreference = 'Stop'

$runner = Join-Path $PSScriptRoot '..\run_med315_smoke.ps1'
. $runner

function Assert-Equal {
  param($Actual, $Expected, [string]$Message)
  if ($Actual -ne $Expected) {
    throw "$Message. Expected '$Expected', got '$Actual'."
  }
}

function Assert-Throws {
  param([scriptblock]$Action, [string]$Message)
  try {
    & $Action
  } catch {
    return
  }
  throw "$Message. Expected an exception."
}

$expected = [ordered]@{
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

$allSpecs = @(Resolve-Med315SmokeSpecs 'All')
Assert-Equal $allSpecs.Count 14 'All must select all specs'
Assert-Equal $Module 'All' 'Default module must be All'
Assert-Equal $Workers 1 'Default worker count must be 1'
Assert-Equal $Retries 0 'Default retry count must be 0'
foreach ($entry in $expected.GetEnumerator()) {
  Assert-Equal (Resolve-Med315SmokeSpecs $entry.Key) $entry.Value "Incorrect mapping for $($entry.Key)"
}
Assert-Throws { Resolve-Med315SmokeSpecs 'InvalidModule' } 'Invalid module must fail fast'

$runnerText = Get-Content -Raw $runner
if ($runnerText.IndexOf('node $credentialCheck $localEnvFile') -gt $runnerText.IndexOf('npx playwright install chromium')) {
  throw 'Credential pre-check must run before Chromium installation.'
}
if ($runnerText.IndexOf('node $credentialCheck $localEnvFile') -gt $runnerText.IndexOf('npm run smoke -- @playwrightArguments')) {
  throw 'Credential pre-check must run before Playwright execution.'
}
foreach ($argument in @('"--workers=$Workers"', '"--retries=$Retries"', "'--headed'")) {
  if (-not $runnerText.Contains($argument)) { throw "Runner does not forward $argument to Playwright." }
}
if (-not $runnerText.Contains("'build_med315_dashboard_result.mjs'")) {
  throw 'Dashboard result conversion is missing.'
}
if ($runnerText -notmatch 'Environment -eq ''PRODUCTION''.*-not \$AllowProduction') {
  throw 'Production AllowProduction guard is missing.'
}

$command = Get-Command $runner
$workerRange = $command.Parameters.Workers.Attributes | Where-Object { $_ -is [System.Management.Automation.ValidateRangeAttribute] }
$retryRange = $command.Parameters.Retries.Attributes | Where-Object { $_ -is [System.Management.Automation.ValidateRangeAttribute] }
Assert-Equal $workerRange.MinRange 1 'Workers minimum must be 1'
Assert-Equal $retryRange.MinRange 0 'Retries minimum must be 0'
foreach ($value in @(1, 4)) {
  if ($value -lt $workerRange.MinRange -or $value -gt $workerRange.MaxRange) { throw "Workers $value must be valid." }
}
foreach ($value in @(0, 1)) {
  if ($value -lt $retryRange.MinRange -or $value -gt $retryRange.MaxRange) { throw "Retries $value must be valid." }
}

Write-Output 'Smart runner offline validation passed.'
