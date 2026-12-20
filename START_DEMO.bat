@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 20 or newer first. & pause & exit /b 1)
echo Open http://127.0.0.1:4173/demo/ in your browser. Press Ctrl+C to stop.
node demo/server.js
pause
