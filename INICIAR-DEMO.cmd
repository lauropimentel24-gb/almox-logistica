@echo off
setlocal
cd /d "%~dp0central"
where node >nul 2>nul
if errorlevel 1 goto falta
node -e "process.exit(Number(process.versions.node.split('.')[0])>=24?0:1)"
if errorlevel 1 goto falta
set "ALMOX_DIR=%LOCALAPPDATA%\Soldin\Almox-Demo"
set "ALMOX_PASS="
set "HOST=127.0.0.1"
set "PORT=4173"
set "ALMOX_ORIGIN=http://127.0.0.1:4173"
if exist "%ALMOX_DIR%\demo.sqlite" goto iniciar
node almox.mjs demo demo
if errorlevel 1 goto falhou
echo Guarde a senha acima. Ela aparece apenas nesta primeira abertura.
pause
:iniciar
echo Empresa demo - usuario admin - use a senha da primeira abertura.
echo Mantenha esta janela aberta. Para encerrar, use Ctrl+C.
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:4173"
node almox.mjs
goto falhou
:falta
echo Instale o Node.js 24 ou mais recente e abra este arquivo novamente.
:falhou
pause
