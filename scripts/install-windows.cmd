@echo off
rem Double-click to install Stack Plus and add it to the Start menu (and Raycast).
rem Pass /uninstall to remove it again; your library is kept.
if /i "%~1"=="/uninstall" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-windows.ps1" -Uninstall
) else (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-windows.ps1"
)
pause
