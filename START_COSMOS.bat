@echo off
setlocal DisableDelayedExpansion
call "%~dp0START_SIGHTLINE.bat" --cosmos
exit /b %errorlevel%
