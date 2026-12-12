$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$scriptPath = Join-Path $PSScriptRoot 'push-validated.mjs'
$node = Get-Command node.exe -ErrorAction Stop
$exitCode = 0

Push-Location $repoRoot
try {
    & $node.Source $scriptPath
    $exitCode = $LASTEXITCODE
}
finally {
    Pop-Location
}

exit $exitCode
