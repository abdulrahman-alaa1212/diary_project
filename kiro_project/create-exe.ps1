# PowerShell script to create a simple EXE launcher
# This creates a Windows executable that launches the dairy ERP system

Write-Host "========================================" -ForegroundColor Green
Write-Host "   إنشاء ملف EXE لنظام إدارة مزارع الألبان" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""

# Check if we have the required tools
$hasNodejs = Get-Command node -ErrorAction SilentlyContinue
if (-not $hasNodejs) {
    Write-Host "خطأ: Node.js غير مثبت" -ForegroundColor Red
    Write-Host "يرجى تحميل وتثبيت Node.js من: https://nodejs.org" -ForegroundColor Yellow
    Read-Host "اضغط Enter للخروج"
    exit 1
}

Write-Host "✓ Node.js متاح" -ForegroundColor Green

# Create a simple batch to exe converter using PowerShell
$exeContent = @'
@echo off
title نظام إدارة مزارع الألبان
cd /d "%~dp0"

echo ========================================
echo    نظام إدارة مزارع الألبان
echo ========================================
echo.
echo جاري تشغيل النظام...

REM Install dependencies if needed
if not exist "node_modules" (
    echo تثبيت المتطلبات...
    npm install
)

REM Start the application
echo فتح النظام في المتصفح...
start http://localhost:3000
npm run dev

pause
'@

# Save the batch content
$exeContent | Out-File -FilePath "نظام-إدارة-مزارع-الألبان.bat" -Encoding UTF8

Write-Host "✓ تم إنشاء ملف التشغيل: نظام-إدارة-مزارع-الألبان.bat" -ForegroundColor Green

# Try to create a proper EXE using a simple method
Write-Host ""
Write-Host "محاولة إنشاء ملف EXE..." -ForegroundColor Yellow

# Create a VBS script that can run the batch file
$vbsContent = @'
Set WshShell = CreateObject("WScript.Shell")
WshShell.Run chr(34) & "نظام-إدارة-مزارع-الألبان.bat" & Chr(34), 0
Set WshShell = Nothing
'@

$vbsContent | Out-File -FilePath "launcher.vbs" -Encoding UTF8

Write-Host "✓ تم إنشاء ملف VBS: launcher.vbs" -ForegroundColor Green

# Create a PowerShell script version
$psContent = @'
# نظام إدارة مزارع الألبان - مشغل PowerShell
$Host.UI.RawUI.WindowTitle = "نظام إدارة مزارع الألبان"

Write-Host "========================================" -ForegroundColor Green
Write-Host "    نظام إدارة مزارع الألبان" -ForegroundColor Green  
Write-Host "========================================" -ForegroundColor Green
Write-Host ""

# Change to script directory
Set-Location $PSScriptRoot

# Check Node.js
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "خطأ: Node.js غير مثبت" -ForegroundColor Red
    Read-Host "اضغط Enter للخروج"
    exit 1
}

# Install dependencies if needed
if (-not (Test-Path "node_modules")) {
    Write-Host "تثبيت المتطلبات..." -ForegroundColor Yellow
    npm install
}

# Start the application
Write-Host "تشغيل النظام..." -ForegroundColor Green
Write-Host "سيتم فتح النظام في المتصفح تلقائياً" -ForegroundColor Cyan
Write-Host ""

Start-Process "http://localhost:3000"
npm run dev
'@

$psContent | Out-File -FilePath "نظام-إدارة-مزارع-الألبان.ps1" -Encoding UTF8

Write-Host "✓ تم إنشاء ملف PowerShell: نظام-إدارة-مزارع-الألبان.ps1" -ForegroundColor Green

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "تم إنشاء ملفات التشغيل بنجاح!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "الملفات المتاحة:" -ForegroundColor Cyan
Write-Host "1. نظام-إدارة-مزارع-الألبان.bat (ملف Batch)" -ForegroundColor White
Write-Host "2. نظام-إدارة-مزارع-الألبان.ps1 (ملف PowerShell)" -ForegroundColor White
Write-Host "3. launcher.vbs (ملف VBS - يعمل في الخلفية)" -ForegroundColor White
Write-Host ""
Write-Host "لتشغيل النظام:" -ForegroundColor Yellow
Write-Host "- انقر مرتين على أي من الملفات أعلاه" -ForegroundColor White
Write-Host "- أو استخدم: dairy-erp-launcher.bat" -ForegroundColor White
Write-Host ""

Read-Host "اضغط Enter للخروج"