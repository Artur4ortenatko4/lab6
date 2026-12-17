param(
    [string]$Uri = 'mongodb://127.0.0.1:27017',
    [string]$Destination = (Join-Path $PSScriptRoot 'backups'),
    [string]$MongoDump = 'mongodump'
)

$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force -Path $Destination | Out-Null
$name = 'library-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0, 8) + '.archive.gz'
$archive = Join-Path $Destination $name
$partial = "$archive.partial"

try {
    & $MongoDump "--uri=$Uri" --db=library "--archive=$partial" --gzip
    if ($LASTEXITCODE -ne 0) { throw "mongodump exited with code $LASTEXITCODE" }
    Move-Item -LiteralPath $partial -Destination $archive
    Write-Output $archive
} finally {
    if (Test-Path -LiteralPath $partial) { Remove-Item -LiteralPath $partial }
}
