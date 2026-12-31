@echo off
setlocal DisableDelayedExpansion
call "%~dp0START_SIGHTLINE.bat" --documents
exit /b %errorlevel%
