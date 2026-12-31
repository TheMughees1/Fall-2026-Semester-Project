@echo off
setlocal DisableDelayedExpansion
call "%~dp0START_SIGHTLINE.bat" --flights
exit /b %errorlevel%
