@echo off
cd /d "%~dp0"
node scripts/map-editor.mjs
if errorlevel 1 pause
