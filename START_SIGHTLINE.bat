@echo off
setlocal EnableExtensions DisableDelayedExpansion
title Sightline Atlas - Local Python
cd /d "%~dp0" || goto foldererror
set "PYTHONPATH="
set "PYTHONHOME="
set "MPLBACKEND=Agg"
set "PATH=%CD%\runtime;%PATH%"
set "PY=runtime\python.exe"
if not exist "%PY%" goto missing
if not exist "runtime\python312.zip" goto missing
if not exist "assets\workspace.template" goto missing
if not exist "app.py" goto missing
if not exist "modules\api.py" goto missing
if /i "%~1"=="--tests" goto tests
if /i "%~1"=="--verify" goto verify
if /i "%~1"=="--phone" goto phone
echo Starting Sightline Atlas on this PC...
echo Keep this window open while using the app. Press Ctrl+C to stop.
echo.
"%PY%" -B -X utf8 -u app.py %*
if errorlevel 1 goto failed
exit /b 0

:phone
"%PY%" -B -X utf8 -u flight_viewer.py --phone
if errorlevel 1 goto failed
exit /b 0

:tests
echo Testing local tools with the included samples...
"%PY%" -B -X utf8 -u -m unittest discover -s tests -v
if errorlevel 1 goto failed
pause
exit /b 0

:verify
"%PY%" -B -X utf8 -u verify.py
if errorlevel 1 goto failed
pause
exit /b 0

:foldererror
echo Open the extracted Sightline folder on a local drive.
pause
exit /b 1

:missing
echo Missing files. Right-click the ZIP and use Extract All in a NEW folder.
echo Please keep the runtime, assets, modules and app.py together.
goto failed

:failed
echo.
echo See README.txt for help. Run VERIFY_FILES.bat to check the extracted files.
echo For a quick browser demo, open Sightline-Atlas.html in Chrome or Edge.
pause
exit /b 1

