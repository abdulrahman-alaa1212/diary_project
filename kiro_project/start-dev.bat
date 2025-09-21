@echo off
echo Starting Dairy ERP Development Server...
echo.

REM Clear any existing processes
taskkill /f /im node.exe 2>nul
timeout /t 2 /nobreak >nul

REM Clear Next.js cache
if exist .next rmdir /s /q .next
if exist out rmdir /s /q out

REM Start development server
echo Starting Next.js development server...
npm run dev

pause