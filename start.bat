@echo off
setlocal
cd /d "%~dp0"
title Murmelkreis
if not exist server.js goto entpacken

rem Node.js: zuerst das installierte nehmen, sonst das im Spielordner, sonst herunterladen
where node >nul 2>nul || goto eigenes
node -e "process.exit(parseInt(process.versions.node)>=18?0:1)" >nul 2>nul && goto pakete
:eigenes
if exist "node\node.exe" goto pfad

set "VER=v26.15.1"
set "ARCH=x64"
set "SUM=d2547f11d5f9b9d227c73ae32ce7c47ea9acfdf1fe77421268909c5e0c37de1e"
set "CPU=%PROCESSOR_ARCHITECTURE%"
if defined PROCESSOR_ARCHITEW6432 set "CPU=%PROCESSOR_ARCHITEW6432%"
if /i "%CPU%"=="x86" goto selbst
if /i "%CPU%"=="ARM64" set "ARCH=arm64"
if /i "%CPU%"=="ARM64" set "SUM=41319cc1ed09ff2ec785fcc23343867d03e9479c5ebed3546a7fa50fb220729a"
set "NAME=node-%VER%-win-%ARCH%"
set "SYS=%SystemRoot%\System32"
if not exist "%SYS%\curl.exe" goto selbst
if not exist "%SYS%\tar.exe" goto selbst

echo.
echo  Zum Spielen fehlt noch das kostenlose Programm Node.js.
echo  Ich kann es jetzt von nodejs.org herunterladen, etwa 40 MB.
echo  Es landet nur in diesem Spielordner, am PC wird nichts installiert.
echo.
choice /c JN /n /m " Herunterladen? J = Ja, N = Nein: "
if errorlevel 2 goto selbst
if not errorlevel 1 goto selbst

if exist node-neu rmdir /s /q node-neu
mkdir node-neu || goto fehler
echo.
echo  Wird heruntergeladen ...
"%SYS%\curl.exe" --fail --location --progress-bar -o "node-neu\node.zip" "https://nodejs.org/dist/%VER%/%NAME%.zip" || goto fehler

rem Nur genau die Datei annehmen, deren Pruefsumme nodejs.org veroeffentlicht hat
set "HASH="
for /f %%h in ('powershell -NoProfile -Command "(Get-FileHash node-neu\node.zip).Hash"') do set "HASH=%%h"
if /i not "%HASH%"=="%SUM%" goto fehler

echo  Wird entpackt, das dauert einen Moment ...
"%SYS%\tar.exe" -xf "node-neu\node.zip" -C node-neu || goto fehler
if exist node rmdir /s /q node
move "node-neu\%NAME%" node >nul || goto fehler
rmdir /s /q node-neu
if not exist "node\node.exe" goto fehler
echo  Fertig.
echo.

:pfad
set "PATH=%~dp0node;%PATH%"

:pakete
if exist "node_modules\selfsigned" if exist "node_modules\qrcode" goto spiel
echo  Zusatzpakete werden geladen ...
call npm install --no-audit --no-fund || goto paketfehler

:spiel
node server.js
pause
exit /b

:entpacken
echo.
echo  Bitte zuerst die ZIP-Datei entpacken:
echo  Rechtsklick auf die ZIP-Datei, dann "Alle extrahieren".
echo  Danach start.bat im neuen Ordner starten.
echo.
pause
exit /b 1

:selbst
echo.
echo  Dann installier Node.js bitte selbst: https://nodejs.org
echo  Danach start.bat noch einmal starten.
echo.
pause
exit /b 1

:fehler
if exist node-neu rmdir /s /q node-neu
echo.
echo  Das Herunterladen hat nicht geklappt. Ist das Internet an?
echo  Versuch es noch einmal oder installier Node.js selbst: https://nodejs.org
echo.
pause
exit /b 1

:paketfehler
echo.
echo  Die Zusatzpakete konnten nicht geladen werden. Ist das Internet an?
echo  Dann start.bat noch einmal starten.
echo.
pause
exit /b 1
