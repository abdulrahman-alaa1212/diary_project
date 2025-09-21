@echo off
chcp 65001 >nul
title نظام إدارة مزارع الألبان
color 0A

:start
cls
echo.
echo ╔════════════════════════════════════════╗
echo ║        نظام إدارة مزارع الألبان        ║
echo ╚════════════════════════════════════════╝
echo.
echo [1] تشغيل النظام
echo [2] تثبيت المتطلبات
echo [3] إنشاء ملف EXE
echo [4] عرض معلومات النظام
echo [5] خروج
echo.
set /p choice="اختر رقم العملية: "

if "%choice%"=="1" goto run_system
if "%choice%"=="2" goto install_deps
if "%choice%"=="3" goto create_exe
if "%choice%"=="4" goto show_info
if "%choice%"=="5" goto exit
goto start

:run_system
cls
echo جاري تشغيل النظام...
echo.
echo ملاحظة: سيتم فتح النظام في المتصفح تلقائياً
echo للإغلاق: اضغط Ctrl+C
echo.

REM Check Node.js
node --version >nul 2>&1
if errorlevel 1 (
    echo خطأ: Node.js غير مثبت
    echo يرجى اختيار العملية رقم 4 لمعرفة كيفية التثبيت
    pause
    goto start
)

REM Install if needed
if not exist "node_modules" (
    echo تثبيت المتطلبات...
    call npm install
)

REM Start application
echo فتح المتصفح...
timeout /t 2 >nul
start http://localhost:3000
call npm run dev
goto start

:install_deps
cls
echo تثبيت المتطلبات...
echo.
call npm install
echo.
echo تم تثبيت المتطلبات بنجاح!
pause
goto start

:create_exe
cls
echo إنشاء ملف EXE...
echo.
powershell -ExecutionPolicy Bypass -File "create-exe.ps1"
pause
goto start

:show_info
cls
echo ╔════════════════════════════════════════╗
echo ║            معلومات النظام             ║
echo ╚════════════════════════════════════════╝
echo.
echo النظام: نظام إدارة مزارع الألبان
echo الإصدار: 1.0.0
echo التقنية: Next.js + TypeScript
echo.
echo المتطلبات:
echo - Node.js 18+ (https://nodejs.org)
echo - متصفح حديث (Chrome, Firefox, Edge)
echo.
echo الملفات المهمة:
echo - تشغيل-النظام.bat (هذا الملف)
echo - dairy-erp-launcher.bat (تشغيل مباشر)
echo - package.json (إعدادات المشروع)
echo.
echo للدعم الفني:
echo - راجع ملف README.md
echo - راجع ملف USAGE.md
echo - راجع ملف BUILD-EXE.md
echo.
node --version 2>nul && (
    echo ✓ Node.js مثبت: 
    node --version
) || (
    echo ✗ Node.js غير مثبت
    echo   حمّل من: https://nodejs.org
)
echo.
npm --version 2>nul && (
    echo ✓ npm متاح: 
    npm --version
) || (
    echo ✗ npm غير متاح
)
echo.
if exist "node_modules" (
    echo ✓ المتطلبات مثبتة
) else (
    echo ✗ المتطلبات غير مثبتة - اختر العملية رقم 2
)
echo.
pause
goto start

:exit
echo.
echo شكراً لاستخدام نظام إدارة مزارع الألبان!
timeout /t 2 >nul
exit