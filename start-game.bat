@echo off
rem Starts the game on this computer and opens it in the browser. Close the window to stop it.
title Anime chess
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is missing. Install the LTS version from https://nodejs.org and double-click this file again.
  pause
  exit /b 1
)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=18)?0:1)"
if errorlevel 1 (
  echo This game needs Node.js 22.18 or newer. Install the LTS version from https://nodejs.org and try again.
  pause
  exit /b 1
)
echo Preparing the game. The first time takes a minute or two.
call npm install --no-audit --no-fund
if errorlevel 1 goto failed
call npm run build
if errorlevel 1 goto failed
set PORT=8787
start "" /b cmd /c "ping -n 4 127.0.0.1 >nul & start http://localhost:8787"
echo.
echo The game is at http://localhost:8787 - keep this window open while you play.
node server/index.ts
:failed
echo.
echo The game stopped. The lines above say why.
pause
