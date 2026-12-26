@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js fehlt. Bitte von https://nodejs.org installieren und noch einmal starten.
  pause
  exit /b 1
)
if not exist node_modules\selfsigned call npm install
node server.js
pause
