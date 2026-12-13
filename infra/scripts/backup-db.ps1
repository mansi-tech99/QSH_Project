param(
  [string]$BackupDir = ".\backups",
  [int]$RetentionDays = 14
)

if (-not $env:DATABASE_URL) {
  Write-Error "DATABASE_URL environment variable is required."
  exit 1
}

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$target = Join-Path $BackupDir "qsh_store_$timestamp.sql"

Write-Host "Running pg_dump to $target ..."
pg_dump $env:DATABASE_URL -f $target
if ($LASTEXITCODE -ne 0) {
  Write-Error "pg_dump failed."
  exit $LASTEXITCODE
}

Get-ChildItem -Path $BackupDir -Filter "qsh_store_*.sql" |
  Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$RetentionDays) } |
  Remove-Item -Force

Write-Host "Backup completed successfully."
