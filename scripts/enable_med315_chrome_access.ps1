[CmdletBinding()]
param(
  [string[]]$Origins = @(
    'https://phongkham-stag.315healthcare.com',
    'https://phongkham.315healthcare.com'
  )
)

$ErrorActionPreference = 'Stop'

$policyRoot = 'HKCU:\Software\Policies\Google\Chrome'
$policies = @(
  'LocalNetworkAccessAllowedForUrls',
  'LoopbackNetworkAllowedForUrls',
  'InsecurePrivateNetworkRequestsAllowedForUrls'
)

try {
  New-Item -Path $policyRoot -Force | Out-Null

  foreach ($policy in $policies) {
    $policyPath = Join-Path $policyRoot $policy
    New-Item -Path $policyPath -Force | Out-Null
    $propertyNames = (Get-ItemProperty -Path $policyPath -ErrorAction SilentlyContinue).PSObject.Properties.Name |
      Where-Object { $_ -match '^\d+$' }
    foreach ($propertyName in $propertyNames) {
      Remove-ItemProperty -Path $policyPath -Name $propertyName -ErrorAction SilentlyContinue
    }
    for ($index = 0; $index -lt $Origins.Count; $index++) {
      New-ItemProperty -Path $policyPath -Name ([string]($index + 1)) -PropertyType String -Value $Origins[$index] -Force | Out-Null
    }
  }
}
catch {
  Write-Error "Cannot write Chrome policy. This computer is blocking registry policy changes. Ask IT/admin to configure Chrome policy LocalNetworkAccessAllowedForUrls for $($Origins -join ', '), or use the persistent-profile method in tests/ui_smoke/med315/README.md."
  exit 1
}

Write-Host "Chrome access policies configured for:"
foreach ($origin in $Origins) {
  Write-Host " - $origin"
}
Write-Host 'Close every Chrome window, reopen Chrome, then verify at chrome://policy.'
Write-Host 'The policies are user-scoped under HKCU and can be removed from Chrome policy settings.'
