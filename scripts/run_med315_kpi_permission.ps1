[CmdletBinding()]
param(
  [ValidateSet('QA')][string]$Environment = 'QA',
  [Parameter(Mandatory)][ValidateSet('CEO','IT_DIRECTOR','GD_CM_NHI','GD_CM_SAN','TONG_QLVH','QLVH_CLUSTER','DOCTOR_LEAD','DOCTOR','CSKH')][string]$Persona,
  [ValidateRange(1,1)][int]$Workers = 1,
  [ValidateRange(0,[int]::MaxValue)][int]$Retries = 0,
  [switch]$Headed
)
$ErrorActionPreference = 'Stop'
$uiSmoke = Join-Path $PSScriptRoot '..\tests\ui_smoke'
$credentialCheck = Join-Path $PSScriptRoot 'check_med315_credentials.mjs'
$localEnvFile = Join-Path $uiSmoke '.env'
$qaUrl = 'https://devmeta.315healthcare.com'

if ($Environment -ne 'QA') { throw 'KPI permission runtime is restricted to QA.' }
$env:MED315_RUN_ENVIRONMENT = 'QA'
$env:MED315_BASE_URL = $qaUrl
$env:MED315_PERMISSION_PERSONA = $Persona
if (-not $env:MED315_QA_KPI_DASHBOARD_PATH) { throw 'MED315_QA_KPI_DASHBOARD_PATH is required before KPI permission browser execution.' }

node $credentialCheck $localEnvFile
if ($LASTEXITCODE -ne 0) { throw 'KPI permission credential pre-check failed before browser launch.' }

$arguments = @('test','--config=playwright.permission.config.js',"--workers=$Workers","--retries=$Retries")
if ($Headed) { $arguments += '--headed' }
Push-Location $uiSmoke
try {
  npx playwright install chromium
  npx playwright @arguments
  exit $LASTEXITCODE
} finally { Pop-Location }
