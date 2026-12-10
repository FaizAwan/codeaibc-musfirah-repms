@echo off
cd /d "%~dp0"

where py >nul 2>&1
if %errorlevel%==0 (
    py -3 app.py
    goto :done
)

where python >nul 2>&1
if %errorlevel%==0 (
    python app.py
    goto :done
)

where python3 >nul 2>&1
if %errorlevel%==0 (
    python3 app.py
    goto :done
)

echo Python 3 was not found in PATH. Please install Python 3 and try again.
pause
exit /b 1

:done
if %errorlevel% neq 0 (
    echo.
    echo Server exited with an error.
    pause
)
