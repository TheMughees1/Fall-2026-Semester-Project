@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0"
if not exist "runtime\python.exe" goto missing
if not exist "verify.py" goto missing
echo Checking the files included with Sightline Atlas...
"runtime\python.exe" -B -X utf8 -u verify.py
if errorlevel 1 goto failed
pause
exit /b 0
:missing
echo Missing runtime or verifier. Extract the entire original ZIP again.
:failed
echo Check README.txt for recovery steps.
pause
exit /b 1

