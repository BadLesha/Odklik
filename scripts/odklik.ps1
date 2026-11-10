# Odklik – local launcher.
#   start      start Docker, Supabase, Edge Functions and the app, then open the browser
#   stop       stop everything
#   shortcut   create "Odklik" and "Odklik – zastaviť" shortcuts on the Desktop
# Options:   -Lan   make the app reachable from phones on the same Wi-Fi (demo only, plain http)
param(
  [ValidateSet('start', 'stop', 'shortcut')][string]$Action = 'start',
  [switch]$Lan
)

# Native tools (docker, npx) write progress to stderr; in Windows PowerShell 5.1 that must not abort the script.
# Every native call is checked through $LASTEXITCODE instead.
$ErrorActionPreference = 'Continue'
$Root = Split-Path -Parent $PSScriptRoot

# Runs a command line through cmd.exe so stderr is plain text, returns the exit code.
function Run([string]$cmdline, [switch]$Quiet) {
  if ($Quiet) { cmd /c "$cmdline >nul 2>&1" } else { cmd /c "$cmdline 2>&1" | Out-Host }
  return $LASTEXITCODE
}
Set-Location $Root
$StateDir = Join-Path $Root '.odklik'
$PidFile = Join-Path $StateDir 'pids.txt'
$AppPort = 4173

function Say($text) { Write-Host "  > $text" -ForegroundColor Cyan }
function Fail($text) {
  Write-Host ""
  Write-Host "  CHYBA: $text" -ForegroundColor Red
  Write-Host ""
  if (-not $env:ODKLIK_NONINTERACTIVE) { Read-Host '  Stlacte Enter pre zatvorenie' }
  exit 1
}

function Test-Docker {
  $null = Run "docker info" -Quiet
  return $LASTEXITCODE -eq 0
}

function Start-DockerDesktop {
  if (Test-Docker) { return }
  $candidates = @(
    "$env:LOCALAPPDATA\Programs\DockerDesktop\Docker Desktop.exe",
    "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe"
  )
  $exe = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
  if (-not $exe) { Fail 'Docker Desktop nie je nainstalovany (https://www.docker.com/products/docker-desktop).' }
  Say 'Spustam Docker Desktop (prvy start moze trvat 1-2 minuty)...'
  Start-Process $exe
  for ($i = 0; $i -lt 90; $i++) {
    Start-Sleep -Seconds 2
    if (Test-Docker) { return }
  }
  Fail 'Docker sa nespustil do 3 minut. Otvorte Docker Desktop rucne a skuste znova.'
}

function Get-LanIp {
  # the adapter that carries the default route (internet) is the one phones on the same router can reach;
  # this skips VPN (Radmin, ZeroTier…) and virtual adapters (WSL, Hyper-V Default Switch)
  $route = Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue |
    Sort-Object { $_.RouteMetric + $_.InterfaceMetric } | Select-Object -First 1
  $ip = $null
  if ($route) {
    $ip = Get-NetIPAddress -AddressFamily IPv4 -InterfaceIndex $route.InterfaceIndex -ErrorAction SilentlyContinue |
      Where-Object { $_.IPAddress -notmatch '^(127\.|169\.254\.)' } | Select-Object -First 1
  }
  if (-not $ip) { Fail 'Nenasiel som IP adresu v lokalnej sieti.' }
  return $ip.IPAddress
}

function Stop-Tracked {
  if (Test-Path $PidFile) {
    Get-Content $PidFile | ForEach-Object {
      if ($_ -match '^\d+$') {
        # kill the whole process tree (npx -> node)
        & taskkill /PID $_ /T /F *> $null
      }
    }
    Remove-Item $PidFile -Force
  }
}

function Wait-Port($port, $seconds) {
  for ($i = 0; $i -lt $seconds; $i++) {
    # vite may listen on IPv6 (::1) only, so probe over HTTP via "localhost" instead of a raw IPv4 port check
    try {
      Invoke-WebRequest "http://localhost:$port" -UseBasicParsing -TimeoutSec 2 | Out-Null
      return $true
    } catch {
      Start-Sleep -Seconds 1
    }
  }
  return $false
}

switch ($Action) {
  'shortcut' {
    $desktop = [Environment]::GetFolderPath('Desktop')
    $shell = New-Object -ComObject WScript.Shell
    $icon = Join-Path $Root 'public\icons\odklik.ico'
    foreach ($s in @(@{ Name = 'Odklik'; Target = 'Odklik.cmd' }, @{ Name = 'Odklik pre telefony'; Target = 'Odklik-telefony.cmd' }, @{ Name = 'Odklik - zastavit'; Target = 'Odklik-zastavit.cmd' })) {
      $lnk = $shell.CreateShortcut((Join-Path $desktop "$($s.Name).lnk"))
      $lnk.TargetPath = Join-Path $Root $s.Target
      $lnk.WorkingDirectory = $Root
      if (Test-Path $icon) { $lnk.IconLocation = $icon }
      $lnk.Save()
    }
    Say "Odkazy vytvorene na ploche: $desktop"
  }

  'stop' {
    Say 'Zastavujem aplikaciu...'
    Stop-Tracked
    if (Test-Docker) { $null = Run "npx --yes supabase stop" -Quiet }
    Say 'Hotovo. Data zostavaju ulozene v databaze.'
    Start-Sleep -Seconds 2
  }

  'start' {
    Write-Host ''
    Write-Host '  Odklik - spustanie' -ForegroundColor Green
    Write-Host ''
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Fail 'Chyba Node.js 20+ (https://nodejs.org).' }
    if (-not (Test-Path (Join-Path $Root 'node_modules'))) {
      Say 'Instalujem zavislosti (iba prvy raz)...'
      $null = Run "npm install --no-audit --no-fund"
      if ($LASTEXITCODE -ne 0) { Fail 'npm install zlyhal.' }
    }

    Start-DockerDesktop
    Stop-Tracked

    Say 'Spustam databazu Supabase...'
    $null = Run "npx --yes supabase start -x vector,logflare,studio,imgproxy"
    if ($LASTEXITCODE -ne 0) { Fail 'Supabase sa nespustil. Skontrolujte Docker Desktop.' }

    $status = cmd /c "npx --yes supabase status -o env 2>nul"
    $vars = @{}
    foreach ($line in $status) {
      if ($line -match '^([A-Z_]+)="?([^"]*)"?$') { $vars[$Matches[1]] = $Matches[2] }
    }
    if (-not $vars['ANON_KEY']) { Fail 'Nepodarilo sa nacitat kluce Supabase.' }

    $apiUrl = $vars['API_URL']
    $hostArg = @()
    if ($Lan) {
      $ip = Get-LanIp
      $apiUrl = "http://${ip}:54321"
      $hostArg = @('--host', '0.0.0.0')
    }

    # .env.local is regenerated on each start (local keys only, never committed)
    @(
      "VITE_SUPABASE_URL=$apiUrl",
      "VITE_SUPABASE_ANON_KEY=$($vars['ANON_KEY'])",
      "SUPABASE_SERVICE_ROLE_KEY=$($vars['SERVICE_ROLE_KEY'])"
    ) | Set-Content -Path (Join-Path $Root '.env.local') -Encoding ascii

    New-Item -ItemType Directory -Force $StateDir | Out-Null
    $pids = @()

    Say 'Spustam AI funkciu (Edge Functions)...'
    $fnArgs = @('--yes', 'supabase', 'functions', 'serve')
    $fnEnv = Join-Path $Root 'supabase\functions\.env'
    if (Test-Path $fnEnv) { $fnArgs += @('--env-file', $fnEnv) }
    $fn = Start-Process npx.cmd -ArgumentList $fnArgs -WorkingDirectory $Root -WindowStyle Hidden -PassThru `
      -RedirectStandardOutput (Join-Path $StateDir 'functions.log') -RedirectStandardError (Join-Path $StateDir 'functions.err.log')
    $pids += $fn.Id

    Say 'Pripravujem aplikaciu...'
    $null = Run "npx vite build --logLevel error"
    if ($LASTEXITCODE -ne 0) { Fail 'Zostavenie aplikacie zlyhalo.' }

    $previewArgs = @('vite', 'preview', '--port', "$AppPort", '--strictPort') + $hostArg
    $web = Start-Process npx.cmd -ArgumentList $previewArgs -WorkingDirectory $Root -WindowStyle Hidden -PassThru `
      -RedirectStandardOutput (Join-Path $StateDir 'web.log') -RedirectStandardError (Join-Path $StateDir 'web.err.log')
    $pids += $web.Id
    $pids | Set-Content $PidFile

    if (-not (Wait-Port $AppPort 60)) { Fail "Aplikacia nenabehla na porte $AppPort (pozri .odklik\web.err.log)." }

    $url = "http://localhost:$AppPort"
    Start-Process $url
    Write-Host ''
    Write-Host "  Odklik bezi: $url" -ForegroundColor Green
    if ($Lan) {
      Write-Host "  Z telefonu v tej istej Wi-Fi: http://${ip}:$AppPort" -ForegroundColor Green
      Write-Host '  (len na ukazku - bez HTTPS sa aplikacia neda nainstalovat ako PWA)' -ForegroundColor DarkGray
    }
    Write-Host '  Zastavenie: dvojklik na "Odklik-zastavit.cmd"' -ForegroundColor DarkGray
    Write-Host ''
    Start-Sleep -Seconds 4
  }
}
