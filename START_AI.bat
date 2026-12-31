@echo off
setlocal DisableDelayedExpansion
call "%~dp0START_SIGHTLINE.bat" --ai
exit /b %errorlevel%
