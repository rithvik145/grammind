# Starts the whole site: backend (port 8080) and frontend (port 4200), each in its own window,
# then opens it in the browser. Keep both windows open while you use GRAMMIND.
$root = Split-Path $PSScriptRoot -Parent
function Test-Port($port) { [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) }

if (Test-Port 8080) { Write-Host 'Backend already running.' }
else { Start-Process powershell -ArgumentList '-NoExit', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSScriptRoot\start-backend.ps1`"" -WindowStyle Minimized }

if (Test-Port 4200) { Write-Host 'Frontend already running.' }
else { Start-Process powershell -ArgumentList '-NoExit', '-NoProfile', '-Command', 'npx ng serve --proxy-config proxy.conf.json' -WorkingDirectory (Join-Path $root 'frontend') -WindowStyle Minimized }

Write-Host 'Waiting for GRAMMIND to start...'
foreach ($i in 1..90) {
    if ((Test-Port 8080) -and (Test-Port 4200)) { Start-Process 'http://localhost:4200/home'; exit 0 }
    Start-Sleep -Seconds 2
}
Write-Warning 'GRAMMIND did not start. Open the two minimized PowerShell windows to see the error.'
