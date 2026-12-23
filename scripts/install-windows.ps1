[CmdletBinding()]
param(
    # stack.exe to install. Defaults to the one next to this script (the
    # distributed ZIP), then to the output of scripts/build-local.ps1.
    [string]$Source,
    [switch]$Uninstall
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($env:LOCALAPPDATA) -or [string]::IsNullOrWhiteSpace($env:APPDATA)) {
    throw 'LOCALAPPDATA or APPDATA environment variable is not set.'
}

$installDir = Join-Path $env:LOCALAPPDATA 'Programs\stack-desktop-plus'
$installedExe = Join-Path $installDir 'stack.exe'
# Launchers such as Raycast and the Start menu search list apps from here.
$shortcut = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Stack Plus.lnk'

# Copy-Item cannot replace an exe that is running.
$running = @(Get-Process -Name stack -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -and ($_.Path -ieq $installedExe) })
if ($running.Count -gt 0) {
    throw 'Stack Plus is running. Quit it, then run this script again.'
}

if ($Uninstall) {
    Remove-Item -LiteralPath $shortcut -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $installDir -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host 'Removed Stack Plus and its Start menu shortcut.'
    Write-Host "Your library and settings in $env:APPDATA\app.stack.desktop were kept."
    return
}

if (-not $Source) {
    $candidates = @(
        (Join-Path $PSScriptRoot 'stack.exe'),
        (Join-Path $env:LOCALAPPDATA 'stack-desktop-plus-build\stack.exe')
    )
    $Source = $candidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
    if (-not $Source) {
        throw "stack.exe not found. Looked in:`n$($candidates -join [Environment]::NewLine)"
    }
}
$Source = (Resolve-Path -LiteralPath $Source).Path

New-Item -ItemType Directory -Path $installDir -Force | Out-Null
if ($Source -ine $installedExe) {
    Copy-Item -LiteralPath $Source -Destination $installedExe -Force
}

# A Low integrity label makes Stack unable to write its library (see build-local.ps1).
$icaclsText = (& icacls.exe $installedExe 2>&1 | Out-String)
if ($icaclsText -match 'Low Mandatory Level') {
    throw "Installed binary has a Low Mandatory Level integrity label:`n$installedExe"
}

$shell = New-Object -ComObject WScript.Shell
$link = $shell.CreateShortcut($shortcut)
$link.TargetPath = $installedExe
$link.WorkingDirectory = $installDir
$link.IconLocation = "$installedExe,0"
$link.Description = 'Stack Plus - local sample library with Tailscale access'
$link.Save()

Write-Host "Installed: $installedExe"
Write-Host "Start menu shortcut: $shortcut"
Write-Host 'Search "Stack Plus" in Raycast or the Start menu to launch it.'
