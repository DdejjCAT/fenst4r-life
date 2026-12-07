# Child scope + throw/catch instead of `exit`: see SCRIPT_CC_PS1.
& {
$ErrorActionPreference = 'Stop'
try { Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force } catch {}
[Net.ServicePointManager]::SecurityProtocol = 'Tls12'
# Cosmetic (Cyrillic in the output). Windows PowerShell throws "The handle is
# invalid" here when there is no real console handle (Run dialog, ISE), and
# under ErrorActionPreference=Stop that used to end the install on line 1.
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}

function Info($m) { Write-Host "==> $m" -ForegroundColor Cyan }
function Warn($m) { Write-Host "    $m" -ForegroundColor Yellow }
function Fail($m) { throw $m }
# Node's installer writes itself and %APPDATA%\npm into PATH in the registry
# only, and a terminal opened before Node was installed doesn't see it either.
# Entries are added, never replaced: this is the user's own session.
function Update-SessionPath {
  $known = $env:Path -split ';'
  $saved = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
  foreach ($p in $saved -split ';') { if ($p -and $known -notcontains $p) { $env:Path += ";$p" } }
}
# No npm: put Node.js LTS on (winget, then the official MSI) and carry on in
# this window. Both are per-machine installs, so Windows asks for admin rights.
function Ensure-Npm {
  Update-SessionPath
  if (Get-Command npm -ErrorAction SilentlyContinue) { return }
  Info "Node.js not found - installing Node.js LTS (Windows may ask for admin rights)"
  if (Get-Command winget -ErrorAction SilentlyContinue) {
    winget install --id OpenJS.NodeJS.LTS -e --source winget --accept-package-agreements --accept-source-agreements --disable-interactivity
    Update-SessionPath
  }
  if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    try {
      $ProgressPreference = 'SilentlyContinue'
      $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
      $lts = (Invoke-RestMethod 'https://nodejs.org/dist/index.json') | Where-Object { $_.lts } | Select-Object -First 1
      $name = "node-$($lts.version)-$arch.msi"
      $msi = Join-Path $env:TEMP $name
      Invoke-WebRequest "https://nodejs.org/dist/$($lts.version)/$name" -OutFile $msi -UseBasicParsing
      Start-Process msiexec.exe -ArgumentList "/i `"$msi`" /passive /norestart" -Verb RunAs -Wait
      Update-SessionPath
    } catch { Warn $_.Exception.Message }
  }
  if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { Fail "Couldn't install Node.js automatically. Install Node.js LTS from https://nodejs.org, then run the installer again." }
}

try {
Info "vibecode by @error_kill - OpenCode installer"

Ensure-Npm

$key = Read-Host "API ключ если есть: "

# OpenCode 2 is `@opencode/cli`; `opencode-ai` stopped at 1.x. Both own the
# `opencode` bin, so npm refuses the new one (EEXIST) until the old one is
# gone. npm 12 skips postinstall unless allowed, and without it the binary
# refuses to start.
Info "Installing @opencode/cli"
npm uninstall -g opencode-ai
npm install -g --allow-scripts=@opencode/cli @opencode/cli@latest

$dir = Join-Path $env:USERPROFILE '.config\opencode'
$file = Join-Path $dir 'opencode.json'
if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }

if (Test-Path $file) {
  $bak = "$file.bak.$(Get-Date -Format 'yyyyMMdd-HHmmss')"
  Copy-Item -Path $file -Destination $bak
  Warn "Backed up: $file -> $bak"
}

@"
{
  "`$schema": "https://opencode.ai/config.json",
  "model": "mervkoa-kilo/auto-free",
  "small_model": "mervkoa-nvidia/nemotron-ultra",
  "provider": {
    "mervkoa-kilo": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "Kilo — Auto router (free)",
      "options": {
        "baseURL": "https://nevpn2.fenst4r.live/v1",
        "apiKey": "$key"
      },
      "models": {
        "auto-free":             { "name": "Auto Free (router)", "limit": { "context": 256000, "output": 32768 }, "modalities": { "input": ["text"], "output": ["text"] } }
      }
    },
    "mervkoa-nvidia": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "NVIDIA — Nemotron (free)",
      "options": {
        "baseURL": "https://nevpn2.fenst4r.live/v1",
        "apiKey": "$key"
      },
      "models": {
        "nemotron-ultra":        { "name": "NVIDIA Nemotron 3 Ultra (free)", "limit": { "context": 1000000, "output": 65536 }, "modalities": { "input": ["text"], "output": ["text"] } },
        "nemotron-super-vl":     { "name": "NVIDIA Nemotron 3.5 Super VL (free)", "limit": { "context": 1000000, "output": 131072 }, "attachment": true, "modalities": { "input": ["text", "image"], "output": ["text"] } },
        "nemotron-lightning":    { "name": "NVIDIA Nemotron 3.5 Lightning (free)", "limit": { "context": 1000000, "output": 65536 }, "modalities": { "input": ["text"], "output": ["text"] } },
        "nemotron-nano-omni":    { "name": "NVIDIA Nemotron 3 Nano Omni (free)", "limit": { "context": 256000, "output": 65536 }, "attachment": true, "modalities": { "input": ["text", "image"], "output": ["text"] } }
      }
    },
    "mervkoa-baidu": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "Baidu — ERNIE (free)",
      "options": {
        "baseURL": "https://nevpn2.fenst4r.live/v1",
        "apiKey": "$key"
      },
      "models": {
        "ernie-5.5-flash":       { "name": "Baidu ERNIE 5.5 Flash (free)", "limit": { "context": 1024000, "output": 921600 }, "modalities": { "input": ["text"], "output": ["text"] } }
      }
    },
    "mervkoa-particle": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "Particle AI (free)",
      "options": {
        "baseURL": "https://nevpn2.fenst4r.live/v1",
        "apiKey": "$key"
      },
      "models": {
        "particle-1":            { "name": "Particle AI Particle-1 (free)", "limit": { "context": 1048576, "output": 943718 }, "attachment": true, "modalities": { "input": ["text", "image"], "output": ["text"] } }
      }
    },
    "mervkoa-recursive": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "Recursive — Flint (free)",
      "options": {
        "baseURL": "https://nevpn2.fenst4r.live/v1",
        "apiKey": "$key"
      },
      "models": {
        "flint-1.1":             { "name": "Recursive Flint 1.1 (free)", "limit": { "context": 262144, "output": 235929 }, "modalities": { "input": ["text"], "output": ["text"] } }
      }
    },
    "mervkoa-liquid": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "LiquidAI — LFM3 (free)",
      "options": {
        "baseURL": "https://nevpn2.fenst4r.live/v1",
        "apiKey": "$key"
      },
      "models": {
        "lfm-3-1.7b":            { "name": "LiquidAI LFM3 1.7B (free)", "limit": { "context": 262144, "output": 8192 }, "modalities": { "input": ["text"], "output": ["text"] } }
      }
    },
    "mervkoa-stealth": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "Stealth — Tinsel (free)",
      "options": {
        "baseURL": "https://nevpn2.fenst4r.live/v1",
        "apiKey": "$key"
      },
      "models": {
        "tinsel-alpha":          { "name": "Tinsel Alpha (free)", "limit": { "context": 1048576, "output": 943718 }, "attachment": true, "modalities": { "input": ["text", "image"], "output": ["text"] } }
      }
    },
    "mervkoa-reflection": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "Reflection — Beam (free)",
      "options": {
        "baseURL": "https://nevpn2.fenst4r.live/v1",
        "apiKey": "$key"
      },
      "models": {
        "beam-contributor":      { "name": "Reflection Beam Contributor (free)", "limit": { "context": 1048576, "output": 131072 }, "modalities": { "input": ["text"], "output": ["text"] } }
      }
    },
    "mervkoa-openrouter": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "OpenRouter — Free Router (free)",
      "options": {
        "baseURL": "https://nevpn2.fenst4r.live/v1",
        "apiKey": "$key"
      },
      "models": {
        "openrouter-free":       { "name": "OpenRouter Free Router (free)", "limit": { "context": 200000, "output": 32768 }, "attachment": true, "modalities": { "input": ["text", "image"], "output": ["text"] } }
      }
    },
    "nevpn2-mervkoa-kilo": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "nevpn2 — Kilo — Auto router (free)",
      "options": {
        "baseURL": "https://nevpn2.fenst4r.live/v1",
        "apiKey": "$key"
      },
      "models": {
        "auto-free":             { "name": "nevpn2 Auto Free (router)", "limit": { "context": 256000, "output": 32768 }, "modalities": { "input": ["text"], "output": ["text"] } }
      }
    },
    "nevpn2-mervkoa-nvidia": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "nevpn2 — NVIDIA — Nemotron (free)",
      "options": {
        "baseURL": "https://nevpn2.fenst4r.live/v1",
        "apiKey": "$key"
      },
      "models": {
        "nemotron-ultra":        { "name": "nevpn2 NVIDIA Nemotron 3 Ultra (free)", "limit": { "context": 1000000, "output": 65536 }, "modalities": { "input": ["text"], "output": ["text"] } },
        "nemotron-super-vl":     { "name": "nevpn2 NVIDIA Nemotron 3.5 Super VL (free)", "limit": { "context": 1000000, "output": 131072 }, "attachment": true, "modalities": { "input": ["text", "image"], "output": ["text"] } },
        "nemotron-lightning":    { "name": "nevpn2 NVIDIA Nemotron 3.5 Lightning (free)", "limit": { "context": 1000000, "output": 65536 }, "modalities": { "input": ["text"], "output": ["text"] } },
        "nemotron-nano-omni":    { "name": "nevpn2 NVIDIA Nemotron 3 Nano Omni (free)", "limit": { "context": 256000, "output": 65536 }, "attachment": true, "modalities": { "input": ["text", "image"], "output": ["text"] } }
      }
    },
    "nevpn2-mervkoa-baidu": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "nevpn2 — Baidu — ERNIE (free)",
      "options": {
        "baseURL": "https://nevpn2.fenst4r.live/v1",
        "apiKey": "$key"
      },
      "models": {
        "ernie-5.5-flash":       { "name": "nevpn2 Baidu ERNIE 5.5 Flash (free)", "limit": { "context": 1024000, "output": 921600 }, "modalities": { "input": ["text"], "output": ["text"] } }
      }
    },
    "nevpn2-mervkoa-particle": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "nevpn2 — Particle AI (free)",
      "options": {
        "baseURL": "https://nevpn2.fenst4r.live/v1",
        "apiKey": "$key"
      },
      "models": {
        "particle-1":            { "name": "nevpn2 Particle AI Particle-1 (free)", "limit": { "context": 1048576, "output": 943718 }, "attachment": true, "modalities": { "input": ["text", "image"], "output": ["text"] } }
      }
    },
    "nevpn2-mervkoa-recursive": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "nevpn2 — Recursive — Flint (free)",
      "options": {
        "baseURL": "https://nevpn2.fenst4r.live/v1",
        "apiKey": "$key"
      },
      "models": {
        "flint-1.1":             { "name": "nevpn2 Recursive Flint 1.1 (free)", "limit": { "context": 262144, "output": 235929 }, "modalities": { "input": ["text"], "output": ["text"] } }
      }
    },
    "nevpn2-mervkoa-liquid": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "nevpn2 — LiquidAI — LFM3 (free)",
      "options": {
        "baseURL": "https://nevpn2.fenst4r.live/v1",
        "apiKey": "$key"
      },
      "models": {
        "lfm-3-1.7b":            { "name": "nevpn2 LiquidAI LFM3 1.7B (free)", "limit": { "context": 262144, "output": 8192 }, "modalities": { "input": ["text"], "output": ["text"] } }
      }
    },
    "nevpn2-mervkoa-stealth": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "nevpn2 — Stealth — Tinsel (free)",
      "options": {
        "baseURL": "https://nevpn2.fenst4r.live/v1",
        "apiKey": "$key"
      },
      "models": {
        "tinsel-alpha":          { "name": "nevpn2 Tinsel Alpha (free)", "limit": { "context": 1048576, "output": 943718 }, "attachment": true, "modalities": { "input": ["text", "image"], "output": ["text"] } }
      }
    },
    "nevpn2-mervkoa-reflection": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "nevpn2 — Reflection — Beam (free)",
      "options": {
        "baseURL": "https://nevpn2.fenst4r.live/v1",
        "apiKey": "$key"
      },
      "models": {
        "beam-contributor":      { "name": "nevpn2 Reflection Beam Contributor (free)", "limit": { "context": 1048576, "output": 131072 }, "modalities": { "input": ["text"], "output": ["text"] } }
      }
    },
    "nevpn2-mervkoa-openrouter": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "nevpn2 — OpenRouter — Free Router (free)",
      "options": {
        "baseURL": "https://nevpn2.fenst4r.live/v1",
        "apiKey": "$key"
      },
      "models": {
        "openrouter-free":       { "name": "nevpn2 OpenRouter Free Router (free)", "limit": { "context": 200000, "output": 32768 }, "attachment": true, "modalities": { "input": ["text", "image"], "output": ["text"] } }
      }
    }
  }
}
"@ | Set-Content -Path $file -Encoding UTF8

Info "Done!"
Write-Host "Config: $file"
Write-Host "Run:    opencode"
} catch {
  Write-Host "ERROR: $($_.Exception.Message)" -ForegroundColor Red
}
}
