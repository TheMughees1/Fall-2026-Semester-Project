@echo off
cd /d "%~dp0"
if not exist ".venv-yolo\Scripts\python.exe" goto missing
".venv-yolo\Scripts\python.exe" -B -X utf8 app.py
if errorlevel 1 pause
exit /b
:missing
echo Run SETUP_YOLO.bat first.
pause
