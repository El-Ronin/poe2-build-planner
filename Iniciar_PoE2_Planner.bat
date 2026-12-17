@echo off
cd /d "%~dp0"
echo Iniciando Path of Exile 2 Build Planner...
call npx electron .
if errorlevel 1 (
  echo.
  echo Si Electron no esta instalado, ejecuta primero: npm install
  pause
)
