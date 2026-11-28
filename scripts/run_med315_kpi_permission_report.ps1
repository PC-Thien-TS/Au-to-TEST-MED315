[CmdletBinding()]
param(
  [ValidateSet('QA')][string]$Environment = 'QA',
  [Parameter(Mandatory)][ValidateSet('PERM_CEO','PERM_IT_DIRECTOR','PERM_GD_CM_NHI','PERM_GD_CM_SAN','PERM_TONG_QLVH','PERM_QLVH_CLUSTER_A','PERM_DOCTOR_LEAD','PERM_DOCTOR','PERM_CSKH')][string]$Profile,
  [Parameter(Mandatory)][string]$Branch,
  [ValidateRange(1,1)][int]$Workers = 1,
  [ValidateRange(0,[int]::MaxValue)][int]$Retries = 0,
  [switch]$ForceFreshAuth
)
$ErrorActionPreference = 'Stop'
if ($Environment -ne 'QA') { throw 'KPI permission report suite is restricted to QA.' }
$launcher = Join-Path $PSScriptRoot 'run_med315_kpi_permission_report.mjs'
$freshAuth = if ($ForceFreshAuth) { 'true' } else { 'false' }
node $launcher "--profile=$Profile" "--branch=$Branch" "--workers=$Workers" "--retries=$Retries" "--force-fresh-auth=$freshAuth"
exit $LASTEXITCODE
