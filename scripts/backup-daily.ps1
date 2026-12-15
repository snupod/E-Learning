param([switch]$RestoreDrill)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot
$logDirectory = Join-Path $projectRoot '.tmp/backup-logs'
New-Item -ItemType Directory -Path $logDirectory -Force | Out-Null
$logFile = Join-Path $logDirectory ((Get-Date -Format 'yyyy-MM-dd') + '.log')
$backupArguments = @((Join-Path $PSScriptRoot 'backup-mongo.mjs'))
if ($RestoreDrill) { $backupArguments += '--restore-drill' }
& node @backupArguments *>> $logFile
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
