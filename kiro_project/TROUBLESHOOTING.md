# حل مشاكل نظام إدارة مزارع الألبان

## المشكلة الأكثر شيوعاً: تعليق npm run dev

### الأعراض:
- الأمر `npm run dev` يتعلق ولا يستجيب
- يبدو وكأنه في حلقة لا نهائية (infinite loop)
- لا يظهر رسالة "Ready" أو عنوان الخادم

### الأسباب المحتملة:
1. **إعدادات Next.js خاطئة**: كان الإعداد يستخدم `output: 'export'` في وضع التطوير
2. **Port مشغول**: المنفذ 3000 مستخدم من عملية أخرى
3. **كاش Next.js تالف**: ملفات `.next` أو `out` تالفة
4. **عمليات Node.js معلقة**: عمليات سابقة لم تُغلق بشكل صحيح

### الحلول:

#### الحل السريع (مُوصى به):
```bash
# استخدم الملف المحسن الذي يحل المشاكل تلقائياً
./start-dev.bat
```

#### الحل اليدوي:
```bash
# 1. إيقاف جميع عمليات Node.js
taskkill /f /im node.exe

# 2. مسح كاش Next.js
rmdir /s /q .next
rmdir /s /q out

# 3. التأكد من أن المنفذ 3000 متاح
netstat -ano | findstr :3000

# 4. إعادة التشغيل
npm run dev
```

#### للمستخدمين المتقدمين (PowerShell):
```powershell
# تشغيل السكريبت المحسن
./start-dev.ps1
```

## مشاكل أخرى شائعة:

### 1. خطأ "better-sqlite3" غير موجود
```bash
npm install --save-dev @types/better-sqlite3
```

### 2. قاعدة البيانات مقفلة
```bash
# احذف ملف قاعدة البيانات وأعد إنشاءها
del data\dairy_erp.db
npm run dev
```

### 3. مشاكل Electron
```bash
# استخدم البناء المخصص للإلكترون
npm run build:electron
npm run electron
```

### 4. خطأ في المنفذ (Port already in use)
```bash
# استخدم منفذ مختلف
npm run dev -- -p 3001
```

### 5. مشاكل الذاكرة (Memory issues)
```bash
# زيادة حد الذاكرة
set NODE_OPTIONS=--max-old-space-size=4096
npm run dev
```

## أدوات التشخيص:

### تشغيل أداة التشخيص:
```bash
node diagnose.js
```

ه��ه الأداة ستفحص:
- إصدار Node.js
- وجود الملفات المطلوبة
- حالة المنفذ 3000
- مجلدات الكاش
- إعدادات package.json

### فحص حالة النظام:
```bash
# فحص العمليات الجارية
tasklist | findstr node

# فحص المنافذ المستخدمة
netstat -ano | findstr :3000

# فحص مساحة القرص
dir data\
```

## الوقاية من المشاكل:

### 1. استخدم الملفات المحسنة:
- `start-dev.bat` للتشغيل العادي
- `start-dev.ps1` لـ PowerShell
- `diagnose.js` للتشخيص

### 2. أغلق التطبيق بشكل صحيح:
- استخدم `Ctrl+C` لإيقاف الخادم
- تجنب إغلاق النافذة مباشرة

### 3. نظف الكاش بانتظام:
```bash
# مسح كاش npm
npm cache clean --force

# مسح كاش Next.js
rmdir /s /q .next
```

### 4. حدث المكتبات:
```bash
npm update
```

## إذا لم تحل المشاكل:

### 1. إعادة تثبيت المكتبات:
```bash
rmdir /s /q node_modules
del package-lock.json
npm install
```

### 2. إعادة تشغيل الكمبيوتر:
أحياناً تحتاج لإعادة تشغيل النظام لتحرير الموارد

### 3. فحص مضاد الفيروسات:
تأكد من أن مضاد الفيروسات لا يحجب Node.js أو ملفات المشروع

### 4. استخدام منفذ مختلف:
```bash
npm run dev -- -p 3001
```

## معلومات إضافية:

### ملفات مهمة تم إنشاؤها لحل المشاكل:
- `start-dev.bat` - سكريبت تشغيل محسن
- `start-dev.ps1` - نسخة PowerShell
- `diagnose.js` - أداة تشخيص
- `next.config.js` - إعدادات محسنة
- `package.json` - سكريبتات محدثة

### التغييرات المهمة:
1. **next.config.js**: تم إصلاح إعدادات التطوير
2. **package.json**: إضافة `build:electron` منفصل
3. **ملفات التشغيل**: سكريبتات تنظف الكاش تلقائياً

### للمطورين:
إذا كنت تطور النظام، تأكد من:
- استخدام `npm run dev` للتطوير
- استخدام `npm run build:electron` لبناء Electron
- تشغيل الاختبارات بـ `npm test`

---

**ملاحظة**: إذا استمرت المشاكل، تأكد من أن إصدار Node.js 18+ وأن جميع المكتبات محدثة.