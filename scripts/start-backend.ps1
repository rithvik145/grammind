# Starts the GRAMMIND backend with the values from the local .env file (never committed).
# Builds the jar first if it is missing.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$envFile = Join-Path $root '.env'
if (-not (Test-Path $envFile)) { Write-Error 'Create .env from .env.example first (in the project folder).'; exit 1 }

Get-Content $envFile | Where-Object { $_ -match '^\s*[A-Z_]+=' } | ForEach-Object {
    $k, $v = $_.Split('=', 2); [Environment]::SetEnvironmentVariable($k.Trim(), $v.Trim(), 'Process')
}

Set-Location (Join-Path $root 'backend')
$jar = 'target/grammind-backend-1.0.0.jar'
if (-not (Test-Path $jar)) {
    Write-Host 'Building the backend (first run only)...'
    mvn -q -B package -DskipTests
    if ($LASTEXITCODE -ne 0) { Write-Error 'The backend build failed.'; exit 1 }
}
java -jar $jar
