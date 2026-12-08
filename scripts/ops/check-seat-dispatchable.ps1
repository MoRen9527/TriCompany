# DEM-030 CC4 - dispatch pre-check (read-only gate helper for COO dispatch face)
# Rule: dispatch only if (name registered in daemon agents) AND (state=alive).
# Read-only: this tool performs zero writes, zero dispatches. Facts+anchors only.
# Negative paths (self-test mode -selftest): nonexistent name / alive=false.
# Data source: HY 8710 /internal/v1/agents (X-Internal-Token read from daemon process env, server-side).

param(
  [string]$SeatName = '',
  [switch]$SelfTest
)

$ErrorActionPreference = 'SilentlyContinue'

function Get-AgentRegistry {
  $out = & ssh -o ConnectTimeout=10 -J sg-ecs-server R-HY-8.155.54.79 "bash /home/fleet/.fade/os-probes/hy-agents.sh" 2>$null | Out-String
  if (-not ($out -match '"agents"')) { return $null }
  return $out
}

function Test-SeatDispatchable {
  param([string]$Name, [string]$RegistryJson)
  if (-not $Name) { return @{ dispatchable = $false; reason = 'name_empty' } }
  if (-not $RegistryJson) { return @{ dispatchable = $false; reason = 'registry_unreachable' } }
  # registered check: agentId/name match
  $m = [regex]::Match($RegistryJson, '\{[^{}]*"agentId"\s*:\s*"' + [regex]::Escape($Name) + '"[^{}]*\}')
  if (-not $m.Success) {
    $m = [regex]::Match($RegistryJson, '\{[^{}]*"name"\s*:\s*"' + [regex]::Escape($Name) + '"[^{}]*\}')
  }
  if (-not $m.Success) { return @{ dispatchable = $false; reason = 'name_not_registered'; anchor = @{ seat = $Name } } }
  $blk = $m.Value
  $stateM = [regex]::Match($blk, '"state"\s*:\s*"([^"]*)"')
  $state = if ($stateM.Success) { $stateM.Groups[1].Value } else { '' }
  # alive check: running/active states = alive; resumable/empty/dead = not alive (rc.2 probe bridge_failed anchor)
  $aliveStates = @('running', 'active')
  if ($aliveStates -contains $state.ToLower()) {
    return @{ dispatchable = $true; reason = 'registered_and_alive'; anchor = @{ seat = $Name; state = $state } }
  }
  return @{ dispatchable = $false; reason = 'not_alive'; anchor = @{ seat = $Name; state = $state } }
}

if ($SelfTest) {
  # negative path 1: name not registered
  $reg = Get-AgentRegistry
  $r1 = Test-SeatDispatchable -Name 'nonexistent-probe-seat' -RegistryJson $reg
  Write-Output ("NEG1 nonexistent: dispatchable={0} reason={1}" -f $r1.dispatchable, $r1.reason)
  # negative path 2: registered but not alive (resumable)
  $r2 = Test-SeatDispatchable -Name 'r-duty-sde' -RegistryJson $reg
  Write-Output ("NEG2 resumable-seat: dispatchable={0} reason={1} state={2}" -f $r2.dispatchable, $r2.reason, $r2.anchor.state)
  # positive control: any running seat in registry
  $runM = [regex]::Match($reg, '"state"\s*:\s*"running"')
  if ($runM.Success) { Write-Output "POS-CONTROL: registry has >=1 running seat (positive path available for live dispatch check)" }
  else { Write-Output "POS-CONTROL: no running seat in registry (all resumable/idle - positive path unavailable at this tick)" }
  exit 0
}

if (-not $SeatName) {
  Write-Output "usage: check-seat-dispatchable.ps1 -SeatName <name> | -SelfTest"
  exit 2
}
$reg = Get-AgentRegistry
$r = Test-SeatDispatchable -Name $SeatName -RegistryJson $reg
$r | ConvertTo-Json -Depth 3
