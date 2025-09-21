#!/bin/bash

echo "نظام إدارة مزارع الألبان"
echo "========================"

echo "جاري تثبيت المتطلبات..."
npm install

echo "جاري إنشاء قاعدة البيانات..."
node scripts/seed.js

echo "جاري تشغيل النظام..."
npm run dev