@echo off
setlocal DisableDelayedExpansion
call "%~dp0START_SIGHTLINE.bat" --tests
exit /b %errorlevel%
