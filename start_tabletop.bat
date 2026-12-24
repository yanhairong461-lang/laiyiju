@echo off
title TableTop Hub - Noir Lounge Multiplayer Server
cd /d "%~dp0"

echo ========================================================
echo      TableTop Hub v2 - Noir Lounge Multiplayer Server
echo ========================================================
echo.

if not exist "server.js" goto NO_SERVER_JS

where node >nul 2>nul
if errorlevel 1 goto NO_NODE

for /f "tokens=*" %%i in ('node -v') do set "NODE_VER=%%i"
echo [OK] Node.js detected: %NODE_VER%

if exist "node_modules" goto START_SERVER

echo.
echo [Setup] Installing dependencies - express and socket.io...
echo Please wait a moment...
echo.
call npm install
if errorlevel 1 goto NPM_FAIL

:START_SERVER
echo.
echo [Starting] Launching TableTop Hub v2 multiplayer server...
echo.
echo  - Local URL: http://localhost:3000
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /i "IPv4"') do (
    for /f "tokens=1" %%b in ("%%a") do echo  - LAN URL:   http://%%b:3000
)
echo.
echo [Tip] Browser will open automatically in 2 seconds.
echo [Tip] Keep this window open while playing.
echo ========================================================
echo.

start "" /min cmd /c "ping -n 3 127.0.0.1 >nul && start http://localhost:3000"
node server.js
echo.
echo [Stopped] Server has exited.
pause
exit /b 0

:NO_SERVER_JS
echo [Error] server.js not found in this folder!
echo Please unzip the whole archive first and run start_tabletop.bat inside tabletop-hub.
echo.
pause
exit /b 1

:NO_NODE
echo [Error] Node.js is not installed on this computer!
echo Please download and install Node.js LTS from:
echo   https://nodejs.org/
echo After installation, double-click start_tabletop.bat again.
echo.
pause
exit /b 1

:NPM_FAIL
echo.
echo [Error] npm install failed. Please check your internet connection.
echo If you are in China and npm is slow, run this command once in CMD:
echo   npm config set registry https://registry.npmmirror.com
echo.
pause
exit /b 1
