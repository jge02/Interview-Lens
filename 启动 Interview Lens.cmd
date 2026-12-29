@echo off
cd /d "%~dp0"
".local\runtime-desktop\node.exe" desktop\launch.cjs
if errorlevel 1 pause
