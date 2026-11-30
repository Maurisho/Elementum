@echo off
setlocal
cd /d "%~dp0"
title Elementum Three.js
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js no esta instalado o no esta disponible en PATH.
  echo Instala Node.js LTS desde https://nodejs.org/ y volve a abrir este archivo.
  echo Tambien podes usar Python si ya lo tenes instalado: py -3 -m http.server 8000 --bind 127.0.0.1
  pause
  exit /b 1
)
if not exist "dist\boot.js" (
  echo No se encontraron los archivos del juego. Actualiza la rama threejs-development o threejs-tester.
  pause
  exit /b 1
)
node scripts/serve.mjs --open
if errorlevel 1 pause
