@echo off
cd /d "%~dp0"
if exist "Sightline-Atlas.html" goto open
call "%~dp0START_SIGHTLINE.bat"
exit /b
:open
start "" "%CD%\Sightline-Atlas.html"
