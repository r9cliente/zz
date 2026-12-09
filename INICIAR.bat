@echo off
setlocal EnableDelayedExpansion
chcp 65001 >nul
title ConsorcioBot Pro - WhatsApp IA e Painel CRM

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"

set "PS_ARGS="
for %%A in (%*) do (
  if /i "%%~A"=="--minimized" set "PS_ARGS=!PS_ARGS! -Minimized"
  if /i "%%~A"=="-Minimized" set "PS_ARGS=!PS_ARGS! -Minimized"
  if /i "%%~A"=="--no-browser" set "PS_ARGS=!PS_ARGS! -NoBrowser"
  if /i "%%~A"=="-NoBrowser" set "PS_ARGS=!PS_ARGS! -NoBrowser"
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ROOT%\installer\launch.ps1" !PS_ARGS!
set "EXIT_CODE=%ERRORLEVEL%"

if not "%EXIT_CODE%"=="0" goto :failed
exit /b 0

:failed
echo.
echo [ERRO] O bot encerrou com codigo %EXIT_CODE%.
pause
exit /b %EXIT_CODE%
