# Start the EcoCom dashboard on Windows (PowerShell). Same behaviour as start.sh.
#   .\start.ps1          -> real ESP32 data via MQTT (default)
#   .\start.ps1 mock     -> simulated data, no ESP32 needed
# Extra arguments go to the backend, e.g. .\start.ps1 mqtt --port 8001
#
# If Windows blocks the script ("running scripts is disabled"), run it once with:
#   powershell -ExecutionPolicy Bypass -File .\start.ps1
# Requires Python 3.11+ (with "Add to PATH") and Node.js LTS.

$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot 'dashboard')

$Mode = 'mqtt'
$Extra = @($args)
if ($Extra.Count -gt 0 -and $Extra[0] -in @('mqtt', 'mock')) {
    $Mode = $Extra[0]
    $Extra = @($Extra | Select-Object -Skip 1)
} elseif ($Extra.Count -gt 0 -and -not "$($Extra[0])".StartsWith('--')) {
    Write-Error 'Usage: .\start.ps1 [mqtt|mock] [--port N]'
    exit 1
}

# The venv keeps its programs in Scripts\ on Windows and bin/ elsewhere (PowerShell 7 on Linux/macOS).
$OnWindows = $env:OS -eq 'Windows_NT'
$VenvBin = if ($OnWindows) { 'backend\.venv\Scripts' } else { 'backend/.venv/bin' }
$Python = Join-Path $VenvBin $(if ($OnWindows) { 'python.exe' } else { 'python' })
$Amqtt = Join-Path $VenvBin $(if ($OnWindows) { 'amqtt.exe' } else { 'amqtt' })

function Invoke-Checked([string]$What, [scriptblock]$Command) {
    & $Command
    if ($LASTEXITCODE -ne 0) { Write-Error "$What failed (exit code $LASTEXITCODE)"; exit 1 }
}

# One-time setup: Python environment.
if (-not (Test-Path $Python)) {
    Write-Host '==> Creating Python environment (first run only)'
    $SystemPython = if (Get-Command py -ErrorAction SilentlyContinue) { @('py', '-3') }
                    elseif (Get-Command python -ErrorAction SilentlyContinue) { @('python') }
                    else { Write-Error 'Python not found. Install Python 3.11+ and tick "Add to PATH".'; exit 1 }
    $PyExe = $SystemPython[0]
    $PyArgs = @($SystemPython | Select-Object -Skip 1)
    Invoke-Checked 'Creating the Python environment' { & $PyExe @PyArgs -m venv backend/.venv }
    Invoke-Checked 'Installing backend packages' { & $Python -m pip install -q -r backend/requirements.txt }
}
# Dependencies added later (e.g. the built-in MQTT broker).
# Windows PowerShell 5.1 turns redirected stderr of a native program into a terminating error under 'Stop'.
$ErrorActionPreference = 'Continue'
& $Python -c 'import amqtt' 2>$null
$HasAmqtt = $LASTEXITCODE -eq 0
$ErrorActionPreference = 'Stop'
if (-not $HasAmqtt) {
    Write-Host '==> Installing new backend dependencies'
    Invoke-Checked 'Installing backend packages' { & $Python -m pip install -q -r backend/requirements.txt }
}

# Build the dashboard when it is missing or the source changed since the last build.
$Dist = 'frontend/dist/index.html'
$NeedBuild = -not (Test-Path $Dist)
if (-not $NeedBuild) {
    $Built = (Get-Item $Dist).LastWriteTime
    $NeedBuild = [bool](Get-ChildItem -Recurse -File frontend/src, frontend/index.html |
        Where-Object { $_.LastWriteTime -gt $Built } | Select-Object -First 1)
}
if ($NeedBuild) {
    Write-Host '==> Building dashboard'
    if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { Write-Error 'npm not found. Install Node.js LTS.'; exit 1 }
    Push-Location frontend
    try {
        if (-not (Test-Path node_modules)) { Invoke-Checked 'npm install' { npm install --silent } }
        Invoke-Checked 'Building the dashboard' { npm run build --silent | Out-Null }
    } finally { Pop-Location }
}

function Test-Port([int]$Port) {
    $client = New-Object System.Net.Sockets.TcpClient
    try { $client.Connect('127.0.0.1', $Port); return $true } catch { return $false } finally { $client.Dispose() }
}

# MQTT broker: reuse one that is already running (e.g. Mosquitto), otherwise start the
# built-in broker for as long as this script runs.
$Broker = $null
if ($Mode -eq 'mqtt') {
    if (Test-Port 1883) {
        Write-Host '==> MQTT broker: already running on port 1883'
    } else {
        Write-Host '==> MQTT broker: starting built-in broker on port 1883'
        $Broker = Start-Process -FilePath $Amqtt -PassThru -NoNewWindow `
            -RedirectStandardOutput backend/broker.log -RedirectStandardError backend/broker.err.log
        for ($i = 0; $i -lt 20 -and -not (Test-Port 1883); $i++) { Start-Sleep -Milliseconds 250 }
        if (-not (Test-Port 1883)) {
            if (-not $Broker.HasExited) { Stop-Process -Id $Broker.Id -Force }
            Write-Error 'Broker failed to start, see dashboard/backend/broker.err.log'
            exit 1
        }
    }
}

# Run the backend in the foreground; Ctrl+C stops it, and the broker is stopped on the way out.
$env:ECOCOM_DATA_SOURCE = $Mode
$PythonPath = (Resolve-Path $Python).Path
Push-Location backend
try {
    & $PythonPath -m app @Extra
} finally {
    Pop-Location
    if ($Broker -and -not $Broker.HasExited) { Stop-Process -Id $Broker.Id -Force -ErrorAction SilentlyContinue }
}
