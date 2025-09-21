@echo off
title نظام إدارة مزارع الألبان
color 0A

echo.
echo ========================================
echo    نظام إدارة مزارع الألبان
echo ========================================
echo.
echo جاري تشغيل النظام...
echo.

REM Check if Node.js is installed
node --version >nul 2>&1
if errorlevel 1 (
    echo خطأ: Node.js غير مثبت على النظام
    echo يرجى تحميل وتثبيت Node.js من: https://nodejs.org
    echo.
    pause
    exit /b 1
)

REM Check if npm is available
npm --version >nul 2>&1
if errorlevel 1 (
    echo خطأ: npm غير متاح
    echo.
    pause
    exit /b 1
)

REM Install dependencies if node_modules doesn't exist
if not exist "node_modules" (
    echo تثبيت المتطلبات لأول مرة...
    call npm install
    if errorlevel 1 (
        echo فشل في تثبيت المتطلبات
        pause
        exit /b 1
    )
)

REM Start the application
echo تشغيل النظام...
echo.
echo ملاحظة: سيتم فتح النظام في المتصفح تلقائياً
echo للإغلاق: اضغط Ctrl+C في هذه النافذة
echo.

REM Start Next.js development server
call npm run dev

pause