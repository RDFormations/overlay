@echo off
title Overlay CS2 - scenes Streamlabs
cd /d "%~dp0app"
where node >nul 2>nul || (echo Node.js manque : double-clique d'abord Installer.bat & pause & exit /b 1)
echo.
echo  SCENES STREAMLABS  (Streamlabs Desktop doit etre ouvert)
echo  Une sauvegarde de tes scenes est faite AVANT chaque action.
echo  Ensuite, le script demande l'adresse, le port et le jeton de Streamlabs.
echo.
echo   1 = Nouvelle collection de scenes "Overlay CS2" (conseille : rien n'est ecrase)
echo   2 = Completer mes scenes, sans ecraser (ajoute seulement ce qui manque)
echo   3 = Ecraser les 7 scenes de l'overlay (les autres restent)
echo   4 = Ajouter seulement l'animation fluide entre les scenes
echo   5 = Sauvegarder seulement
echo   6 = Annuler
echo.
choice /c 123456 /n /m "Ton choix (1-6) : "
if errorlevel 6 exit /b 0
if errorlevel 5 (set MODE=sauvegarde& goto run)
if errorlevel 4 (set MODE=animation& goto run)
if errorlevel 3 goto confirm
if errorlevel 2 (set MODE=completer& goto run)
set MODE=nouvelle
goto run
:confirm
choice /c on /n /m "Ecraser les 7 scenes de l'overlay ? (o/n) : "
if errorlevel 2 exit /b 0
set MODE=ecraser
:run
echo.
node src\setup-streamlabs.js --mode %MODE%
echo.
echo Restaurer une sauvegarde : page Configuration de l'overlay, etape 4.
pause
