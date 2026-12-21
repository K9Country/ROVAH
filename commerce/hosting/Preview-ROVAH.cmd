@echo off
setlocal
cd /d "%~dp0" || exit /b 1
echo ROVAH Commerce - Expo preview only
echo This uses Node.js and the Expo CLI. You may be asked to sign in with Expo.
where npx.cmd >nul 2>&1
if errorlevel 1 goto missing
node -e "process.exit(parseInt(process.versions.node) >= 22 ? 0 : 1)"
if errorlevel 1 goto missing
call npx.cmd --yes --package=eas-cli@28.5.0 -- node preview.mjs
if errorlevel 1 goto failed
pause
exit /b 0
:missing
echo Node.js 22 or newer with npm is required. Visit https://nodejs.org/
:failed
echo The preview could not be verified. See the message above.
pause
exit /b 1
