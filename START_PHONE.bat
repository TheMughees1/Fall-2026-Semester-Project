@echo off
setlocal DisableDelayedExpansion
call "%~dp0START_SIGHTLINE.bat" --phone
exit /b %errorlevel%
