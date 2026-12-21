@echo off
title Overlay CS2 - DEMO (valeurs fictives)
cd /d "%~dp0app"
where node >nul 2>nul || (echo Node.js manque : double-clique d'abord Installer.bat & pause & exit /b 1)
start "" cmd /c "timeout /t 2 >nul & start http://127.0.0.1:4177/control.html"
node src\server.js --demo
pause
