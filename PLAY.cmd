@echo off
cd /d "%~dp0"
where node >nul 2>&1 || goto missing
where npm >nul 2>&1 || goto missing
if not exist node_modules\.bin\tsx.cmd (
  call npm ci
  if errorlevel 1 goto failed
)
if not exist apps\client\dist\index.html (
  call npm run build
  if errorlevel 1 goto failed
)
set PORT=4174
set HOST=0.0.0.0
echo Open http://127.0.0.1:4174/ on this PC
echo Use this PC's LAN address and port 4174 on your tablet.
powershell -NoProfile -Command "Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -match '^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)' } | ForEach-Object { Write-Output ('http://' + $_.IPAddress + ':4174/') }"
call npm start
if errorlevel 1 goto failed
exit /b 0
:missing
echo Install Node.js 24 with npm first.
:failed
pause
exit /b 1
