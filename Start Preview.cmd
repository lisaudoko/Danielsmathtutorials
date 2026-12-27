@echo off
title Website preview - close this window to stop
cd /d "%~dp0site"
if not exist node_modules call npm install
call npm run dev -- --open
pause
