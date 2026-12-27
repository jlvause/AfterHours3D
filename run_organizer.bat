@echo off
setlocal
cd /d "%~dp0"
title AfterHours3D Asset Organizer

echo ========================================================
echo   AfterHours3D - Backup, Convert, Deduplicate ^& Organize
echo ========================================================
echo.

where python >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    python "%~dp0organize_afterhours.py" %*
    goto :done
)

where py >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    py -3 "%~dp0organize_afterhours.py" %*
    goto :done
)

echo [ERROR] Python 3 was not found on PATH.
echo Install Python 3 and Pillow (pip install Pillow), then try again.
pause
exit /b 1

:done
set "RC=%ERRORLEVEL%"
echo.
if "%RC%"=="0" (
    echo [DONE] Finished successfully! See asset_map.json for full details.
) else (
    echo [WARN] Finished with exit code %RC%. Review the messages above.
)
pause
exit /b %RC%
