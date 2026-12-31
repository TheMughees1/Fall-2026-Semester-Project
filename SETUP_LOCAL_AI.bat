@echo off
setlocal
where ollama >nul 2>nul
if errorlevel 1 (
 echo First install Ollama from https://ollama.com/download/windows
 echo Then reopen this file.
 pause
 exit /b 1
)
echo This downloads the qwen2.5:3b model using your connection. Allow several GB.
choice /M "Continue"
if errorlevel 2 exit /b 0
ollama pull qwen2.5:3b
if errorlevel 1 (
 echo Open the Ollama app, check your internet and retry.
 pause
 exit /b 1
)
call "%~dp0START_SIGHTLINE.bat" --local-chat
