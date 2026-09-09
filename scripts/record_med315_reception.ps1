[CmdletBinding()]
param(
  [ValidateSet('QA', 'STAGING')]
  [string]$Environment = 'STAGING',
  [string]$Output = 'med315/reception/reception-create-patient-success.spec.ts'
)

$ErrorActionPreference = 'Stop'
$urls = @{
  QA = 'https://devmeta.315healthcare.com/login'
  STAGING = 'https://phongkham-stag.315healthcare.com/login'
}
$uiSmoke = Join-Path $PSScriptRoot '..\tests\ui_smoke'
$profile = Join-Path $PSScriptRoot '..\artifacts\med315-codegen-profile'

Push-Location $uiSmoke
try {
  npx playwright codegen $urls[$Environment] --browser chromium --channel chrome --user-data-dir $profile --viewport-size 1440,900 --output $Output
}
finally {
  if ((Get-Location).Path -eq (Resolve-Path $uiSmoke).Path) { Pop-Location }
}
