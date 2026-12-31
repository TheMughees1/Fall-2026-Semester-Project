@echo off
cd /d "%~dp0"
"runtime\python.exe" -B -X utf8 gemini_launcher.py
if errorlevel 1 pause
