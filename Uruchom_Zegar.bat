@echo off
title SzopoZegar - TikTok Live
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" 8765
