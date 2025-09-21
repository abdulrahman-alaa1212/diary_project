'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Institution } from '@/types'
import { formatCurrency, formatNumber, getWeekRange } from '@/lib/utils'

interface KPIData {
  period: string
  institution_id: string
  kpis: {
    weekly_expenses: number
    raw_milk_in: number
    production_out: number
    total_debt: number
    collections: number
    sorting_qty: number
    milk_liters: number
    milk_price: number
    cream_out: number
    other_products_out: Array<{ category: string; total_qty: number }>
    supplier_balances: Array<{ id: string; name: string; balance: number }>
    total_wages: number
    total_all_expenses: number
    weekly_totals_by_type: Array<{ type: string; week_key: string; total: number }>
  }
}

export default function ReportsPage() {
  const params = useParams()
  const institutionId = params.institutionId as string
  
  const [institution, setInstitution] = useState<Institution | null>(null)
  const [kpiData, setKpiData] = useState<KPIData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedPeriod, setSelectedPeriod] = useState('current_week')
  const [customDateRange, setCustomDateRange] = useState({
    from: '',
    to: ''
  })

  useEffect(() => {
    if (institutionId) {
      fetchData()
    }
  }, [institutionId, selectedPeriod])

  const fetchData = async () => {
    try {
      setLoading(true)
      
      // Fetch institution
      const institutionResponse = await fetch(`/api/institutions/${institutionId}`)
      const institutionData = await institutionResponse.json()
      
      if (institutionData.success) {
        setInstitution(institutionData.data)
      }

      // Fetch KPI data
      let apiUrl = `/api/reports/kpi?institution_id=${institutionId}&type=all_kpis`
      
      if (selectedPeriod === 'custom' && customDateRange.from && customDateRange.to) {
        apiUrl += `&from=${customDateRange.from}&to=${customDateRange.to}`
      }

      const kpiResponse = await fetch(apiUrl)
      const kpiResponseData = await kpiResponse.json()
      
      if (kpiResponseData.success) {
        setKpiData(kpiResponseData.data)
      } else {
        setError('فشل في تحميل البيانات')
      }
    } catch (err) {
      setError('حدث خطأ في الاتصال')
    } finally {
      setLoading(false)
    }
  }

  const exportToExcel = () => {
    if (!kpiData) return
    
    // Create CSV content
    const csvContent = [
      ['التقرير', 'القيمة', 'الوحدة'],
      ['إجمالي المصروفات الأسبوعية', kpiData.kpis.weekly_expenses, 'جنيه'],
      ['إجمالي دخول اللبن', kpiData.kpis.milk_liters, 'لتر'],
      ['إجمالي سعر اللبن', kpiData.kpis.milk_price, 'جنيه'],
      ['إجمالي الخارج من الإنتاج', kpiData.kpis.production_out, 'وحدة'],
      ['إجمالي الديون', kpiData.kpis.total_debt, 'جنيه'],
      ['إجمالي التحصيل', kpiData.kpis.collections, 'جنيه'],
      ['إجمالي كمية الفرز', kpiData.kpis.sorting_qty, 'لتر'],
      ['إجمالي خروج الكريمة', kpiData.kpis.cream_out, 'لتر'],
      ['إجمالي حساب العمالة', kpiData.kpis.total_wages, 'جنيه'],
      ['إجمالي المصروفات الكلية', kpiData.kpis.total_all_expenses, 'جنيه']
    ].map(row => row.join(',')).join('\n')

    // Download CSV
    const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    link.setAttribute('href', url)
    link.setAttribute('download', `تقرير_${institution?.name}_${new Date().toISOString().split('T')[0]}.csv`)
    link.style.visibility = 'hidden'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const printReport = () => {
    window.print()
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="loading-spinner mx-auto mb-4"></div>
          <p className="text-gray-600">جاري التحميل...</p>
        </div>
      </div>
    )
  }

  if (error || !institution || !kpiData) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 mb-4">{error || 'لم يتم العثور على البيانات'}</p>
          <Link href={`/dashboard/${institutionId}`} className="btn-primary">
            العودة للوحة التحكم
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm print:shadow-none">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-6">
            <div className="flex items-center space-x-3 space-x-reverse">
              <Link href={`/dashboard/${institutionId}`} className="text-gray-500 hover:text-gray-700 print:hidden">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
              </Link>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  التقارير التفصيلية
                </h1>
                <p className="text-gray-600">
                  {institution.name} - تقارير الأداء والمؤشرات
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-4 space-x-reverse print:hidden">
              <button
                onClick={exportToExcel}
                className="btn-secondary"
              >
                تصدير Excel
              </button>
              <button
                onClick={printReport}
                className="btn-primary"
              >
                طباعة التقرير
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Period Selection */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-8 print:hidden">
          <div className="px-6 py-4 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900">
              اختيار الفترة الزمنية
            </h3>
          </div>
          <div className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="form-label">الفترة</label>
                <select
                  value={selectedPeriod}
                  onChange={(e) => setSelectedPeriod(e.target.value)}
                  className="form-input"
                >
                  <option value="current_week">الأسبوع الحالي</option>
                  <option value="last_week">الأسبوع الماضي</option>
                  <option value="current_month">الشهر الحالي</option>
                  <option value="last_month">الشهر الماضي</option>
                  <option value="custom">فترة مخصصة</option>
                </select>
              </div>
              
              {selectedPeriod === 'custom' && (
                <>
                  <div>
                    <label className="form-label">من تاريخ</label>
                    <input
                      type="date"
                      value={customDateRange.from}
                      onChange={(e) => setCustomDateRange({...customDateRange, from: e.target.value})}
                      className="form-input"
                    />
                  </div>
                  <div>
                    <label className="form-label">إلى تاريخ</label>
                    <input
                      type="date"
                      value={customDateRange.to}
                      onChange={(e) => setCustomDateRange({...customDateRange, to: e.target.value})}
                      className="form-input"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      onClick={fetchData}
                      className="btn-primary w-full"
                    >
                      تحديث التقرير
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Report Header */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-8">
          <div className="p-6 text-center">
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              تقرير الأداء الشامل
            </h2>
            <p className="text-gray-600 mb-1">
              {institution.name}
            </p>
            <p className="text-gray-500 text-sm">
              الفترة: {kpiData.period}
            </p>
            <p className="text-gray-500 text-sm">
              تاريخ التقرير: {new Date().toLocaleDateString('ar-EG')}
            </p>
          </div>
        </div>

        {/* Main KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
          {/* المصروفات */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">المصروفات</h3>
            <div className="space-y-3">
              <div className="flex justify-between">
                <span className="text-gray-600">المصروفات الأسبوعية:</span>
                <span className="font-semibold text-red-600">
                  {formatCurrency(kpiData.kpis.weekly_expenses)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">إجمالي المصروفات:</span>
                <span className="font-semibold text-red-700">
                  {formatCurrency(kpiData.kpis.total_all_expenses)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">حساب العمالة:</span>
                <span className="font-semibold text-gray-600">
                  {formatCurrency(kpiData.kpis.total_wages)}
                </span>
              </div>
            </div>
          </div>

          {/* اللبن والمواد الخام */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">اللبن والمواد الخام</h3>
            <div className="space-y-3">
              <div className="flex justify-between">
                <span className="text-gray-600">دخول اللبن:</span>
                <span className="font-semibold text-blue-600">
                  {formatNumber(kpiData.kpis.milk_liters)} لتر
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">سعر اللبن:</span>
                <span className="font-semibold text-green-600">
                  {formatCurrency(kpiData.kpis.milk_price)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">كمية الفرز:</span>
                <span className="font-semibold text-indigo-600">
                  {formatNumber(kpiData.kpis.sorting_qty)} لتر
                </span>
              </div>
            </div>
          </div>

          {/* الإنتاج والمنتجات */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">الإنتاج والمنتجات</h3>
            <div className="space-y-3">
              <div className="flex justify-between">
                <span className="text-gray-600">الخارج من الإنتاج:</span>
                <span className="font-semibold text-purple-600">
                  {formatNumber(kpiData.kpis.production_out)} وحدة
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">خروج الكريمة:</span>
                <span className="font-semibold text-yellow-600">
                  {formatNumber(kpiData.kpis.cream_out)} لتر
                </span>
              </div>
            </div>
          </div>

          {/* المالية */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">المالية</h3>
            <div className="space-y-3">
              <div className="flex justify-between">
                <span className="text-gray-600">إجمالي الديون:</span>
                <span className="font-semibold text-red-600">
                  {formatCurrency(kpiData.kpis.total_debt)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">إجمالي التحصيل:</span>
                <span className="font-semibold text-green-600">
                  {formatCurrency(kpiData.kpis.collections)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Supplier Balances */}
        {kpiData.kpis.supplier_balances.length > 0 && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-8">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">
                أرصدة الموردين
              </h3>
            </div>
            <div className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {kpiData.kpis.supplier_balances.map((supplier) => (
                  <div key={supplier.id} className="bg-gray-50 rounded-lg p-4">
                    <div className="font-medium text-gray-900 mb-1">
                      {supplier.name}
                    </div>
                    <div className={`text-lg font-semibold ${
                      supplier.balance > 0 ? 'text-red-600' : 'text-green-600'
                    }`}>
                      {formatCurrency(supplier.balance)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Other Products */}
        {kpiData.kpis.other_products_out.length > 0 && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-8">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">
                خروج المنتجات الأخرى
              </h3>
            </div>
            <div className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {kpiData.kpis.other_products_out.map((product) => (
                  <div key={product.category} className="bg-gray-50 rounded-lg p-4 text-center">
                    <div className="text-2xl font-bold text-gray-900 mb-1">
                      {formatNumber(product.total_qty)}
                    </div>
                    <div className="text-sm text-gray-600">
                      {product.category}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Report Footer */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 text-center text-gray-500 text-sm">
          <p>تم إنشاء هذا التقرير بواسطة نظام إدارة مزارع الألبان</p>
          <p>تاريخ الإنشاء: {new Date().toLocaleString('ar-EG')}</p>
        </div>
      </main>
    </div>
  )
}