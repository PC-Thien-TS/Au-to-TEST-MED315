param(
  [ValidateRange(1, 5)][int]$CountPerBranch = 5,
  [string]$ResumeBatchId,
  [switch]$ValidateResumeOnly,
  [switch]$ValidateEnvOnly,
  [string]$FixtureFile = (Join-Path $PSScriptRoot '..\tests\ui_smoke\.env.qa')
)

$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$playwrightRoot = (Resolve-Path (Join-Path $repoRoot 'tests\ui_smoke')).Path
$batchRoot = Join-Path $repoRoot 'artifacts\med315-batch'
if (-not (Test-Path -LiteralPath $FixtureFile -PathType Leaf)) {
  throw 'BLOCKED_PRECONDITION: tests/ui_smoke/.env.qa is required.'
}
$qaValues = @{}
$envErrors = [System.Collections.Generic.List[string]]::new()
foreach ($line in Get-Content -LiteralPath $FixtureFile -Encoding UTF8) {
  if ($line -match '^\s*([A-Z][A-Z0-9_]*)=(.*)$') {
    $key = $Matches[1]
    $value = $Matches[2].Trim()
    if ($qaValues.ContainsKey($key)) { $envErrors.Add("DUPLICATE_KEY: $key appears more than once in tests/ui_smoke/.env.qa") }
    $qaValues[$key] = $value
  }
}

function Find-FullE2eSpec($node) {
  foreach ($spec in @($node.specs)) {
    if ($spec -and $spec.title -eq 'FULL_E2E - CASH receipt verified in HIS') { return $spec }
  }
  foreach ($suite in @($node.suites)) {
    if ($suite) { $found = Find-FullE2eSpec $suite; if ($found) { return $found } }
  }
  return $null
}
function Read-SlotEvidence([string]$slot, [string]$batchDir) {
  $recordPath = Join-Path $batchDir ("records\$slot.json")
  if (Test-Path -LiteralPath $recordPath -PathType Leaf) {
    $record = Get-Content -LiteralPath $recordPath -Raw -Encoding UTF8 | ConvertFrom-Json
    $errorCode = $record.errorCode
    if ($record.evidenceStatus -eq 'PREPARED' -and $errorCode -eq 'OTHER' -and $record.runId) {
      $runsDir = Join-Path $batchDir 'runs'
      if (Test-Path -LiteralPath $runsDir -PathType Container) {
        foreach ($reportFile in Get-ChildItem -LiteralPath $runsDir -Recurse -Filter playwright-report.json -File) {
          $report = Get-Content -LiteralPath $reportFile.FullName -Raw -Encoding UTF8 | ConvertFrom-Json
          $spec = Find-FullE2eSpec $report
          if (-not $spec) { continue }
          foreach ($test in @($spec.tests)) {
            foreach ($result in @($test.results)) {
              $attachment = @($result.attachments) | Where-Object { $_.name -eq 'full-e2e-minimal-evidence.json' } | Select-Object -First 1
              if (-not $attachment.body) { continue }
              $body = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($attachment.body))
              $evidence = $body | ConvertFrom-Json
              if ($evidence.runId -ne $record.runId) { continue }
              $errorText = [string]$result.error.message
              $stack = [string]$result.error.stack
              if ($evidence.status -eq 'PREPARED' -and
                  $errorText -match 'BLOCKED_ENVIRONMENT' -and
                  $stack -match 'loginMed315|auth\.ts') {
                $errorCode = 'BLOCKED_ENVIRONMENT_LOGIN'
              } elseif ($evidence.status -eq 'PREPARED' -and
                  $errorText -match 'Thanh to\u00e1n \(F4\)' -and
                  $errorText -match 'toBeVisible' -and
                  $stack -match 'reception-create-patient-success\.spec\.ts') {
                $errorCode = 'CASHIER_NOT_READY_PRE_SUBMIT'
              } elseif ($slot -eq 'NHI-001' -and $evidence.status -eq 'PREPARED' -and
                  $errorText -match 'BLOCKED_NAVIGATION: cashier branch/screen did not match configuration; path=/tiepnhan/thungan' -and
                  $stack -match 'reception-create-patient-success\.spec\.ts') {
                $contextAttachment = @($result.attachments) | Where-Object { $_.name -eq 'error-context' } | Select-Object -First 1
                if ($contextAttachment.path -and (Test-Path -LiteralPath $contextAttachment.path -PathType Leaf)) {
                  $context = Get-Content -LiteralPath $contextAttachment.path -Raw -Encoding UTF8
                  $banner = [regex]::Match($context, '(?s)- banner[^\r\n]*:(.*?)- main[^\r\n]*:')
                  if ($banner.Success -and $banner.Groups[1].Value.Contains('Hiệp Bình - Nhi Full') -and
                      $banner.Groups[1].Value -match 'generic[^\r\n]*: Thu ng\u00e2n') {
                    $errorCode = 'BANNER_LAYOUT_PRE_SUBMIT'
                  }
                }
              }
            }
          }
        }
      }
    }
    return [pscustomobject]@{ status = $record.evidenceStatus; testStatus = $record.playwrightStatus;
      patientCode = $record.patientCode; receiptCode = $record.receiptCode; errorCode = $errorCode }
  }
  $legacyReport = Join-Path $batchDir ("$slot\playwright-report.json")
  if (-not (Test-Path -LiteralPath $legacyReport -PathType Leaf)) { return $null }
  $report = Get-Content -LiteralPath $legacyReport -Raw -Encoding UTF8 | ConvertFrom-Json
  $spec = Find-FullE2eSpec $report
  if (-not $spec) { return $null }
  $test = @($spec.tests) | Select-Object -First 1
  $result = @($test.results) | Select-Object -Last 1
  $attachment = @($result.attachments) | Where-Object { $_.name -eq 'full-e2e-minimal-evidence.json' } | Select-Object -First 1
  if (-not $attachment.body) { return $null }
  $body = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($attachment.body))
  $evidence = $body | ConvertFrom-Json
  $errorMessage = [string]$result.error.message
  return [pscustomobject]@{ status = $evidence.status; testStatus = $test.status;
    patientCode = $evidence.patientCode; receiptCode = $evidence.receiptCode;
    errorCode = $(if ($errorMessage -match 'ERR_CONNECTION_TIMED_OUT') { 'ERR_CONNECTION_TIMED_OUT' }
      elseif ($errorMessage -match 'NOT_VERIFIED') { 'NOT_VERIFIED' } elseif ($errorMessage) { 'OTHER' } else { '' }) }
}
function Show-Summary([string]$csvPath) {
  $rows = @(if (Test-Path -LiteralPath $csvPath -PathType Leaf) { Import-Csv -LiteralPath $csvPath -Encoding UTF8 })
  foreach ($key in @('SAN', 'NHI')) {
    $branchRows = @($rows | Where-Object { ($key -eq 'SAN' -and $_.'Chi nhánh' -eq 'Phan Đăng Lưu - Sản Full') -or
      ($key -eq 'NHI' -and $_.'Chi nhánh' -eq 'Hiệp Bình - Nhi Full') })
    $pass = @($branchRows | Where-Object { $_.'Trạng thái' -eq 'PASS' }).Count
    $blocked = @($branchRows | Where-Object { $_.'Trạng thái' -in @('BLOCKED', 'PREPARED') }).Count
    $fail = $branchRows.Count - $pass - $blocked
    Write-Host ("SUMMARY $key`: PASS=$pass FAIL=$fail BLOCKED=$blocked")
  }
  Write-Host ('CSV: ' + $csvPath)
}
function Read-EnvValues([string]$path) {
  $values = @{}
  if (Test-Path -LiteralPath $path -PathType Leaf) {
    foreach ($line in Get-Content -LiteralPath $path -Encoding UTF8) {
      if ($line -match '^\s*([A-Z][A-Z0-9_]*)=(.*)$') { $values[$Matches[1]] = $Matches[2].Trim() }
    }
  }
  return $values
}
function Resolve-BranchAuth($branch, $qaValues, $localValues) {
  $prefix = 'MED315_' + $branch.key + '_'
  foreach ($field in @('BRANCH', 'ROOM')) {
    $actual = $qaValues[$prefix + $field]
    $expected = if ($field -eq 'BRANCH') { $branch.branch } else { $branch.room }
    if ($actual -and $actual -cne $expected) {
      throw ('BLOCKED_BRANCH_CONFIG: {0}{1} does not match the batch branch.' -f $prefix, $field)
    }
  }
  $company = $qaValues[$prefix + 'COMPANY']
  $username = $qaValues[$prefix + 'USERNAME']
  $password = $qaValues[$prefix + 'PASSWORD']
  if ($branch.key -eq 'NHI' -and
      $localValues['MED315_USERNAME'] -eq 'pm-pcthien' -and
      $localValues['MED315_BRANCH'] -eq $branch.branch) {
    if (-not $company) { $company = $localValues['MED315_COMPANY'] }
    if (-not $username) { $username = $localValues['MED315_USERNAME'] }
    if (-not $password -and $username -ceq $localValues['MED315_USERNAME'] -and
        $company -ceq $localValues['MED315_COMPANY']) {
      $password = $localValues['MED315_PASSWORD']
    }
  }
  $missing = @()
  if (-not $company -or $company -match '^<[^>]+>$') { $missing += $prefix + 'COMPANY' }
  if (-not $username -or $username -match '^<[^>]+>$') { $missing += $prefix + 'USERNAME' }
  if (-not $password -or $password -match '^<[^>]+>$') { $missing += $prefix + 'PASSWORD' }
  if ($missing.Count) {
    throw ('BLOCKED_CREDENTIALS: configure ' + ($missing -join ', ') + ' in .env.qa; placeholders are not credentials.')
  }
  return @{ company = $company; username = $username; password = $password }
}

$branches = @(
  @{ key = 'SAN'; branch = 'Phan Đăng Lưu - Sản Full'; room = 'Phòng khám sản 1';
     profile = 'MATERNITY'; service = 'Khám sản khoa'; firstStt = 1 },
  @{ key = 'NHI'; branch = 'Hiệp Bình - Nhi Full'; room = 'Phòng khám nhi 1';
     profile = 'PEDIATRIC'; service = 'Phí khám bệnh'; firstStt = $CountPerBranch + 1 }
)
function Test-Range($value) {
  $items = @($value)
  return $items.Count -eq 2 -and $items[0] -is [int] -and $items[1] -is [int] -and
    $items[0] -ge 0 -and $items[0] -le $items[1]
}
function Test-ConfiguredValue([string]$value) {
  return -not [string]::IsNullOrWhiteSpace($value) -and $value -notmatch '^<[^>]+>$'
}
$baseUrl = $null
try { $baseUrl = [uri]$qaValues['MED315_BASE_URL'] } catch { }
if (-not $baseUrl -or $baseUrl.Scheme -cne 'https' -or
    $baseUrl.Host -cne 'devmeta.315healthcare.com') {
  $envErrors.Add('MED315_BASE_URL: must be https://devmeta.315healthcare.com')
}
$qaPhones = $qaValues['MED315_APPROVED_SYNTHETIC_PHONES']
$qaNotifications = $qaValues['MED315_QA_NOTIFICATIONS_DISABLED_CONFIRMED']
if ($qaNotifications -and $qaNotifications -cne 'YES') {
  $envErrors.Add('MED315_QA_NOTIFICATIONS_DISABLED_CONFIRMED: only verified YES or empty is valid')
}
if ($qaPhones) {
  $phones = @($qaPhones -split ',' | ForEach-Object { $_.Trim() })
  if ($phones.Count -ne 2 -or $phones[0] -notmatch '^0\d{9}$' -or
      $phones[1] -notmatch '^0\d{9}$' -or $phones[0] -eq $phones[1]) {
    $envErrors.Add('MED315_APPROVED_SYNTHETIC_PHONES: two distinct controlled QA phones are required')
  }
} elseif ($qaNotifications -cne 'YES') {
  $envErrors.Add('MED315_QA_NOTIFICATIONS_DISABLED_CONFIRMED or MED315_APPROVED_SYNTHETIC_PHONES: safe phone source required')
}
$profiles = $null
try {
  if ($qaValues['MED315_APPROVED_PATIENT_PROFILES_JSON']) {
    $profiles = $qaValues['MED315_APPROVED_PATIENT_PROFILES_JSON'] | ConvertFrom-Json
  }
} catch { $envErrors.Add('MED315_APPROVED_PATIENT_PROFILES_JSON: invalid JSON') }
if (-not $profiles) {
  $envErrors.Add('MED315_APPROVED_PATIENT_PROFILES_JSON: MATERNITY profile is required')
} else {
  foreach ($name in @('MATERNITY', 'PEDIATRIC')) {
    $profile = $profiles.PSObject.Properties[$name].Value
    if (-not $profile -and $name -eq 'PEDIATRIC') { continue } # source has a verified Nhi default
    if (-not $profile) { $envErrors.Add("MED315_APPROVED_PATIENT_PROFILES_JSON: $name profile missing"); continue }
    if (-not (Test-Range $profile.ageYears) -or $profile.ageYears[1] -gt 120 -or
        $profile.requireCitizenId -isnot [bool]) {
      $envErrors.Add("MED315_APPROVED_PATIENT_PROFILES_JSON: $name ageYears/requireCitizenId invalid")
    }
    foreach ($key in @('pulse', 'temperatureTenths', 'systolic', 'diastolic', 'spo2',
        'height', 'weight', 'respiratoryRate')) {
      if (-not (Test-Range $profile.vitals.$key)) {
        $envErrors.Add("MED315_APPROVED_PATIENT_PROFILES_JSON: $name.vitals.$key invalid")
      }
    }
    if ($profile.requireCitizenId -eq $true -and -not (Test-ConfiguredValue $qaValues['MED315_APPROVED_SYNTHETIC_CCCD'])) {
      $envErrors.Add("MED315_APPROVED_SYNTHETIC_CCCD: required by $name profile")
    }
  }
}
$rooms = $null
try {
  if ($qaValues['MED315_APPROVED_PROFILE_ROOMS_JSON']) {
    $rooms = $qaValues['MED315_APPROVED_PROFILE_ROOMS_JSON'] | ConvertFrom-Json
  }
} catch { $envErrors.Add('MED315_APPROVED_PROFILE_ROOMS_JSON: invalid JSON') }
if (-not $rooms) {
  $envErrors.Add('MED315_APPROVED_PROFILE_ROOMS_JSON: SAN and NHI room mappings required')
} else {
  foreach ($branch in $branches) {
    $listed = @($rooms.PSObject.Properties[$branch.profile].Value)
    if ($listed -cnotcontains $branch.room) {
      $envErrors.Add("MED315_APPROVED_PROFILE_ROOMS_JSON: $($branch.profile) must include configured room")
    }
  }
}
foreach ($key in @('MED315_APPROVED_RELATION_OPTION', 'MED315_APPROVED_OCCUPATION_OPTION')) {
  if (-not (Test-ConfiguredValue $qaValues[$key])) { $envErrors.Add("$key`: required for MATERNITY form") }
}
if ($qaValues['MED315_SERVICE_SELECTION_MODE'] -and $qaValues['MED315_SERVICE_SELECTION_MODE'] -cne 'FIXED') {
  $envErrors.Add('MED315_SERVICE_SELECTION_MODE: batch uses FIXED')
}
if ($qaValues['MED315_SERVICE_CATEGORY'] -and $qaValues['MED315_SERVICE_CATEGORY'] -cne 'Khám bệnh') {
  $envErrors.Add('MED315_SERVICE_CATEGORY: batch uses Khám bệnh')
}
foreach ($key in $qaValues.Keys) {
  if ($qaValues[$key] -match '^<[^>]+>$') { $envErrors.Add("PLACEHOLDER: $key must not contain <...>") }
}
$rootQaPath = Join-Path $repoRoot '.env.qa'
if ((Test-Path -LiteralPath $rootQaPath -PathType Leaf) -and
    (Resolve-Path -LiteralPath $rootQaPath).Path -ne (Resolve-Path -LiteralPath $FixtureFile).Path) {
  $rootValues = Read-EnvValues $rootQaPath
  foreach ($key in $rootValues.Keys) {
    if ($qaValues.ContainsKey($key) -and $qaValues[$key] -cne $rootValues[$key]) {
      $envErrors.Add("CONFLICT_ROOT_ENV: $key differs from root .env.qa; batch reads tests/ui_smoke/.env.qa")
    }
  }
}
$localValues = Read-EnvValues (Join-Path $playwrightRoot '.env')
if (-not $ResumeBatchId -or $ValidateEnvOnly) {
  foreach ($branch in $branches) {
    try { $null = Resolve-BranchAuth $branch $qaValues $localValues }
    catch { $envErrors.Add($_.Exception.Message) }
  }
}
if ($envErrors.Count) {
  foreach ($issue in $envErrors) { Write-Host "ENV_ERROR $issue" }
  throw ("BLOCKED_ENV_PREFLIGHT: {0} issue(s); Playwright was not started." -f $envErrors.Count)
}
if ($ValidateEnvOnly) { Write-Host 'ENV_PREFLIGHT PASS: SAN and NHI'; return }
if ($ResumeBatchId) {
  if ($ResumeBatchId -cnotmatch '^\d{8}-\d{6}-[0-9a-f]{8}$') { throw 'BLOCKED_RESUME: invalid batch ID.' }
  if ($CountPerBranch -ne 5) { throw 'BLOCKED_RESUME: this existing batch has CountPerBranch=5.' }
  $batchId = $ResumeBatchId
  $batchDir = Join-Path $batchRoot $batchId
  if (-not (Test-Path -LiteralPath $batchDir -PathType Container)) { throw 'BLOCKED_RESUME: batch directory not found.' }
} else {
  $batchId = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0, 8)
  $batchDir = Join-Path $batchRoot $batchId
  New-Item -ItemType Directory -Path $batchDir -Force | Out-Null
}
$csvPath = Join-Path $batchDir 'results.csv'
$rows = @(if (Test-Path -LiteralPath $csvPath -PathType Leaf) { Import-Csv -LiteralPath $csvPath -Encoding UTF8 })

# Skip only verified PASS rows. The old SAN-003 login timeout is known to be
# pre-submit; any UNKNOWN/SUBMITTED/NOT_VERIFIED slot blocks resume.
$startByBranch = @{}
foreach ($branch in $branches) {
  $firstPending = $null
  for ($i = 1; $i -le $CountPerBranch; $i++) {
    $stt = $branch.firstStt + $i - 1
    $slot = '{0}-{1:D3}' -f $branch.key, $i
    $matches = @($rows | Where-Object { $_.STT -eq [string]$stt })
    if ($matches.Count -gt 1) { throw "BLOCKED_RESUME: duplicate CSV slot $slot." }
    $row = $matches | Select-Object -First 1
    $evidence = Read-SlotEvidence $slot $batchDir
    if ($row -and $row.'Trạng thái' -eq 'PASS') {
      if ($firstPending -or -not $evidence -or $evidence.status -ne 'VERIFIED' -or
          $evidence.testStatus -notin @('expected', 'passed') -or
          $evidence.patientCode -ne $row.'Mã BN' -or $evidence.receiptCode -ne $row.'Mã PT') {
        throw "BLOCKED_RESUME: PASS evidence for $slot is missing, inconsistent or out of order."
      }
      continue
    }
    if (-not $firstPending) { $firstPending = $i }
    if ($row -or $evidence) {
      if ($i -ne $firstPending -or -not $evidence -or $evidence.status -ne 'PREPARED' -or
          $evidence.errorCode -notin @('ERR_CONNECTION_TIMED_OUT', 'BLOCKED_ENVIRONMENT_LOGIN',
            'CASHIER_NOT_READY_PRE_SUBMIT', 'BANNER_LAYOUT_PRE_SUBMIT')) {
        throw "BLOCKED_RESUME: $slot may have submitted or has uncertain evidence; reconcile it before running more payments."
      }
    }
  }
  $startByBranch[$branch.key] = $firstPending
}
$localValues = Read-EnvValues (Join-Path $playwrightRoot '.env')
$authByBranch = @{}
foreach ($branch in $branches) {
  if ($startByBranch[$branch.key]) {
    $authByBranch[$branch.key] = Resolve-BranchAuth $branch $qaValues $localValues
  }
}
if ($ValidateResumeOnly) {
  foreach ($branch in $branches) {
    $next = $startByBranch[$branch.key]
    Write-Host ('RESUME {0}: {1}' -f $branch.key,
      $(if ($next) { '{0}-{1:D3}' -f $branch.key, $next } else { 'COMPLETE' }))
  }
  return
}

# Each child inherits branch-specific env; config hashes origin, account,
# company and branch into separate storageState paths.
foreach ($name in $qaValues.Keys) { if ($qaValues[$name]) { Set-Item -Path "Env:$name" -Value $qaValues[$name] } }
$env:MED315_BASE_URL = $qaValues['MED315_BASE_URL']
$env:MED315_APPROVED_SYNTHETIC_PHONES = $qaPhones
$env:MED315_QA_NOTIFICATIONS_DISABLED_CONFIRMED = $qaNotifications
$env:MED315_RECEPTION_MODE = 'FULL_E2E'
$env:MED315_SERVICE_SELECTION_MODE = 'FIXED'
$env:MED315_SERVICE_CATEGORY = 'Khám bệnh'
$env:MED315_USE_CHROME = '0'
$env:MED315_BATCH_DIR = $batchDir

foreach ($branch in $branches) {
  $start = $startByBranch[$branch.key]
  if (-not $start) { continue }
  $remaining = $CountPerBranch - $start + 1
  $env:MED315_BRANCH = $branch.branch
  $env:MED315_QA_ROOM = $branch.room
  $env:MED315_COMPANY = $authByBranch[$branch.key].company
  $env:MED315_USERNAME = $authByBranch[$branch.key].username
  $env:MED315_PASSWORD = $authByBranch[$branch.key].password
  $env:MED315_PATIENT_PROFILE = $branch.profile
  $env:MED315_SERVICE_NAME = $branch.service
  $env:MED315_APPROVED_PROFILE_ROOMS_JSON = (@{ ($branch.profile) = @($branch.room) } | ConvertTo-Json -Compress)
  $env:MED315_BATCH_BRANCH_KEY = $branch.key
  $env:MED315_BATCH_START_INDEX = [string]$start
  $env:MED315_BATCH_START_STT = [string]($branch.firstStt + $start - 1)
  $runDir = Join-Path $batchDir ('runs\{0}-{1:D3}-{2}-{3}' -f $branch.key, $start,
    (Get-Date -Format 'yyyyMMdd-HHmmss'), [guid]::NewGuid().ToString('N').Substring(0, 6))
  $env:UI_SMOKE_ARTIFACT_DIR = $runDir
  New-Item -ItemType Directory -Path $runDir -Force | Out-Null
  Write-Host ('RUN {0}: slots {1}-{2}; one headless Chromium worker, {3} fresh contexts' -f
    $branch.key, $start, $CountPerBranch, $remaining)
  Push-Location $playwrightRoot
  try {
    & npx --no-install playwright test med315/reception/reception-create-patient-success.spec.ts `
      --grep 'FULL_E2E - CASH receipt verified in HIS' --repeat-each $remaining `
      --workers=1 --retries=0 --max-failures=1 --trace=off
    $exitCode = $LASTEXITCODE
  } finally { Pop-Location }
  $rows = @(if (Test-Path -LiteralPath $csvPath -PathType Leaf) { Import-Csv -LiteralPath $csvPath -Encoding UTF8 })
  for ($i = $start; $i -le $CountPerBranch; $i++) {
    $stt = $branch.firstStt + $i - 1
    $row = $rows | Where-Object { $_.STT -eq [string]$stt } | Select-Object -First 1
    if (-not $row -or $row.'Trạng thái' -ne 'PASS') {
      Show-Summary $csvPath
      throw ('STOPPED: {0}-{1:D3} is not uniquely VERIFIED; no further patient will be created.' -f $branch.key, $i)
    }
  }
  if ($exitCode -ne 0) { Show-Summary $csvPath; throw "STOPPED: Playwright exited $exitCode." }
}
Show-Summary $csvPath
