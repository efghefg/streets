@echo off
cd /d "%~dp0"
set PORT=8080
start "" "http://localhost:%PORT%"
where py >nul 2>nul
if %errorlevel%==0 (
  py -m http.server %PORT%
  goto :eof
)
where python >nul 2>nul
if %errorlevel%==0 (
  python -m http.server %PORT%
  goto :eof
)
echo Python не найден. Установите Python 3 и повторите запуск.
pause
