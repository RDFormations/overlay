@echo off
title Overlay CS2 (ferme cette fenetre pour arreter l'overlay)
cd /d "%~dp0app"
where node >nul 2>nul || (echo Node.js manque : double-clique d'abord Installer.bat & pause & exit /b 1)
if not exist config.json (echo Pas encore installe : double-clique d'abord Installer.bat & pause & exit /b 1)
if /i not "%~1"=="--silencieux" start "" cmd /c "timeout /t 2 >nul & start http://127.0.0.1:4177/control.html"
echo Overlay CS2 en marche. Laisse cette fenetre ouverte (tu peux la reduire).
echo.
node src\server.js
echo.
echo L'overlay s'est arrete.
pause
