@echo off
setlocal
set PORT=8080
if not "%~1"=="" set PORT=%~1

echo Iniciant servidor web portable a http://localhost:%PORT%/
echo Prem Ctrl+C per aturar-lo.
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-portable-server.ps1" -Port %PORT%
