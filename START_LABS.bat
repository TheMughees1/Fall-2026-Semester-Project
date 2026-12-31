@echo off
setlocal DisableDelayedExpansion
call "%~dp0START_SIGHTLINE.bat" --labs
exit /b %errorlevel%
