@echo off
echo نظام إدارة مزارع الألبان
echo ========================

echo جاري تثبيت المتطلبات...
call npm install

echo جاري إنشاء قاعدة البيانات...
call node scripts/seed.js

echo جاري تشغيل النظام...
call npm run dev

pause