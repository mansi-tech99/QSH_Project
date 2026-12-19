param(
  [string]$BackupDir = ".\backups",
  [int]$RetentionDays = 14
)

if (-not $env:DATABASE_URL) {
  Write-Error "DATABASE_URL environment variable is required."
  exit 1
}

if (-not (Get-Command mongodump -ErrorAction SilentlyContinue)) {
  Write-Error "MongoDB Database Tools (mongodump) are required."
  exit 1
}

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$target = Join-Path $BackupDir "qsh_store_$timestamp.archive.gz"

Write-Host "Running mongodump to $target ..."
mongodump "--uri=$env:DATABASE_URL" "--archive=$target" --gzip
if ($LASTEXITCODE -ne 0) {
  Write-Error "mongodump failed."
  exit $LASTEXITCODE
}

Get-ChildItem -Path $BackupDir -Filter "qsh_store_*.archive.gz" |
  Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$RetentionDays) } |
  Remove-Item -Force

Write-Host "Backup completed successfully."
