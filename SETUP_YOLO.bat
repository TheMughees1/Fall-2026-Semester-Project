@echo off
setlocal
cd /d "%~dp0"
echo Optional YOLO setup requires Python 3.12 and internet access.
py -3.12 -m venv .venv-yolo
if errorlevel 1 goto failed
".venv-yolo\Scripts\python.exe" -m pip install -r requirements-yolo.txt
if errorlevel 1 goto failed
echo Copy yolo11m.pt and yolov8m-worldv2.pt into the models folder.
echo Then run START_YOLO.bat.
pause
exit /b 0
:failed
echo Setup failed. Check Python 3.12 and your internet connection.
pause
exit /b 1
