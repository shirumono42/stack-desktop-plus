[CmdletBinding()]
param(
    [switch]$Release
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($env:LOCALAPPDATA)) {
    throw 'LOCALAPPDATA environment variable is not set.'
}

$repoRoot = Split-Path -Parent $PSScriptRoot
$buildRoot = Join-Path $env:LOCALAPPDATA 'stack-desktop-plus-build'
$targetDir = Join-Path $buildRoot 'target'
$profileDir = if ($Release) { 'release' } else { 'debug' }
$builtExe = Join-Path (Join-Path $targetDir $profileDir) 'stack.exe'
$destExe = Join-Path $buildRoot 'stack.exe'

New-Item -ItemType Directory -Path $buildRoot -Force | Out-Null
$env:CARGO_TARGET_DIR = $targetDir

# Panic messages embed source paths, which carry the builder's user name.
# Rewrite them so a shared stack.exe does not reveal it.
$cargoHome = if ($env:CARGO_HOME) { $env:CARGO_HOME } else { Join-Path $env:USERPROFILE '.cargo' }
$rustupHome = if ($env:RUSTUP_HOME) { $env:RUSTUP_HOME } else { Join-Path $env:USERPROFILE '.rustup' }
# The 0x1F-separated form keeps paths with spaces intact.
$env:CARGO_ENCODED_RUSTFLAGS = @(
    "--remap-path-prefix=$cargoHome=/cargo"
    "--remap-path-prefix=$rustupHome=/rustup"
    "--remap-path-prefix=$repoRoot=/stack"
) -join [char]0x1F

$tauriArgs = @('run', 'tauri', '--', 'build')
if (-not $Release) {
    $tauriArgs += '--debug'
}
$tauriArgs += '--no-bundle'

Write-Host "CARGO_TARGET_DIR: $env:CARGO_TARGET_DIR"
Write-Host "Running: npm.cmd $($tauriArgs -join ' ')"

Push-Location $repoRoot
try {
    & npm.cmd @tauriArgs
    if ($LASTEXITCODE -ne 0) {
        throw "npm.cmd tauri build failed with exit code $LASTEXITCODE."
    }
}
finally {
    Pop-Location
}

if (-not (Test-Path -LiteralPath $builtExe)) {
    throw "Expected built binary not found: $builtExe"
}

Copy-Item -LiteralPath $builtExe -Destination $destExe -Force

$icaclsOutput = & icacls.exe $destExe 2>&1
if ($LASTEXITCODE -ne 0) {
    throw "icacls failed for $destExe (exit code $LASTEXITCODE):`n$($icaclsOutput -join [Environment]::NewLine)"
}

$icaclsText = ($icaclsOutput | Out-String)
if ($icaclsText -match 'Low Mandatory Level') {
    throw "ERROR: Built binary has a Low Mandatory Level integrity label and cannot safely write to %APPDATA%\app.stack.desktop:`n$destExe`n$icaclsText"
}

Write-Host ''
Write-Host "Build succeeded: $destExe"
Write-Host 'Launch with:'
Write-Host "  Start-Process `"$destExe`""
Write-Host "  # or: & `"$destExe`""
