@echo off
title Botesh AI Launcher

echo =========================================
echo    Starting Botesh AI Server...
echo =========================================

:: Start the python server in a new window so it keeps running
start "Botesh AI Server" cmd /k "python app.py"

:: Wait 3 seconds to let Flask boot up
echo Waiting for server to warm up...
timeout /t 3 /nobreak >nul

:: Open the browser directly to the server address
start http://127.0.0.1:5000/
