@echo off
setlocal DisableDelayedExpansion
set "SRC=%~dp0cep"
set "PARENT=%APPDATA%\Adobe\CEP\extensions"
set "DEST=%PARENT%\MarkerNoteReview"
set "BACKUPS=%APPDATA%\Adobe\MarkerNote-backups"
set "STAGEROOT=%APPDATA%\Adobe\MarkerNote-install-staging"
set "STAGE=%STAGEROOT%\MarkerNoteReview-%RANDOM%-%RANDOM%"
set "BACKUP="
echo.
echo MarkerNote CEP installer ^(Windows, current user^)
echo.
if not defined APPDATA goto :badappdata
if not exist "%SRC%\CSXS\manifest.xml" goto :missing
echo Quit Premiere Pro completely before continuing.
echo This copies the CEP panel to: "%DEST%"
echo It enables PlayerDebugMode for Adobe CSXS 11 and 12 for this user.
echo This also allows OTHER unsigned CEP extensions to load, which reduces security.
echo Any existing MarkerNoteReview folder will be moved to a backup.
echo.
choice /C YN /N /M "Continue? [Y/N] "
if errorlevel 255 goto :fail
if errorlevel 2 goto :cancel
if not errorlevel 1 goto :fail
if exist "%STAGE%" goto :stageexists
if not exist "%PARENT%" mkdir "%PARENT%"
if not exist "%PARENT%" goto :foldererror
if not exist "%BACKUPS%" mkdir "%BACKUPS%"
if not exist "%BACKUPS%" goto :foldererror
if not exist "%STAGEROOT%" mkdir "%STAGEROOT%"
if not exist "%STAGEROOT%" goto :foldererror
robocopy "%SRC%" "%STAGE%" /E /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 goto :copyerror
if not exist "%DEST%" goto :nobackup
call :backup
if errorlevel 1 goto :backuperror
:nobackup
move "%STAGE%" "%DEST%" >nul
if errorlevel 1 goto :moveerror
reg add "HKCU\Software\Adobe\CSXS.11" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul
if errorlevel 1 goto :regerror
reg add "HKCU\Software\Adobe\CSXS.12" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul
if errorlevel 1 goto :regerror
echo.
echo Installed successfully. Open Premiere and choose Window ^> Extensions ^> MarkerNote Review.
echo UXP installs separately; see README.md.
pause
exit /b 0
:backup
set "BACKUP=%BACKUPS%\MarkerNoteReview-%RANDOM%-%RANDOM%"
if exist "%BACKUP%" exit /b 1
move "%DEST%" "%BACKUP%" >nul
if errorlevel 1 exit /b 1
echo Previous installation backed up to: "%BACKUP%"
exit /b 0
:badappdata
echo APPDATA is not set. Cannot determine the current user's Adobe extensions folder.
goto :fail
:missing
echo The cep folder is missing. Extract the entire ZIP first and keep this file beside the cep folder.
goto :fail
:stageexists
echo Staging folder already exists. Please run the installer again.
goto :fail
:foldererror
echo Could not create installation or backup folders.
goto :fail
:copyerror
echo Copy failed; the previous installation was not changed.
goto :cleanupfail
:backuperror
echo Could not back up the existing installation.
goto :cleanupfail
:moveerror
echo Could not finish installation.
if defined BACKUP if exist "%BACKUP%" move "%BACKUP%" "%DEST%" >nul
if defined BACKUP if exist "%BACKUP%" echo Restore your backup manually from "%BACKUP%".
goto :cleanupfail
:regerror
echo Panel copied, but enabling debug mode failed. Some debug settings may already have changed.
echo See README.md for manual setup and restoring debug settings.
goto :fail
:cleanupfail
if exist "%STAGE%" rmdir /s /q "%STAGE%"
goto :fail
:cancel
echo Cancelled. No changes made.
pause
exit /b 0
:fail
pause
exit /b 1
