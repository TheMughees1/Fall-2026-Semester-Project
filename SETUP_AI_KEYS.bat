@echo off
cd /d "%~dp0"
"runtime\python.exe" -B -X utf8 setup_ai_keys.py
pause
