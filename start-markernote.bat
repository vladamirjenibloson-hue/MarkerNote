@echo off
REM Start MarkerNote and open it in your browser.
cd /d "%~dp0"
set PORT=8081
start "" http://localhost:%PORT%
python server.py %PORT%
