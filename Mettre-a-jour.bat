@echo off
title Overlay CS2 - mise a jour
cd /d "%~dp0app"
where node >nul 2>nul || (echo Node.js manque : double-clique d'abord Installer.bat & pause & exit /b 1)
rem Un seul bloc : la mise a jour peut remplacer ce fichier pendant qu'il tourne
(
  node src\update-cli.js
  echo.
  pause
  exit /b
)
