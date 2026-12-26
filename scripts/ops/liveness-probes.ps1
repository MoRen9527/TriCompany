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
$treeStallSec  = 300           # LP-01: 007-tree stall >5min = red (CEO 2026-12-08 11:37 order, 'hurry up')
$daemonMissN   = 3             # LP-02: 3 consecutive missed ticks = red
$clockSkewSec   = 60           # LP-05: |skew| > 60s = red
$cronFailThresh = 36           # LP-06: default (BOD sec-184) - overridden by env TRICO_OS_LP06_THRESHOLD (D-102 no hardcoded constants)
$envT = $env:TRICO_OS_LP06_THRESHOLD
if ($envT) { $cronFailThresh = [int]$envT }
$capCny        = 10            # LP-04: hard cap, version-layer gate, non-amplifiable

$sg = 'M-SG-47.245.122.61'
$nowEpoch = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$ts = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')

$probes = @()
$state = [pscustomobject]@{}
if (Test-Path $statePath) { try { $state = Get-Content $statePath -Raw | ConvertFrom-Json } catch {} }
if (-not $state.miss) { $state | Add-Member -NotePropertyName miss -NotePropertyValue (@{}) -Force }
$healthzOut = @{}

# ---------- LP-01 007-tree stall (CEO target, threshold 300s, escalation [m-cos,BOD]) ----------
# Form replicated from bod-chain-watch (git epoch + journal mtime, take max). Silent-window guard embedded.
$lp01Tree = 'docs/workflow/operating-records/2026-W50/trees/20261207-dem007-ipd-gate'
$lp01State = 'lp01_007_stalled'
# [CTO ruling 5b0d6c3ca 2026-12-13] Generic hold/closed skip (dual-source OR: node-status tail hold/tree_closed + tree-op closeout). Suspended-tree stall = normal, not a break. O(1) tail read; auto-recovers when tree reactivates.
$holdProbeRaw = & ssh -o ConnectTimeout=10 M-SG-47.245.122.61 "sudo -u fleet tail -n 1 '/srv/fleet/TriMetaverse/$lp01Tree/node-status.jsonl' 2>/dev/null; sudo -u fleet grep -h -o '`"closed`"' /srv/fleet/TriMetaverse/$lp01Tree/tree-op*.json 2>/dev/null | head -1" 2>$null
$isHold = $false
$holdReadFail = $false
$holdJoined = ($holdProbeRaw | Where-Object { $_ }) -join ' '
if ($holdJoined -match '"status"\s*:\s*"hold"' -or $holdJoined -match 'tree_closed' -or $holdJoined -match '"closed"') {
  $isHold = $true
  Add-Content -Path $log -Value "$ts LP01_HOLD_SKIP tree=007 source=node-status-tail+tree-op-closeout" -Encoding UTF8
  $probes += @{ id='LP-01'; state='expected'; layer='L-chain'; anchors=@{ tree='007-dem007-ipd-gate'; hold_skip=$true } }
  if ($state.PSObject.Properties['lp01_red_streak']) { $state.lp01_red_streak = 0 }
  if ($state.PSObject.Properties['lp01_inconcl_streak']) { $state.lp01_inconcl_streak = 0 }
}
elseif ([string]::IsNullOrEmpty($holdJoined)) {
  $holdReadFail = $true
}
if ($holdReadFail) {
  # [CTO ruling 2026-12-26 item2] hold read failure = fail-safe, no WAKE arming. Reinforcement b: explicit log. Reinforcement c: >=3 consecutive inconclusive escalates to real alarm.
  $ic = 0; if ($state.PSObject.Properties['lp01_inconcl_streak']) { $ic = [int]$state.lp01_inconcl_streak }
  $ic = $ic + 1
  $state | Add-Member -NotePropertyName lp01_inconcl_streak -NotePropertyValue $ic -Force
  Add-Content -Path $log -Value "$ts LP01_INCONCLUSIVE streak=$ic (hold-probe read fail; fail-safe no-wake)" -Encoding UTF8
  $probes += @{ id='LP-01'; state='expected-inconclusive'; layer='L-chain'; anchors=@{ tree='007-dem007-ipd-gate'; inconcl_streak=$ic } }
  if ($ic -ge 3) {
    $flaggedI = 0
    if ($state.PSObject.Properties['lp01_007_inconcl_alerted']) { $flaggedI = [int]$state.lp01_007_inconcl_alerted }
    if ($flaggedI -eq 0) {
      Add-Content -Path $log -Value "$ts LP01_INCONCLUSIVE_ESCALATED streak=$ic WAKE_DISPATCHED m-cos+BOD (probe-dead guard)" -Encoding UTF8
      $claude = (Get-Command claude -ErrorAction SilentlyContinue).Source
      if ($claude) {
        $prompt = "Mechanical liveness event: LP-01 hold-probe inconclusive x$ic (probe-dead guard escalation). Use SendMessage to 'm-cos' AND 'bod' with exactly this event line, then reply DONE and stop. No other actions."
        Start-Process -FilePath 'powershell' -WindowStyle Hidden -ArgumentList @('-NoProfile','-Command', ("& '{0}' -p --permission-mode bypassPermissions -n tcos-liveness-wake '{1}'" -f $claude, ($prompt -replace "'", "''"))) | Out-Null
      }
      $state | Add-Member -NotePropertyName lp01_007_inconcl_alerted -NotePropertyValue 1 -Force
    }
  }
}
if (-not $isHold -and -not $holdReadFail) { try {
  $raw = & ssh -o ConnectTimeout=10 M-SG-47.245.122.61 "sudo -u fleet git -C /srv/fleet/TriMetaverse log -1 --format=%ct -- '$lp01Tree' 2>/dev/null; sudo -u fleet stat -c %Y '/srv/fleet/TriMetaverse/$lp01Tree/ipd-journal.jsonl' 2>/dev/null" 2>$null
  $nums = @($raw | Where-Object { $_ -match '^\d{9,}$' } | ForEach-Object { [int64]$_ })
  if ($nums.Count -ge 1) {
    if ($state.PSObject.Properties['lp01_inconcl_streak']) { $state.lp01_inconcl_streak = 0 }
    $last = ($nums | Measure-Object -Maximum).Maximum
    $stall = $nowEpoch - $last
    $u = (Get-Date).ToUniversalTime()
    $inSilent = ($u.Year -eq 2026 -and $u.Month -eq 12 -and $u.Day -eq 8 -and $u.Hour -ge 6 -and $u.Hour -lt 10)
    $st = if ($stall -gt $treeStallSec) { 'red' } else { 'green' }
    if ($inSilent -and $st -eq 'red') { $st = 'expected' }
    $probes += @{ id='LP-01'; state=$st; layer='L-chain'; anchors=@{ tree='007-dem007-ipd-gate'; last_epoch=$last; stall_sec=$stall; threshold_sec=$treeStallSec; silent_guard=$inSilent } }
    $flagged = 0
    if ($state.PSObject.Properties[$lp01State]) { $flagged = [int]$state.$lp01State }
    if ($st -eq 'red') {
      # [CTO ruling 2026-12-26 item1] red two-tick debounce. Reinforcement a: consecutive bound time-window (gap>900s=3x tick not consecutive).
      $rs = 1
      $lr = 0
      if ($state.PSObject.Properties['lp01_red_streak']) { $rs = [int]$state.lp01_red_streak + 1 }
      if ($state.PSObject.Properties['lp01_lastred_epoch']) { $lr = [int64]$state.lp01_lastred_epoch }
      if ($lr -gt 0 -and ($nowEpoch - $lr) -gt 900) { $rs = 1 }
      $state | Add-Member -NotePropertyName lp01_red_streak -NotePropertyValue $rs -Force
      $state | Add-Member -NotePropertyName lp01_lastred_epoch -NotePropertyValue $nowEpoch -Force
      if ($rs -lt 2) {
        Add-Content -Path $log -Value "$ts LP01_RED_DEBOUNCE stall=$stall streak=$rs (single-tick red; no-wake pending confirm)" -Encoding UTF8
      } elseif ($flagged -eq 0) {
        Add-Content -Path $log -Value "$ts LP01_STALL stall=$stall tree=007 streak=$rs WAKE_DISPATCHED m-cos+BOD" -Encoding UTF8
        $claude = (Get-Command claude -ErrorAction SilentlyContinue).Source
        if ($claude) {
          $prompt = "Mechanical liveness event: 007 tree stall_sec=$stall (threshold $treeStallSec, confirmed $rs consecutive ticks). Use SendMessage to 'm-cos' AND 'bod' with exactly this event line, then reply DONE and stop. No other actions."
          Start-Process -FilePath 'powershell' -WindowStyle Hidden -ArgumentList @('-NoProfile','-Command', ("& '{0}' -p --permission-mode bypassPermissions -n tcos-liveness-wake '{1}'" -f $claude, ($prompt -replace "'", "''"))) | Out-Null
        }
        $state | Add-Member -NotePropertyName $lp01State -NotePropertyValue 1 -Force
      }
    } elseif ($st -eq 'green') {
      if ($state.PSObject.Properties['lp01_red_streak']) { $state.lp01_red_streak = 0 }
      if ($flagged -eq 1) {
        Add-Content -Path $log -Value "$ts LP01_RECOVER stall=$stall" -Encoding UTF8
        $state | Add-Member -NotePropertyName $lp01State -NotePropertyValue 0 -Force
      }
    }
  } else {
    $probes += @{ id='LP-01'; state='missing'; layer='L-chain'; anchors=@{ note='007 tree probe unreachable' } }
  }
} catch {
  $probes += @{ id='LP-01'; state='missing'; layer='L-chain'; anchors=@{ note='probe exception' } }
} }

# ---------- LP-02 daemon heartbeat (4 daemons, healthz probe, N=3 consecutive miss) ----------
$daemonTargets = @(
  @{ name='trirlc'; port=8711; remote=$false },
  @{ name='trimlc'; port=8713; remote=$false },
  @{ name='trirmc'; port=8710; remote='R-HY-8.155.54.79' },
  @{ name='trimmc'; port=8712; remote='M-SG-47.245.122.61' }
)
foreach ($d in $daemonTargets) {
  $key = $d.name
  $ok = $false
  try {
    if ($d.remote) {
      $out = & ssh -o ConnectTimeout=8 -J sg-ecs-server $d.remote "curl -s -m 5 http://127.0.0.1:$($d.port)/healthz" 2>$null | Out-String
    } else {
      $out = & curl.exe -s -m 5 ("http://127.0.0.1:{0}/healthz" -f $d.port) 2>$null | Out-String
    }
    $ok = ($out -match '"ok"\s*:\s*true')
    $healthzOut[$key] = $out
  } catch { $ok = $false }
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

# ---------- LP-06 cron degradation (TriMMC consecutiveFailures > 3, escalation [m-cos,BOD]) ----------
try {
  $cronOut = $healthzOut['trimmc']
  $cronFail = -1
  if ($cronOut -match '"consecutiveFailures"\s*:\s*(\d+)') { $cronFail = [int]$Matches[1] }
  if ($cronFail -ge 0) {
    $st6 = if ($cronFail -gt $cronFailThresh) { 'red' } else { 'green' }
    $probes += @{ id='LP-06'; state=$st6; layer='L-daemon'; anchors=@{ daemon='trimmc'; consecutive_failures=$cronFail; threshold=$cronFailThresh } }
    $flag6 = 0
    if ($state.PSObject.Properties['lp06_flagged']) { $flag6 = [int]$state.lp06_flagged }
    if ($st6 -eq 'red' -and $flag6 -eq 0) {
      Add-Content -Path $log -Value "$ts LP06_CRON failures=$cronFail threshold=$cronFailThresh WAKE_DISPATCHED m-cos+BOD" -Encoding UTF8
      $claude = (Get-Command claude -ErrorAction SilentlyContinue).Source
      if ($claude) {
        $prompt6 = "Mechanical liveness event: TriMMC consecutiveFailures=$cronFail (threshold $cronFailThresh). Frequent failures = mechanism problem, cron itself needs rework (CEO 11:37). Use SendMessage to 'm-cos' AND 'bod' with exactly this event line, then reply DONE and stop. No other actions."
        Start-Process -FilePath 'powershell' -WindowStyle Hidden -ArgumentList @('-NoProfile','-Command', ("& '{0}' -p --permission-mode bypassPermissions -n tcos-liveness-wake '{1}'" -f $claude, ($prompt6 -replace "'", "''"))) | Out-Null
      }
      $state | Add-Member -NotePropertyName lp06_flagged -NotePropertyValue 1 -Force
    } elseif ($st6 -eq 'green' -and $flag6 -eq 1) {
      Add-Content -Path $log -Value "$ts LP06_RECOVER failures=$cronFail" -Encoding UTF8
      $state | Add-Member -NotePropertyName lp06_flagged -NotePropertyValue 0 -Force
    }
  } else {
    $probes += @{ id='LP-06'; state='missing'; layer='L-daemon'; anchors=@{ note='trimmc healthz consecutiveFailures absent' } }
  }
} catch {
  $probes += @{ id='LP-06'; state='missing'; layer='L-daemon'; anchors=@{ note='probe exception' } }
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
