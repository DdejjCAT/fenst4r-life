# mervkoa.ps1 - installer for OpenCode 2 / @opencode/cli (vibecode proxy)
#
# Generate opencode.json with EVERY provider/model the proxy currently serves.
# Model list is fetched live, so a re-run is also a refresh ("auto"/all models).
#
#   primary : https://nevpn2.fenst4r.live/v1   (full list)
#   mirror  : https://fenst4r.live/api/v1      (full mirror, used if primary is dead)
#
# Usage:
#   irm https://raw.githubusercontent.com/DdejjCAT/fenst4r-life/main/mervkoa.ps1 | iex
#   # or after download:
#   powershell -ExecutionPolicy Bypass -File .\mervkoa.ps1
#   powershell -ExecutionPolicy Bypass -File .\mervkoa.ps1 -RefreshOnly   # just refresh models/config
#
param(
    [string]$PrimaryBase = 'https://nevpn2.fenst4r.live/v1',
    [string]$MirrorBase  = 'https://fenst4r.live/api/v1',
    [string]$ApiKey      = '',
    [switch]$RefreshOnly,
    [switch]$NoMirror
)

& {
$ErrorActionPreference = 'Stop'
try { Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force } catch {}
# TheProcess scope above dies with this window; make local scripts runnable later.
try {
  Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned -Force
} catch {
  Write-Host "    Warning: could not set CurrentUser execution policy: $($_.Exception.Message)" -ForegroundColor Yellow
}
[Net.ServicePointManager]::SecurityProtocol = 'Tls12'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}

function Info($m) { Write-Host "==> $m" -ForegroundColor Cyan }
function Warn($m) { Write-Host "    $m" -ForegroundColor Yellow }
function Fail($m) { throw $m }

function Update-SessionPath {
  $known = $env:Path -split ';'
  $saved = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
  foreach ($p in $saved -split ';') { if ($p -and $known -notcontains $p) { $env:Path += ";$p" } }
}

function Get-NodeMajor {
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) { return 0 }
  try {
    $v = (& node -v).Trim()
    return [int](($v -replace '^v', '').Split('.')[0])
  } catch { return 0 }
}

# Returns the npm command to use. Node 20+ is required by @opencode/cli 2.x.
function Ensure-Node {
  Update-SessionPath
  $major = Get-NodeMajor
  if ($major -ge 20) { return (Get-Command npm).Source }

  Info "Node.js $major found - need 20+, installing Node.js LTS"
  if (Get-Command winget -ErrorAction SilentlyContinue) {
    winget install --id OpenJS.NodeJS.LTS -e --source winget --accept-package-agreements --accept-source-agreements --disable-interactivity
    Update-SessionPath
    $major = Get-NodeMajor
    if ($major -ge 20) { return (Get-Command npm).Source }
    Warn "winget install did not update Node in this session, trying portable build"
  }

  # No admin rights: portable ZIP in %LOCALAPPDATA%, no registry/PATH changes.
  try {
    $ProgressPreference = 'SilentlyContinue'
    $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
    $lts = (Invoke-RestMethod 'https://nodejs.org/dist/index.json') | Where-Object { $_.lts } | Select-Object -First 1
    $ver = $lts.version
    $zipName = "node-$ver-win-$arch.zip"
    $dirName = "node-$ver-win-$arch"
    $zip = Join-Path $env:TEMP $zipName
    $root = Join-Path $env:LOCALAPPDATA 'Programs'
    $dir = Join-Path $root $dirName
    Invoke-WebRequest "https://nodejs.org/dist/$ver/$zipName" -OutFile $zip -UseBasicParsing
    New-Item -ItemType Directory -Force -Path $root | Out-Null
    Expand-Archive -Path $zip -DestinationPath $root -Force
    $env:Path = "$dir;$env:Path"
    $npmPath = Join-Path $dir 'npm.cmd'
    if (Test-Path $npmPath) { return $npmPath }
  } catch { Warn $_.Exception.Message }

  Fail "Node.js 20+ is required. Install Node.js LTS from https://nodejs.org and run this script again."
}

# ---------------------------------------------------------------- models

# Fallback if the live list cannot be fetched (kept intentionally small).
$FallbackModelsJson = @'
{"data":[
{"id":"auto","name":"Auto (free failover)","provider":"auto"},
{"id":"mineassist","name":"MineAssist Agent","provider":"mineassist","context_length":256000},
{"id":"mineassist/free","name":"MineAssist Free (Default)","provider":"mineassist","context_length":256000},
{"id":"mineassist/standard","name":"MineAssist Standard (Model II)","provider":"mineassist","context_length":256000},
{"id":"kilo-auto/free","name":"Kilo Auto Free (router)","provider":"kilo","context_length":256000},
{"id":"nvidia/nemotron-3.5-super-vl:free","name":"NVIDIA Nemotron 3.5 Super VL (free)","provider":"kilo","context_length":1000000,"architecture":{"input_modalities":["text","image"]}},
{"id":"nvidia/nemotron-3.5-lightning:free","name":"NVIDIA Nemotron 3.5 Lightning (free)","provider":"kilo","context_length":1000000},
{"id":"nvidia/nemotron-3-ultra-550b-a55b:free","name":"NVIDIA Nemotron 3 Ultra (free)","provider":"kilo","context_length":1000000},
{"id":"openrouter/free","name":"OpenRouter Free Router","provider":"kilo","context_length":200000},
{"id":"baidu/ernie-5.5-flash-preview:free","name":"Baidu ERNIE 5.5 Flash (free)","provider":"kilo","context_length":1024000},
{"id":"particle-ai/particle-1:free","name":"Particle AI Particle-1 (free)","provider":"kilo","context_length":1048576},
{"id":"liquid/lfm-3-1.7b:free","name":"LiquidAI LFM3 1.7B (free)","provider":"kilo","context_length":262144},
{"id":"gpt-oss-120b","name":"Vyce GPT-OSS 120B","provider":"vyce","context_window":128000},
{"id":"google/gemma-4-26b-a4b-it:free","name":"Zveno Gemma 4 26B (free)","provider":"zveno","context_length":262144},
{"id":"deepseek-ai/DeepSeek-V4-Flash-0731","name":"Dahl DeepSeek V4 Flash","provider":"dahl"},
{"id":"gemini-flash-lite-latest","name":"Gemini Flash-Lite Latest","provider":"gemini"}
]}
'@

function Get-ModelList([string]$BaseUrl) {
  $url = ($BaseUrl.TrimEnd('/')) + '/models'
  try {
    $r = Invoke-RestMethod -Uri $url -Method Get -TimeoutSec 45 -Headers @{ 'User-Agent' = 'mervkoa-installer/2.0'; 'Accept' = 'application/json' }
    $data = @($r.data)
    if ($data.Count -ge 3) { return $data }
    Warn "model list from $url is too short ($($data.Count))"
  } catch {
    Warn "could not fetch $url : $($_.Exception.Message)"
  }
  return @()
}

function Get-ModelContext($m) {
  foreach ($k in 'context_length', 'context_window', 'max_context_length', 'context', 'max_input_tokens') {
    $prop = $m.PSObject.Properties[$k]
    if ($prop -and $prop.Value) {
      $n = 0
      if ([int64]::TryParse([string]$prop.Value, [ref]$n) -and $n -gt 0) { return $n }
    }
  }
  return 0
}

function Test-Vision($m) {
  try {
    if ($m.architecture) {
      if ($m.architecture.modality -match '(?i)image') { return $true }
      if (@($m.architecture.input_modalities) -contains 'image') { return $true }
    }
  } catch {}
  $id = [string]$m.id
  return [bool]($id -match '(?i)(vision|-vl($|[-/])|vl-|omni|multimodal|image|gemini|claude|gpt-4o|gpt-5|^o[34]|llava|pixtral|molmo|gemma-3|gemma-4|qwen.*vl)')
}

function ConvertTo-Slug([string]$s) {
  $x = ($s -replace '[^A-Za-z0-9]+', '-').Trim('-').ToLowerInvariant()
  if (-not $x) { $x = 'model' }
  if ($x.Length -gt 64) { $x = $x.Substring(0, 64).Trim('-') }
  return $x
}

function Get-ProviderLabel([string]$id) {
  $map = @{
    'auto'       = 'Auto router (free, failover)'
    'kilo'       = 'Kilo gateway (free)'
    'zveno'      = 'Zveno (free)'
    'vyce'       = 'Vyce (free)'
    'dahl'       = 'Dahl (free)'
    'gemini'     = 'Gemini (local xray)'
    'tokenshop'  = 'Token-Shop (paid, panel token)'
    'mineassist' = 'MineAssist agent'
  }
  if ($map.ContainsKey($id)) { return $map[$id] }
  return $id
}

function New-ProviderEntry([string]$Key, [string]$Label, [string]$BaseUrl, [string]$KeyValue, $Models) {
  $table = [ordered]@{}
  $used = @{}
  foreach ($m in $Models) {
    $slug = ConvertTo-Slug ([string]$m.id)
    if ($used.ContainsKey($slug)) {
      $i = 2
      while ($used.ContainsKey("$slug-$i")) { $i++ }
      $slug = "$slug-$i"
    }
    $used[$slug] = $true
    $table[$slug] = [ordered]@{
      modelID      = [string]$m.id
      name         = [string]$m.name
      limit        = [ordered]@{ context = [int64]$m.ctx; output = [int64]$m.out }
      capabilities = [ordered]@{
        tools  = $true
        input  = @( if ($m.vision) { 'text', 'image' } else { 'text' } )
        output = @('text')
      }
    }
  }
  return [ordered]@{
    name     = $Label
    package  = '@opencode/ai/providers/openai-compatible'
    settings = [ordered]@{ baseURL = $BaseUrl; apiKey = $KeyValue }
    models   = $table
  }
}

function Get-ExistingApiKey([string]$File) {
  try {
    if (-not (Test-Path $File)) { return '' }
    $j = Get-Content $File -Raw -Encoding UTF8 | ConvertFrom-Json
    foreach ($p in $j.providers.PSObject.Properties) {
      $k = [string]$p.Value.settings.apiKey
      if ($k -and $k -ne 'YOUR_API_KEY_HERE') { return $k }
    }
  } catch {}
  return ''
}

function Build-Config($Models, [string]$KeyValue, [string]$Primary, [string]$Mirror, [bool]$UseMirror) {
  # нормализуем модели
  $norm = @()
  foreach ($m in $Models) {
    if (-not $m.id) { continue }
    $p = ''
    $pp = $m.PSObject.Properties['provider']
    if ($pp) { $p = [string]$pp.Value }
    if (-not $p) { $p = 'kilo' }
    $name = ''
    foreach ($nk in 'name', 'display_name') {
      $np = $m.PSObject.Properties[$nk]
      if ($np -and $np.Value) { $name = [string]$np.Value; break }
    }
    if (-not $name) { $name = [string]$m.id }
    $ctx = Get-ModelContext $m
    if ($ctx -le 0) { $ctx = 131072 }
    $out = 32768
    if ($ctx -ge 1000000) { $out = 65536 }
    if ([string]$m.id -match '(?i)(flash-lite|nano|mini|1\.7b|small|air)') { $out = [Math]::Min($out, 16384) }
    if ($out -gt $ctx) { $out = $ctx }
    $norm += [pscustomobject]@{
      id     = [string]$m.id
      name   = $name
      provider = $p.ToLowerInvariant()
      ctx    = [int64]$ctx
      out    = [int64]$out
      vision = (Test-Vision $m)
    }
  }
  if (-not $norm.Count) { Fail 'no models to write' }

  $order = @('auto', 'mineassist', 'gemini', 'kilo', 'vyce', 'dahl', 'zveno', 'tokenshop')
  $provIds = @($norm | ForEach-Object { $_.provider } | Select-Object -Unique)
  $sorted = @()
  foreach ($p in $order) { if ($provIds -contains $p) { $sorted += $p } }
  foreach ($p in $provIds) { if ($sorted -notcontains $p) { $sorted += $p } }

  # primary first, mirror second
  $hosts = @()
  $hosts += [pscustomobject]@{ Prefix = 'nevpn2-'; Base = $Primary }
  if ($UseMirror) { $hosts += [pscustomobject]@{ Prefix = ''; Base = $Mirror } }

  $providers = [ordered]@{}
  foreach ($h in $hosts) {
    foreach ($p in $sorted) {
      $models = @($norm | Where-Object { $_.provider -eq $p })
      $key = $h.Prefix + 'mervkoa-' + $p
      $label = if ($h.Prefix) { 'n2 - ' + (Get-ProviderLabel $p) } else { (Get-ProviderLabel $p) }
      $providers[$key] = New-ProviderEntry $key $label $h.Base $KeyValue $models
    }
  }

  $defaultModel = 'nevpn2-mervkoa-auto/auto'
  if (-not $providers.Contains('nevpn2-mervkoa-auto')) { $defaultModel = 'nevpn2-mervkoa-' + $sorted[0] + '/' + (ConvertTo-Slug ([string](@($norm | Where-Object { $_.provider -eq $sorted[0] })[0].id))) }

  return [ordered]@{
    '$schema'    = 'https://opencode.ai/config.json'
    model        = $defaultModel
    small_model  = $defaultModel
    providers    = $providers
  }, $sorted, $norm.Count
}

try {
  Info "vibecode by @error_kill - OpenCode installer (all providers/models)"

  $homeDir = $env:USERPROFILE
  if (-not $homeDir) { $homeDir = $HOME }
  $dir = Join-Path $homeDir '.config\opencode'
  $file = Join-Path $dir 'opencode.json'

  if (-not $RefreshOnly) {
    $npm = Ensure-Node
    Info "Using npm: $npm ($(& $npm -v))"

    # Stale npm shims from a failed install point to a missing bin/opencode.exe.
    Remove-Item "$env:APPDATA\npm\opencode*" -Force -ErrorAction SilentlyContinue

    Info "Installing @opencode/cli"
    & $npm uninstall -g opencode-ai
    $npmMajor = [int]((& $npm -v).Trim().Split('.')[0])
    $prefix = @('-g', '--prefix', "$env:APPDATA\npm")
    if ($npmMajor -ge 11) {
      & $npm install @prefix --allow-scripts=@opencode/cli @opencode/cli@latest
    } else {
      & $npm install @prefix @opencode/cli@latest
    }
    if ($LASTEXITCODE -ne 0) { Fail "npm install failed (exit $LASTEXITCODE)" }
  } else {
    Info "RefreshOnly: npm install skipped"
  }

  if (-not $ApiKey) { $ApiKey = Get-ExistingApiKey $file }
  if (-not $ApiKey -and -not $RefreshOnly) { $ApiKey = Read-Host "API key if any (Enter to skip): " }
  if (-not $ApiKey) { $ApiKey = 'YOUR_API_KEY_HERE' }

  Info "Fetching model list: $PrimaryBase/models"
  $models = Get-ModelList $PrimaryBase
  $fromLive = $true
  if (-not $models.Count) {
    Warn "primary unavailable - using built-in fallback list (re-run with -PrimaryBase when it is back)"
    $models = @((ConvertFrom-Json $FallbackModelsJson).data)
    $fromLive = $false
  }

  $cfg, $provIds, $total = Build-Config $models $ApiKey $PrimaryBase $MirrorBase (-not $NoMirror)

  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
  if (Test-Path $file) {
    $bak = "$file.bak.$(Get-Date -Format 'yyyyMMdd-HHmmss')"
    Copy-Item -Path $file -Destination $bak
    Warn "Backed up: $file -> $bak"
  }

  $json = $cfg | ConvertTo-Json -Depth 12
  [System.IO.File]::WriteAllText($file, $json, (New-Object System.Text.UTF8Encoding($false)))

  try {
    $null = Get-Content $file -Raw -Encoding UTF8 | ConvertFrom-Json
  } catch {
    Fail "Generated config is invalid JSON: $($_.Exception.Message)"
  }

  $copy = if ($NoMirror) { 'off' } else { $MirrorBase }
  Info "Done! providers: $($provIds.Count) ($($provIds -join ', ')), models: $total, source: $(if ($fromLive) { 'live' } else { 'fallback' })"
  Write-Host "Config: $file"
  Write-Host "Mirror: $copy"
  Write-Host "Run:    opencode"
} catch {
  Write-Host "ERROR: $($_.Exception.Message)" -ForegroundColor Red
}
}
