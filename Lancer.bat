@echo off
title Overlay CS2 (ferme cette fenetre pour arreter l'overlay)
cd /d "%~dp0app"
where node >nul 2>nul || (echo Node.js manque : double-clique d'abord Installer.bat & pause & exit /b 1)
set OUVRIR=--ouvrir
if /i "%~1"=="--silencieux" set OUVRIR=
echo Overlay CS2 en marche. Laisse cette fenetre ouverte (tu peux la reduire).
echo.
rem Un seul bloc : une mise a jour peut remplacer ce fichier pendant qu'il tourne
(
  node src\main.js %OUVRIR%
  echo.
  echo L'overlay s'est arrete.
  pause
  exit /b
)
