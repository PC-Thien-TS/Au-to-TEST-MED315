param(
  [Parameter(Mandatory = $true)][string]$RunId,
  [string]$Date = '2026-11-20',
  [int]$Total = 45000,
  [int]$Discount = 5000
)
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$envFile = Join-Path $repo 'tests\ui_smoke\.env.qa'
if (Test-Path $envFile) {
  foreach ($line in [System.IO.File]::ReadAllLines($envFile, [System.Text.Encoding]::UTF8)) {
    if ($line -match '^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$') {
      $key = $matches[1]
      $value = $matches[2].Trim().Trim('"').Trim("'")
      [Environment]::SetEnvironmentVariable($key, $value, 'Process')
    }
  }
}
$env:MED315_RECEPTION_MODE = 'RECEIPT_RECOVERY_READONLY'
$env:MED315_RECEIPT_RECOVERY_RUN_ID = $RunId.ToUpperInvariant()
$env:MED315_RECEIPT_RECOVERY_DATE = $Date
$env:MED315_RECEIPT_RECOVERY_TOTAL = [string]$Total
$env:MED315_RECEIPT_RECOVERY_DISCOUNT = [string]$Discount
Push-Location (Join-Path $repo 'tests\ui_smoke')
try {
  & npx --no-install playwright test 'med315/reception/reception-receipt-recovery.spec.ts' --workers=1 --retries=0
  if ($LASTEXITCODE -ne 0) { throw "Read-only recovery failed (exit $LASTEXITCODE)." }
} finally { Pop-Location }
