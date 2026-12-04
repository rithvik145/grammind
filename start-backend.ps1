# Starts the GRAMMIND backend with the values from the local .env file (never committed).
$envFile = Join-Path $PSScriptRoot ".env"
if (-not (Test-Path $envFile)) { Write-Error "Create .env from .env.example first."; exit 1 }
Get-Content $envFile | Where-Object { $_ -match '^\s*[A-Z_]+=' } | ForEach-Object {
    $k, $v = $_.Split('=', 2); [Environment]::SetEnvironmentVariable($k.Trim(), $v.Trim(), 'Process')
}
Set-Location (Join-Path $PSScriptRoot "backend")
java -jar target/grammind-backend-1.0.0.jar
