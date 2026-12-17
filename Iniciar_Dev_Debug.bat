@echo off
cd /d "%~dp0"
echo Iniciando Path of Exile 2 Build Planner (Modo DEV / DEBUG - sin compilar)...
call npx electron . --dev
if errorlevel 1 (
  echo.
  echo Si Electron no esta instalado, ejecuta primero: npm install
  pause
)
