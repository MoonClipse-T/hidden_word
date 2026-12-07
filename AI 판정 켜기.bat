@echo off
chcp 65001 >nul
title Hidden Word AI
cd /d "%~dp0"
node judge-server.mjs
pause
