@echo off
setlocal DisableDelayedExpansion
call "%~dp0START_SIGHTLINE.bat" --airlabs
exit /b %errorlevel%
