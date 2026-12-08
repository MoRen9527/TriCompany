# DEM-030 CC2 liveness probes - mechanical host-level tick (zero LLM in loop)
# Contract: TCOS-CONTRACT-LIVENESS-PROBES-V1 (LP-01..05, TC c210b6c).
# Pattern: bod-chain-watch / bod-quota-watch (probe-verified host-level forms).
# CON-01 constitution: host-level scheduler only, never daemon cron, survives all daemons.
# Red lines: probes emit FACTS+ANCHORS only (no recommendation fields, D-39 not migrated);
#           no kill actions from tick (freeze = stop-new-dispatch flag only, reversible).
# Output: liveness-report.json (three-state listing: green/red/missing per probe).
# Deploy: source=this file (TC repo); deployed copy at .fade/os-probes/ (schtasks target).
# NOTE: pure-ASCII file by design - PS5.1 reads it identically under any codepage (D-09).

$ErrorActionPreference = 'SilentlyContinue'
$dir = 'D:\Code\ai\TriMetaverse\.fade\os-probes'
if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
$log = Join-Path $dir 'watch.log'
$statePath = Join-Path $dir 'state.json'
$reportPath = Join-Path $dir 'liveness-report.json'

# ---- thresholds (contract LP clauses) ----
$chainStallSec = 1800          # LP-01: >30min no artifact = red
$daemonMissN   = 3             # LP-02: 3 consecutive missed ticks = red
$clockSkewSec  = 60            # LP-05: |skew| > 60s = red
$capCny        = 10            # LP-04: hard cap, version-layer gate, non-amplifiable

$sg = 'M-SG-47.245.122.61'
$nowEpoch = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$ts = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')

$probes = @()

# ---------- LP-01 in-flight chain artifact staleness ----------
# Remote helper pre-deployed at /home/fleet/.fade/os-probes/lp01.sh (zero nested quotes over ssh).
try {
  $raw = & ssh -o ConnectTimeout=10 -J sg-ecs-server R-HY-8.155.54.79 "bash /home/fleet/.fade/os-probes/lp01.sh" 2>$null
  $line = ($raw | Select-Object -First 1)
  if ($line -match '^INFLIGHT') {
    $parts = $line -split '\|'
    $runDir = $parts[1]; $epoch = [int64][double]$parts[2]
    $stall = $nowEpoch - $epoch
    $state = if ($stall -gt $chainStallSec) { 'red' } else { 'green' }
    $probes += @{ id='LP-01'; state=$state; layer='L-chain'; anchors=@{ run_dir=$runDir; last_artifact_epoch=$epoch; stall_sec=$stall; threshold_sec=$chainStallSec } }
  } elseif ($line -match '^NOINFLIGHT') {
    $probes += @{ id='LP-01'; state='missing'; layer='L-chain'; anchors=@{ note='no in-flight chain' } }
  } else {
    $probes += @{ id='LP-01'; state='missing'; layer='L-chain'; anchors=@{ note='probe unreachable'; raw=($line -replace '\s+', ' ') } }
  }
} catch {
  $probes += @{ id='LP-01'; state='missing'; layer='L-chain'; anchors=@{ note='probe exception' } }
}

# ---------- LP-02 daemon heartbeat (4 daemons, healthz probe, N=3 consecutive miss) ----------
$state = @{ miss = @{} }
if (Test-Path $statePath) { try { $state = Get-Content $statePath -Raw | ConvertFrom-Json } catch {} }
if (-not $state.miss) { $state | Add-Member -NotePropertyName miss -NotePropertyValue (@{}) -Force }

$daemonTargets = @(
  @{ name='trirlc'; port=8711; remote=$false },
  @{ name='trimlc'; port=8713; remote=$false },
  @{ name='trirmc'; port=8710; remote='R-HY-8.155.54.79' },
  @{ name='trimmc'; port=8712; remote='M-SG-47.245.122.61' }
)
foreach ($d in $daemonTargets) {
  $ok = $false
  try {
    if ($d.remote) {
      $out = & ssh -o ConnectTimeout=8 -J sg-ecs-server $d.remote "curl -s -m 5 http://127.0.0.1:$($d.port)/healthz" 2>$null | Out-String
    } else {
      $out = & curl.exe -s -m 5 ("http://127.0.0.1:{0}/healthz" -f $d.port) 2>$null | Out-String
    }
    $ok = ($out -match '"ok"\s*:\s*true')
  } catch { $ok = $false }
  $key = $d.name
  $missN = 0
  if ($state.miss.PSObject.Properties[$key]) { $missN = [int]$state.miss.$key }
  if ($ok) {
    if ($missN -ge $daemonMissN) {
      $probes += @{ id='LP-02'; state='green'; layer='L-daemon'; anchors=@{ daemon=$key; port=$d.port; note='recovered'; missed_ticks_before=$missN } }
    } else {
      $probes += @{ id='LP-02'; state='green'; layer='L-daemon'; anchors=@{ daemon=$key; port=$d.port; note='healthz ok' } }
    }
    $state.miss | Add-Member -NotePropertyName $key -NotePropertyValue 0 -Force
  } else {
    $missN++
    $state.miss | Add-Member -NotePropertyName $key -NotePropertyValue $missN -Force
    if ($missN -ge $daemonMissN) {
      $probes += @{ id='LP-02'; state='red'; layer='L-daemon'; anchors=@{ daemon=$key; port=$d.port; missed_ticks=$missN; threshold_n=$daemonMissN } }
    }
  }
}

# ---------- LP-03 supply link drift (8713 mc_link field value-watch) ----------
try {
  $mlcOut = & curl.exe -s -m 5 'http://127.0.0.1:8713/healthz' 2>$null | Out-String
  $mlcLink = ''
  if ($mlcOut -match '"mc_link"\s*:\s*"([^"]+)"') { $mlcLink = $Matches[1] }
  $prev = ''
  if ($state.PSObject.Properties['mclink']) { $prev = [string]$state.mclink }
  if ($mlcLink -and $prev -and ($mlcLink -ne $prev)) {
    $probes += @{ id='LP-03'; state='red'; layer='L-supply'; anchors=@{ link='8713.mc_link'; old=$prev; new=$mlcLink; note='state drift' } }
  } elseif ($mlcLink) {
    $probes += @{ id='LP-03'; state='green'; layer='L-supply'; anchors=@{ mc_link=$mlcLink; note='stable since last tick' } }
  } else {
    $probes += @{ id='LP-03'; state='missing'; layer='L-supply'; anchors=@{ note='8713 mc_link field absent' } }
  }
  if ($mlcLink) { $state | Add-Member -NotePropertyName mclink -NotePropertyValue $mlcLink -Force }
} catch {
  $probes += @{ id='LP-03'; state='missing'; layer='L-supply'; anchors=@{ note='probe exception' } }
}

# ---------- LP-04 cost threshold (DS balance API direct, server-side key, zero value exfil) ----------
try {
  $balJson = & ssh -o ConnectTimeout=15 -J sg-ecs-server R-HY-8.155.54.79 'K=$(grep -oP "sk-[A-Za-z0-9]+" /home/fleet/.dsh/.credentials.yaml 2>/dev/null | head -1); curl -s -m 10 -H "Authorization: Bearer $K" https://api.deepseek.com/user/balance' 2>$null | Out-String
  $balCny = $null
  $m = [regex]::Match($balJson, '"balance_cny"\s*:\s*"?([\d.]+)')
  if ($m.Success) { $balCny = [double]$m.Groups[1].Value }
  if ($null -ne $balCny) {
    $st = if ($balCny -le $capCny) { 'red' } else { 'green' }
    $probes += @{ id='LP-04'; state=$st; layer='L-cost'; anchors=@{ balance_cny=$balCny; cap_cny=$capCny; source='DS balance API' } }
    if ($balCny -le $capCny) {
      @{ frozen = $true; since = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ'); balance_cny = $balCny; cap_cny = $capCny } |
        ConvertTo-Json | Set-Content -Path (Join-Path $dir 'frozen.json') -Encoding UTF8
      Add-Content -Path $log -Value "$ts LP04_FREEZE balance=$balCny cap=$capCny STOP_NEW_DISPATCH_FLAG_SET" -Encoding UTF8
    } else {
      if (Test-Path (Join-Path $dir 'frozen.json')) { Remove-Item (Join-Path $dir 'frozen.json') -Force }
    }
  } else {
    $probes += @{ id='LP-04'; state='missing'; layer='L-cost'; anchors=@{ note='DS balance API unavailable'; raw_head=($balJson -replace '\s+', ' ').Substring(0, [Math]::Min(100, ($balJson -replace '\s+', ' ').Length)) } }
  }
} catch {
  $probes += @{ id='LP-04'; state='missing'; layer='L-cost'; anchors=@{ note='probe exception' } }
}

# ---------- LP-05 clock skew (local vs sg epoch) ----------
try {
  $sgRaw = & ssh -o ConnectTimeout=8 $sg "date -u +%s" 2>$null | Select-Object -First 1
  if ($sgRaw -match '^\d{9,}$') {
    $skew = $nowEpoch - [int64]$sgRaw
    $st = if ([Math]::Abs($skew) -gt $clockSkewSec) { 'red' } else { 'green' }
    $probes += @{ id='LP-05'; state=$st; layer='L-clock'; anchors=@{ local_epoch=$nowEpoch; base_epoch=[int64]$sgRaw; skew_sec=$skew; threshold_sec=$clockSkewSec } }
  } else {
    $probes += @{ id='LP-05'; state='missing'; layer='L-clock'; anchors=@{ note='base clock unreachable' } }
  }
} catch {
  $probes += @{ id='LP-05'; state='missing'; layer='L-clock'; anchors=@{ note='probe exception' } }
}

# ---------- emit three-state report + persist state + log ----------
$report = @{ check_time=$ts; host=$env:COMPUTERNAME; contract='TCOS-CONTRACT-LIVENESS-PROBES-V1'; probes=$probes }
$report | ConvertTo-Json -Depth 5 | Set-Content -Path $reportPath -Encoding UTF8
$state | ConvertTo-Json -Depth 4 | Set-Content -Path $statePath -Encoding UTF8
$red = @($probes | Where-Object { $_.state -eq 'red' })
$miss = @($probes | Where-Object { $_.state -eq 'missing' })
Add-Content -Path $log -Value "$ts TICK red=$($red.Count) missing=$($miss.Count) green=$($probes.Count - $red.Count - $miss.Count)" -Encoding UTF8
foreach ($r in $red) { Add-Content -Path $log -Value "$ts RED $($r.id) $($r.layer) $($r.anchors | ConvertTo-Json -Compress -Depth 3)" -Encoding UTF8 }

# ---------- CC4 three-source reconciliation (one-tick dual-use, appends to same report) ----------
# Sources: (1) sg tmux duty windows (2) local session names (3) TCOS executors.
# Three-state listing per seat: confirmed (2+ sources) / partial (2 sources) / single (1 source only).
# Facts+anchors only, no recommendation fields (D-39 not migrated).

$reconSources = @{}

try {
  $tmuxRaw = & ssh -o ConnectTimeout=10 M-SG-47.245.122.61 "bash /home/fleet/.fade/os-probes/sg-tmux.sh" 2>$null
  $sgSeats = @($tmuxRaw | Where-Object { $_ -match '^m-duty-' } | Sort-Object -Unique)
  $reconSources['sg_tmux'] = @{ count = $sgSeats.Count; seats = $sgSeats }
} catch {
  $reconSources['sg_tmux'] = @{ count = 0; seats = @(); note = 'probe unreachable' }
}

try {
  $sessDir = 'C:\Users\jedih\.claude\projects\D--Code-ai-TriMetaverse'
  $seatNames = New-Object System.Collections.Generic.List[string]
  Get-ChildItem $sessDir -Filter *.jsonl -File -ErrorAction SilentlyContinue | ForEach-Object {
    $m = Select-String -Path $_.FullName -Pattern '"customTitle"\s*:\s*"(m-[^"]+)"' -List -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($m) { $seatNames.Add($m.Matches[0].Groups[1].Value) }
  }
  $localSeats = @($seatNames | Sort-Object -Unique)
  $reconSources['local_sessions'] = @{ count = $localSeats.Count; seats = $localSeats }
} catch {
  $reconSources['local_sessions'] = @{ count = 0; seats = @(); note = 'probe exception' }
}

try {
  $execRaw = & curl.exe -s -m 5 'http://127.0.0.1:8714/v1/executors' 2>$null | Out-String
  $execIds = @()
  if ($execRaw -match '"executors"\s*:\s*\[([^\]]*)\]') {
    $execIds = @([regex]::Matches($Matches[1], '"executor_id"\s*:\s*"([^"]+)"') | ForEach-Object { $_.Groups[1].Value })
  }
  $reconSources['tcos_executors'] = @{ count = $execIds.Count; seats = @($execIds) }
} catch {
  $reconSources['tcos_executors'] = @{ count = 0; seats = @(); note = 'probe exception' }
}

# seat-level three-state listing (union of all source seats)
$allSeats = @(($reconSources['sg_tmux'].seats) + ($reconSources['local_sessions'].seats) + ($reconSources['tcos_executors'].seats) | Sort-Object -Unique)
$seatStates = @()
foreach ($s in $allSeats) {
  $present = @()
  if ($reconSources['sg_tmux'].seats -contains $s) { $present += 'sg_tmux' }
  if ($reconSources['local_sessions'].seats -contains $s) { $present += 'local_sessions' }
  if ($reconSources['tcos_executors'].seats -contains $s) { $present += 'tcos_executors' }
  $st = switch ($present.Count) { { $_ -ge 2 } { 'confirmed' } 1 { 'single' } default { 'absent' } }
  $seatStates += @{ seat = $s; present_in = $present; state = $st }
}
$recon = @{
  check_time = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
  sources = $reconSources
  seats = $seatStates
  summary = @{
    total_seats = $allSeats.Count
    confirmed = @($seatStates | Where-Object { $_.state -eq 'confirmed' }).Count
    single = @($seatStates | Where-Object { $_.state -eq 'single' }).Count
  }
}
$recon | ConvertTo-Json -Depth 5 | Set-Content -Path (Join-Path $dir 'reconciliation.json') -Encoding UTF8
Add-Content -Path $log -Value "$ts CC4_RECON seats=$($allSeats.Count) confirmed=$($recon.summary.confirmed) single=$($recon.summary.single) tcos_exec=$($reconSources['tcos_executors'].count)" -Encoding UTF8
exit 0
