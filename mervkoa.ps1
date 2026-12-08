# mervkoa.ps1 - corrected installer (OpenCode 2 / @opencode/cli)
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

try {
  Info "vibecode by @error_kill - OpenCode installer (fixed)"

  $npm = Ensure-Node
  Info "Using npm: $npm ($(& $npm -v))"

  $key = Read-Host "API key if any (Enter to skip): "
  $keyJson = $key.Replace('\', '\\').Replace('"', '\"')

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

  $dir = Join-Path $env:USERPROFILE '.config\opencode'
  $file = Join-Path $dir 'opencode.json'
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
  if (Test-Path $file) {
    $bak = "$file.bak.$(Get-Date -Format 'yyyyMMdd-HHmmss')"
    Copy-Item -Path $file -Destination $bak
    Warn "Backed up: $file -> $bak"
  }

  $dash = [char]0x2014
  $u1 = 'https://fenst4r.live/api/v1'
  $u2 = 'https://nevpn2.fenst4r.live/v1'

  $config = @"
{
  "$schema": "https://opencode.ai/config.json",
  "model": "mervkoa-auto/auto",
  "small_model": "mervkoa-nvidia/nemotron-ultra",
  "providers": {
    "mervkoa-auto": {
      "name": "mervkoa - auto router (free)",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "https://nevpn2.fenst4r.live/v1", "apiKey": "YOUR_API_KEY_HERE" },
      "models": {
        "auto": { "modelID": "auto", "name": "mervkoa auto", "limit": { "context": 256000, "output": 32768 }, "capabilities": { "tools": true, "input": ["text"], "output": ["text"] } }
      }
    },
    "mervkoa-kilo": {
      "name": "Kilo - Auto router (free)",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "https://fenst4r.live/api/v1", "apiKey": "YOUR_API_KEY_HERE" },
      "models": {
        "auto-free": { "modelID": "kilo-auto/free", "name": "Auto Free (router)", "limit": { "context": 256000, "output": 32768 }, "capabilities": { "tools": true, "input": ["text"], "output": ["text"] } }
      }
    },
    "mervkoa-nvidia": {
      "name": "NVIDIA - Nemotron (free)",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "https://fenst4r.live/api/v1", "apiKey": "YOUR_API_KEY_HERE" },
      "models": {
        "nemotron-ultra": { "modelID": "nvidia/nemotron-3-ultra-550b-a55b:free", "name": "NVIDIA Nemotron 3 Ultra (free)", "limit": { "context": 1000000, "output": 65536 }, "capabilities": { "tools": true, "input": ["text"], "output": ["text"] } },
        "nemotron-super-vl": { "modelID": "nvidia/nemotron-3.5-super-vl:free", "name": "NVIDIA Nemotron 3.5 Super VL (free)", "limit": { "context": 1000000, "output": 131072 }, "capabilities": { "tools": true, "input": ["text", "image"], "output": ["text"] } },
        "nemotron-lightning": { "modelID": "nvidia/nemotron-3.5-lightning:free", "name": "NVIDIA Nemotron 3.5 Lightning (free)", "limit": { "context": 1000000, "output": 65536 }, "capabilities": { "tools": true, "input": ["text"], "output": ["text"] } },
        "nemotron-nano-omni": { "modelID": "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free", "name": "NVIDIA Nemotron 3 Nano Omni (free)", "limit": { "context": 256000, "output": 65536 }, "capabilities": { "tools": true, "input": ["text", "image"], "output": ["text"] } }
      }
    },
    "mervkoa-baidu": {
      "name": "Baidu - ERNIE (free)",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "https://fenst4r.live/api/v1", "apiKey": "YOUR_API_KEY_HERE" },
      "models": {
        "ernie-5.5-flash": { "modelID": "baidu/ernie-5.5-flash-preview", "name": "Baidu ERNIE 5.5 Flash (free)", "limit": { "context": 1024000, "output": 921600 }, "capabilities": { "tools": true, "input": ["text"], "output": ["text"] } }
      }
    },
    "mervkoa-particle": {
      "name": "Particle AI (free)",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "https://fenst4r.live/api/v1", "apiKey": "YOUR_API_KEY_HERE" },
      "models": {
        "particle-1": { "modelID": "particle-ai/particle-1:free", "name": "Particle AI Particle-1 (free)", "limit": { "context": 1048576, "output": 943718 }, "capabilities": { "tools": true, "input": ["text", "image"], "output": ["text"] } }
      }
    },
    "mervkoa-recursive": {
      "name": "Recursive - Flint (free)",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "https://fenst4r.live/api/v1", "apiKey": "YOUR_API_KEY_HERE" },
      "models": {
        "flint-1.1": { "modelID": "recursive/flint-v1.1:free", "name": "Recursive Flint 1.1 (free)", "limit": { "context": 262144, "output": 235929 }, "capabilities": { "tools": true, "input": ["text"], "output": ["text"] } }
      }
    },
    "mervkoa-liquid": {
      "name": "LiquidAI - LFM3 (free)",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "https://fenst4r.live/api/v1", "apiKey": "YOUR_API_KEY_HERE" },
      "models": {
        "lfm-3-1.7b": { "modelID": "liquid/lfm-3-1.7b:free", "name": "LiquidAI LFM3 1.7B (free)", "limit": { "context": 262144, "output": 8192 }, "capabilities": { "tools": true, "input": ["text"], "output": ["text"] } }
      }
    },
    "mervkoa-stealth": {
      "name": "Stealth - Tinsel (free)",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "https://fenst4r.live/api/v1", "apiKey": "YOUR_API_KEY_HERE" },
      "models": {
        "tinsel-alpha": { "modelID": "stealth/tinsel-alpha", "name": "Tinsel Alpha (free)", "limit": { "context": 1048576, "output": 943718 }, "capabilities": { "tools": true, "input": ["text", "image"], "output": ["text"] } }
      }
    },
    "mervkoa-reflection": {
      "name": "Reflection - Beam (free)",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "https://fenst4r.live/api/v1", "apiKey": "YOUR_API_KEY_HERE" },
      "models": {
        "beam-contributor": { "modelID": "reflection/beam-contributor", "name": "Reflection Beam Contributor (free)", "limit": { "context": 1048576, "output": 131072 }, "capabilities": { "tools": true, "input": ["text"], "output": ["text"] } }
      }
    },
    "mervkoa-openrouter": {
      "name": "OpenRouter - Free Router (free)",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "https://fenst4r.live/api/v1", "apiKey": "YOUR_API_KEY_HERE" },
      "models": {
        "openrouter-free": { "modelID": "openrouter/free", "name": "OpenRouter Free Router (free)", "limit": { "context": 200000, "output": 32768 }, "capabilities": { "tools": true, "input": ["text", "image"], "output": ["text"] } }
      }
    },
    "nevpn2-mervkoa-kilo": {
      "name": "nevpn2 - Kilo - Auto router (free)",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "https://nevpn2.fenst4r.live/v1", "apiKey": "YOUR_API_KEY_HERE" },
      "models": {
        "auto-free": { "modelID": "kilo-auto/free", "name": "nevpn2 Auto Free (router)", "limit": { "context": 256000, "output": 32768 }, "capabilities": { "tools": true, "input": ["text"], "output": ["text"] } }
      }
    },
    "nevpn2-mervkoa-nvidia": {
      "name": "nevpn2 - NVIDIA - Nemotron (free)",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "https://nevpn2.fenst4r.live/v1", "apiKey": "YOUR_API_KEY_HERE" },
      "models": {
        "nemotron-ultra": { "modelID": "nvidia/nemotron-3-ultra-550b-a55b:free", "name": "nevpn2 NVIDIA Nemotron 3 Ultra (free)", "limit": { "context": 1000000, "output": 65536 }, "capabilities": { "tools": true, "input": ["text"], "output": ["text"] } },
        "nemotron-super-vl": { "modelID": "nvidia/nemotron-3.5-super-vl:free", "name": "nevpn2 NVIDIA Nemotron 3.5 Super VL (free)", "limit": { "context": 1000000, "output": 131072 }, "capabilities": { "tools": true, "input": ["text", "image"], "output": ["text"] } },
        "nemotron-lightning": { "modelID": "nvidia/nemotron-3.5-lightning:free", "name": "nevpn2 NVIDIA Nemotron 3.5 Lightning (free)", "limit": { "context": 1000000, "output": 65536 }, "capabilities": { "tools": true, "input": ["text"], "output": ["text"] } },
        "nemotron-nano-omni": { "modelID": "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free", "name": "nevpn2 NVIDIA Nemotron 3 Nano Omni (free)", "limit": { "context": 256000, "output": 65536 }, "capabilities": { "tools": true, "input": ["text", "image"], "output": ["text"] } }
      }
    },
    "nevpn2-mervkoa-baidu": {
      "name": "nevpn2 - Baidu - ERNIE (free)",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "https://nevpn2.fenst4r.live/v1", "apiKey": "YOUR_API_KEY_HERE" },
      "models": {
        "ernie-5.5-flash": { "modelID": "baidu/ernie-5.5-flash-preview", "name": "nevpn2 Baidu ERNIE 5.5 Flash (free)", "limit": { "context": 1024000, "output": 921600 }, "capabilities": { "tools": true, "input": ["text"], "output": ["text"] } }
      }
    },
    "nevpn2-mervkoa-particle": {
      "name": "nevpn2 - Particle AI (free)",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "https://nevpn2.fenst4r.live/v1", "apiKey": "YOUR_API_KEY_HERE" },
      "models": {
        "particle-1": { "modelID": "particle-ai/particle-1:free", "name": "nevpn2 Particle AI Particle-1 (free)", "limit": { "context": 1048576, "output": 943718 }, "capabilities": { "tools": true, "input": ["text", "image"], "output": ["text"] } }
      }
    },
    "nevpn2-mervkoa-recursive": {
      "name": "nevpn2 - Recursive - Flint (free)",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "https://nevpn2.fenst4r.live/v1", "apiKey": "YOUR_API_KEY_HERE" },
      "models": {
        "flint-1.1": { "modelID": "recursive/flint-v1.1:free", "name": "nevpn2 Recursive Flint 1.1 (free)", "limit": { "context": 262144, "output": 235929 }, "capabilities": { "tools": true, "input": ["text"], "output": ["text"] } }
      }
    },
    "nevpn2-mervkoa-liquid": {
      "name": "nevpn2 - LiquidAI - LFM3 (free)",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "https://nevpn2.fenst4r.live/v1", "apiKey": "YOUR_API_KEY_HERE" },
      "models": {
        "lfm-3-1.7b": { "modelID": "liquid/lfm-3-1.7b:free", "name": "nevpn2 LiquidAI LFM3 1.7B (free)", "limit": { "context": 262144, "output": 8192 }, "capabilities": { "tools": true, "input": ["text"], "output": ["text"] } }
      }
    },
    "nevpn2-mervkoa-stealth": {
      "name": "nevpn2 - Stealth - Tinsel (free)",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "https://nevpn2.fenst4r.live/v1", "apiKey": "YOUR_API_KEY_HERE" },
      "models": {
        "tinsel-alpha": { "modelID": "stealth/tinsel-alpha", "name": "nevpn2 Tinsel Alpha (free)", "limit": { "context": 1048576, "output": 943718 }, "capabilities": { "tools": true, "input": ["text", "image"], "output": ["text"] } }
      }
    },
    "nevpn2-mervkoa-reflection": {
      "name": "nevpn2 - Reflection - Beam (free)",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "https://nevpn2.fenst4r.live/v1", "apiKey": "YOUR_API_KEY_HERE" },
      "models": {
        "beam-contributor": { "modelID": "reflection/beam-contributor", "name": "nevpn2 Reflection Beam Contributor (free)", "limit": { "context": 1048576, "output": 131072 }, "capabilities": { "tools": true, "input": ["text"], "output": ["text"] } }
      }
    },
    "nevpn2-mervkoa-openrouter": {
      "name": "nevpn2 - OpenRouter - Free Router (free)",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "https://nevpn2.fenst4r.live/v1", "apiKey": "YOUR_API_KEY_HERE" },
      "models": {
        "openrouter-free": { "modelID": "openrouter/free", "name": "nevpn2 OpenRouter Free Router (free)", "limit": { "context": 200000, "output": 32768 }, "capabilities": { "tools": true, "input": ["text", "image"], "output": ["text"] } }
      }
    }
  }
}
"@
  [System.IO.File]::WriteAllText($file, $config, [System.Text.UTF8Encoding]::new($false))

  try {
    $null = Get-Content $file -Raw -Encoding UTF8 | ConvertFrom-Json
  } catch {
    Fail "Generated config is invalid JSON: $($_.Exception.Message)"
  }

  Info "Done!"
  Write-Host "Config: $file"
  Write-Host "Run:    opencode"
} catch {
  Write-Host "ERROR: $($_.Exception.Message)" -ForegroundColor Red
}
}
