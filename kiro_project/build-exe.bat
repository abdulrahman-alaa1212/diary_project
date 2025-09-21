@echo off
echo ========================================
echo    بناء ملف EXE لنظام إدارة مزارع الألبان
echo ========================================
echo.

echo [1/4] تثبيت المتطلبات...
call npm install

echo.
echo [2/4] بناء التطبيق...
call npm run build

echo.
echo [3/4] تثبيت Electron...
call npm install electron electron-builder concurrently wait-on --save-dev

echo.
echo [4/4] إنشاء ملف EXE...
call npm run electron:build-win

echo.
echo ========================================
echo تم إنشاء ملف EXE بنجاح!
echo ستجد الملف في مجلد: dist-electron
echo ========================================
pause