@echo off
setlocal
chcp 65001 >nul
title Instalador Automatico - ConsorcioBot Pro

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ROOT%\installer\install.ps1" %*
set "EXIT_CODE=%ERRORLEVEL%"

echo.
if not "%EXIT_CODE%"=="0" goto :failed

echo Instalacao concluida! Pressione qualquer tecla para fechar...
pause >nul
exit /b 0

:failed
echo [ERRO] A instalacao terminou com codigo %EXIT_CODE%. Veja a mensagem acima.
pause
exit /b %EXIT_CODE%
