'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { Institution } from '@/types'
import { formatCurrency, formatNumber } from '@/lib/utils'

interface DashboardData {
  institution: Institution
  period: string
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
  quickStats: {
    totalProducts: number
    totalSuppliers: number
    totalCustomers: number
    activeBatches: number
    pendingPurchases: number
    pendingProductions: number
  }
  recentActivities: Array<{
    id: string
    type: string
    title: string
    amount?: number
    quantity?: number
    date: string
    icon: string
  }>
  lowStockAlerts: Array<{
    id: string
    name: string
    category: string
    currentStock: number
    unit: string
    severity: 'critical' | 'high' | 'medium'
  }>
  pendingActions: Array<{
    type: string
    title: string
    count: number
    priority: 'high' | 'medium' | 'low'
    link: string
  }>
  lastUpdated: string
}

export default function DashboardPage() {
  const params = useParams()
  const router = useRouter()
  const institutionId = params.institutionId as string
  
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null)
  const [institutions, setInstitutions] = useState<Institution[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    if (institutionId) {
      fetchData()
      fetchInstitutions()
    }
  }, [institutionId])

  const fetchData = async () => {
    try {
      setLoading(true)
      
      // Initialize sample data first
      await fetch('/api/init', { method: 'POST' })
      
      // Fetch dashboard data
      const response = await fetch(`/api/dashboard/${institutionId}`)
      const data = await response.json()
      
      if (data.success) {
        setDashboardData(data.data)
      } else {
        setError('فشل في تحميل البيانات')
      }
    } catch (err) {
      setError('حدث خطأ في الاتصال')
    } finally {
      setLoading(false)
    }
  }

  const fetchInstitutions = async () => {
    try {
      const response = await fetch('/api/institutions')
      const data = await response.json()
      
      if (data.success) {
        setInstitutions(data.data)
      }
    } catch (err) {
      console.error('Error fetching institutions:', err)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    await fetchData()
    setRefreshing(false)
  }

  const handleInstitutionChange = (newInstitutionId: string) => {
    if (newInstitutionId !== institutionId) {
      router.push(`/dashboard/${newInstitutionId}`)
    }
  }

  const getInstitutionTypeLabel = (type: string) => {
    const labels = {
      factory: 'مصنع',
      lab: 'معمل فرز',
      shop: 'محل',
      other: 'أخرى'
    }
    return labels[type as keyof typeof labels] || type
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="loading-spinner mx-auto mb-4"></div>
          <p className="text-gray-600">جاري تحميل لوحة التحكم...</p>
        </div>
      </div>
    )
  }

  if (error || !dashboardData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="text-red-500 text-6xl mb-4">⚠️</div>
          <p className="text-red-600 mb-4 text-lg">{error || 'لم يتم العثور على البيانات'}</p>
          <div className="space-x-4 space-x-reverse">
            <button onClick={fetchData} className="btn-primary">
              إعادة المحاولة
            </button>
            <Link href="/" className="btn-secondary">
              العودة للرئيسية
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center py-6 space-y-4 sm:space-y-0">
            <div className="flex items-center space-x-3 space-x-reverse">
              <Link href="/" className="text-gray-500 hover:text-gray-700 transition-colors">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
              </Link>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  {dashboardData.institution.name}
                </h1>
                <p className="text-gray-600">
                  {getInstitutionTypeLabel(dashboardData.institution.type)} - لوحة التحكم
                </p>
              </div>
            </div>
            
            <div className="flex flex-col sm:flex-row items-start sm:items-center space-y-2 sm:space-y-0 sm:space-x-4 sm:space-x-reverse">
              {/* Institution Selector */}
              {institutions.length > 1 && (
                <div className="flex items-center space-x-2 space-x-reverse">
                  <label className="text-sm font-medium text-gray-700">المؤسسة:</label>
                  <select
                    value={institutionId}
                    onChange={(e) => handleInstitutionChange(e.target.value)}
                    className="form-input text-sm min-w-[150px]"
                  >
                    {institutions.map((inst) => (
                      <option key={inst.id} value={inst.id}>
                        {inst.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              
              {/* Refresh Button */}
              <button
                onClick={handleRefresh}
                disabled={refreshing}
                className="btn-secondary flex items-center space-x-2 space-x-reverse"
              >
                <svg 
                  className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} 
                  fill="none" 
                  stroke="currentColor" 
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                <span>{refreshing ? 'جاري التحديث...' : 'تحديث البيانات'}</span>
              </button>
              
              {/* Last Updated */}
              <div className="text-xs text-gray-500">
                آخر تحديث: {new Date(dashboardData.lastUpdated).toLocaleString('ar-EG')}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Alerts and Notifications */}
        {(dashboardData.pendingActions.length > 0 || dashboardData.lowStockAlerts.length > 0) && (
          <div className="mb-8 space-y-4">
            {/* Pending Actions */}
            {dashboardData.pendingActions.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                <div className="flex items-center mb-3">
                  <span className="text-amber-600 text-xl ml-2">⚠️</span>
                  <h3 className="text-lg font-semibold text-amber-900">إجراءات مطلوبة</h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {dashboardData.pendingActions.map((action, index) => (
                    <Link
                      key={index}
                      href={action.link}
                      className={`block p-3 rounded-lg border transition-colors ${
                        action.priority === 'high' 
                          ? 'bg-red-50 border-red-200 hover:bg-red-100' 
                          : 'bg-yellow-50 border-yellow-200 hover:bg-yellow-100'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-gray-900">{action.title}</span>
                        <span className={`text-xs px-2 py-1 rounded-full ${
                          action.priority === 'high' 
                            ? 'bg-red-100 text-red-800' 
                            : 'bg-yellow-100 text-yellow-800'
                        }`}>
                          {action.count}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Low Stock Alerts */}
            {dashboardData.lowStockAlerts.length > 0 && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <div className="flex items-center mb-3">
                  <span className="text-red-600 text-xl ml-2">📉</span>
                  <h3 className="text-lg font-semibold text-red-900">تنبيهات المخزون المنخفض</h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                  {dashboardData.lowStockAlerts.slice(0, 4).map((item) => (
                    <div
                      key={item.id}
                      className={`p-3 rounded-lg border ${
                        item.severity === 'critical' 
                          ? 'bg-red-100 border-red-300' 
                          : item.severity === 'high'
                          ? 'bg-orange-100 border-orange-300'
                          : 'bg-yellow-100 border-yellow-300'
                      }`}
                    >
                      <div className="text-sm font-medium text-gray-900">{item.name}</div>
                      <div className="text-xs text-gray-600">{item.category}</div>
                      <div className={`text-sm font-bold ${
                        item.severity === 'critical' ? 'text-red-700' : 'text-orange-700'
                      }`}>
                        {formatNumber(item.currentStock)} {item.unit}
                      </div>
                    </div>
                  ))}
                </div>
                {dashboardData.lowStockAlerts.length > 4 && (
                  <div className="mt-3 text-center">
                    <Link 
                      href={`/dashboard/${institutionId}/inventory?filter=low_stock`}
                      className="text-red-700 hover:text-red-900 text-sm font-medium"
                    >
                      عرض جميع التنبيهات ({dashboardData.lowStockAlerts.length})
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Quick Stats */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 text-center">
            <div className="text-2xl font-bold text-blue-600">{dashboardData.quickStats.totalProducts}</div>
            <div className="text-sm text-gray-600">المنتجات</div>
          </div>
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 text-center">
            <div className="text-2xl font-bold text-indigo-600">{dashboardData.quickStats.totalSuppliers}</div>
            <div className="text-sm text-gray-600">الموردين</div>
          </div>
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 text-center">
            <div className="text-2xl font-bold text-green-600">{dashboardData.quickStats.totalCustomers}</div>
            <div className="text-sm text-gray-600">العملاء</div>
          </div>
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 text-center">
            <div className="text-2xl font-bold text-purple-600">{dashboardData.quickStats.activeBatches}</div>
            <div className="text-sm text-gray-600">دفعات نشطة</div>
          </div>
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 text-center">
            <div className="text-2xl font-bold text-orange-600">{dashboardData.quickStats.pendingPurchases}</div>
            <div className="text-sm text-gray-600">مشتريات معلقة</div>
          </div>
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 text-center">
            <div className="text-2xl font-bold text-teal-600">{dashboardData.quickStats.pendingProductions}</div>
            <div className="text-sm text-gray-600">إنتاج مخطط</div>
          </div>
        </div>

        {/* Period Info */}
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-lg p-6 mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-blue-900 mb-2">
                📊 التقرير الأسبوعي
              </h2>
              <p className="text-blue-700">
                الفترة: {dashboardData.period}
              </p>
            </div>
            <Link
              href={`/dashboard/${institutionId}/reports`}
              className="btn-primary"
            >
              عرض جميع التقارير
            </Link>
          </div>
        </div>

        {/* Main KPIs Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {/* 1. إجمالي المصروفات الأسبوعية */}
          <div className="kpi-card group hover:shadow-lg transition-all duration-300">
            <div className="flex items-center justify-between mb-2">
              <span className="text-2xl">💸</span>
              <div className="text-xs text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity">
                أسبوعي
              </div>
            </div>
            <div className="kpi-value text-red-600">
              {formatCurrency(dashboardData.kpis.weekly_expenses)}
            </div>
            <div className="kpi-label">إجمالي المصروفات الأسبوعية</div>
          </div>

          {/* 2. إجمالي دخول اللبن */}
          <div className="kpi-card group hover:shadow-lg transition-all duration-300">
            <div className="flex items-center justify-between mb-2">
              <span className="text-2xl">🥛</span>
              <div className="text-xs text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity">
                لتر
              </div>
            </div>
            <div className="kpi-value text-blue-600">
              {formatNumber(dashboardData.kpis.milk_liters)}
            </div>
            <div className="kpi-label">إجمالي دخول اللبن</div>
          </div>

          {/* 3. إجمالي سعر اللبن */}
          <div className="kpi-card group hover:shadow-lg transition-all duration-300">
            <div className="flex items-center justify-between mb-2">
              <span className="text-2xl">💰</span>
              <div className="text-xs text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity">
                جنيه
              </div>
            </div>
            <div className="kpi-value text-green-600">
              {formatCurrency(dashboardData.kpis.milk_price)}
            </div>
            <div className="kpi-label">إجمالي سعر اللبن</div>
          </div>

          {/* 4. إجمالي الخارج من الإنتاج */}
          <div className="kpi-card group hover:shadow-lg transition-all duration-300">
            <div className="flex items-center justify-between mb-2">
              <span className="text-2xl">🏭</span>
              <div className="text-xs text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity">
                وحدة
              </div>
            </div>
            <div className="kpi-value text-purple-600">
              {formatNumber(dashboardData.kpis.production_out)}
            </div>
            <div className="kpi-label">إجمالي الخارج من الإنتاج</div>
          </div>

          {/* 5. إجمالي الديون */}
          <div className="kpi-card group hover:shadow-lg transition-all duration-300">
            <div className="flex items-center justify-between mb-2">
              <span className="text-2xl">📋</span>
              <div className="text-xs text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity">
                مستحق
              </div>
            </div>
            <div className="kpi-value text-orange-600">
              {formatCurrency(dashboardData.kpis.total_debt)}
            </div>
            <div className="kpi-label">إجمالي الديون</div>
          </div>

          {/* 6. إجمالي التحصيل */}
          <div className="kpi-card group hover:shadow-lg transition-all duration-300">
            <div className="flex items-center justify-between mb-2">
              <span className="text-2xl">💳</span>
              <div className="text-xs text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity">
                محصل
              </div>
            </div>
            <div className="kpi-value text-teal-600">
              {formatCurrency(dashboardData.kpis.collections)}
            </div>
            <div className="kpi-label">إجمالي التحصيل</div>
          </div>

          {/* 7. إجمالي كمية الفرز */}
          <div className="kpi-card group hover:shadow-lg transition-all duration-300">
            <div className="flex items-center justify-between mb-2">
              <span className="text-2xl">⚖️</span>
              <div className="text-xs text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity">
                لتر
              </div>
            </div>
            <div className="kpi-value text-indigo-600">
              {formatNumber(dashboardData.kpis.sorting_qty)}
            </div>
            <div className="kpi-label">إجمالي كمية الفرز</div>
          </div>

          {/* 8. إجمالي خروج الكريمة */}
          <div className="kpi-card group hover:shadow-lg transition-all duration-300">
            <div className="flex items-center justify-between mb-2">
              <span className="text-2xl">🧈</span>
              <div className="text-xs text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity">
                لتر
              </div>
            </div>
            <div className="kpi-value text-yellow-600">
              {formatNumber(dashboardData.kpis.cream_out)}
            </div>
            <div className="kpi-label">إجمالي خروج الكريمة</div>
          </div>
        </div>

        {/* Additional KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          {/* إجمالي حساب العمالة */}
          <div className="kpi-card group hover:shadow-lg transition-all duration-300">
            <div className="flex items-center justify-between mb-2">
              <span className="text-2xl">👥</span>
              <div className="text-xs text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity">
                رواتب
              </div>
            </div>
            <div className="kpi-value text-gray-600">
              {formatCurrency(dashboardData.kpis.total_wages)}
            </div>
            <div className="kpi-label">إجمالي حساب العمالة</div>
          </div>

          {/* إجمالي المصروفات الكلية */}
          <div className="kpi-card group hover:shadow-lg transition-all duration-300">
            <div className="flex items-center justify-between mb-2">
              <span className="text-2xl">📊</span>
              <div className="text-xs text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity">
                إجمالي
              </div>
            </div>
            <div className="kpi-value text-red-700">
              {formatCurrency(dashboardData.kpis.total_all_expenses)}
            </div>
            <div className="kpi-label">إجمالي المصروفات الكلية</div>
          </div>
        </div>

        {/* Recent Activities and Supplier Balances */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          {/* Recent Activities */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-gray-900 flex items-center">
                  <span className="ml-2">📈</span>
                  الأنشطة الحديثة
                </h3>
                <Link
                  href={`/dashboard/${institutionId}/reports`}
                  className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                >
                  عرض الكل
                </Link>
              </div>
            </div>
            <div className="p-6">
              {dashboardData.recentActivities.length > 0 ? (
                <div className="space-y-4">
                  {dashboardData.recentActivities.slice(0, 5).map((activity) => (
                    <div key={activity.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                      <div className="flex items-center space-x-3 space-x-reverse">
                        <span className="text-lg">{activity.icon}</span>
                        <div>
                          <div className="text-sm font-medium text-gray-900">{activity.title}</div>
                          <div className="text-xs text-gray-500">
                            {new Date(activity.date).toLocaleDateString('ar-EG')}
                          </div>
                        </div>
                      </div>
                      <div className="text-left">
                        {activity.amount && (
                          <div className="text-sm font-semibold text-gray-900">
                            {formatCurrency(activity.amount)}
                          </div>
                        )}
                        {activity.quantity && (
                          <div className="text-sm font-semibold text-gray-900">
                            {formatNumber(activity.quantity)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-gray-500">
                  <span className="text-4xl mb-2 block">📋</span>
                  لا توجد أنشطة حديثة
                </div>
              )}
            </div>
          </div>

          {/* Supplier Balances */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-gray-900 flex items-center">
                  <span className="ml-2">🚚</span>
                  إجمالي حساب الموردين
                </h3>
                <Link
                  href={`/dashboard/${institutionId}/suppliers`}
                  className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                >
                  عرض الكل
                </Link>
              </div>
            </div>
            <div className="p-6">
              {dashboardData.kpis.supplier_balances.length > 0 ? (
                <div className="space-y-3">
                  {dashboardData.kpis.supplier_balances.slice(0, 5).map((supplier) => (
                    <div key={supplier.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                      <div className="font-medium text-gray-900">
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
              ) : (
                <div className="text-center py-8 text-gray-500">
                  <span className="text-4xl mb-2 block">🚚</span>
                  لا توجد أرصدة موردين
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Other Products Out */}
        {dashboardData.kpis.other_products_out.length > 0 && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-8">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 flex items-center">
                <span className="ml-2">📦</span>
                إجمالي خروج بقية المنتجات
              </h3>
            </div>
            <div className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {dashboardData.kpis.other_products_out.map((product) => (
                  <div key={product.category} className="bg-gradient-to-br from-gray-50 to-gray-100 rounded-lg p-4 text-center hover:shadow-md transition-shadow">
                    <div className="text-2xl font-bold text-gray-900 mb-1">
                      {formatNumber(product.total_qty)}
                    </div>
                    <div className="text-sm text-gray-600 font-medium">
                      {product.category}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Quick Actions */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900 flex items-center">
              <span className="ml-2">⚡</span>
              العمليات السريعة
            </h3>
          </div>
          <div className="p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {/* Products Management */}
              <Link
                href={`/dashboard/${institutionId}/products`}
                className="group bg-gradient-to-br from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white font-medium py-4 px-4 rounded-lg text-center transition-all duration-300 transform hover:scale-105 hover:shadow-lg"
              >
                <div className="text-2xl mb-2 group-hover:scale-110 transition-transform">📦</div>
                <div className="text-sm">إدارة المنتجات</div>
                <div className="text-xs opacity-75 mt-1">{dashboardData.quickStats.totalProducts} منتج</div>
              </Link>

              {/* Suppliers Management */}
              <Link
                href={`/dashboard/${institutionId}/suppliers`}
                className="group bg-gradient-to-br from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 text-white font-medium py-4 px-4 rounded-lg text-center transition-all duration-300 transform hover:scale-105 hover:shadow-lg"
              >
                <div className="text-2xl mb-2 group-hover:scale-110 transition-transform">🚚</div>
                <div className="text-sm">إدارة الموردين</div>
                <div className="text-xs opacity-75 mt-1">{dashboardData.quickStats.totalSuppliers} مورد</div>
              </Link>

              {/* Purchases Management */}
              <Link
                href={`/dashboard/${institutionId}/purchases`}
                className="group bg-gradient-to-br from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 text-white font-medium py-4 px-4 rounded-lg text-center transition-all duration-300 transform hover:scale-105 hover:shadow-lg"
              >
                <div className="text-2xl mb-2 group-hover:scale-110 transition-transform">🛒</div>
                <div className="text-sm">إدارة المشتريات</div>
                <div className="text-xs opacity-75 mt-1">
                  {dashboardData.quickStats.pendingPurchases > 0 && (
                    <span className="bg-yellow-400 text-yellow-900 px-2 py-1 rounded-full text-xs">
                      {dashboardData.quickStats.pendingPurchases} معلق
                    </span>
                  )}
                </div>
              </Link>

              {/* Inventory Management */}
              <Link
                href={`/dashboard/${institutionId}/inventory`}
                className="group bg-gradient-to-br from-purple-500 to-purple-600 hover:from-purple-600 hover:to-purple-700 text-white font-medium py-4 px-4 rounded-lg text-center transition-all duration-300 transform hover:scale-105 hover:shadow-lg"
              >
                <div className="text-2xl mb-2 group-hover:scale-110 transition-transform">📊</div>
                <div className="text-sm">إدارة المخزون</div>
                <div className="text-xs opacity-75 mt-1">{dashboardData.quickStats.activeBatches} دفعة نشطة</div>
              </Link>

              {/* Production Management */}
              <Link
                href={`/dashboard/${institutionId}/production`}
                className="group bg-gradient-to-br from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white font-medium py-4 px-4 rounded-lg text-center transition-all duration-300 transform hover:scale-105 hover:shadow-lg"
              >
                <div className="text-2xl mb-2 group-hover:scale-110 transition-transform">🏭</div>
                <div className="text-sm">إدارة الإنتاج</div>
                <div className="text-xs opacity-75 mt-1">
                  {dashboardData.quickStats.pendingProductions > 0 && (
                    <span className="bg-yellow-400 text-yellow-900 px-2 py-1 rounded-full text-xs">
                      {dashboardData.quickStats.pendingProductions} مخطط
                    </span>
                  )}
                </div>
              </Link>

              {/* Sales Management */}
              <Link
                href={`/dashboard/${institutionId}/sales`}
                className="group bg-gradient-to-br from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white font-medium py-4 px-4 rounded-lg text-center transition-all duration-300 transform hover:scale-105 hover:shadow-lg"
              >
                <div className="text-2xl mb-2 group-hover:scale-110 transition-transform">💰</div>
                <div className="text-sm">إدارة المبيعات</div>
                <div className="text-xs opacity-75 mt-1">{dashboardData.quickStats.totalCustomers} عميل</div>
              </Link>

              {/* Expenses Management */}
              <Link
                href={`/dashboard/${institutionId}/expenses`}
                className="group bg-gradient-to-br from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white font-medium py-4 px-4 rounded-lg text-center transition-all duration-300 transform hover:scale-105 hover:shadow-lg"
              >
                <div className="text-2xl mb-2 group-hover:scale-110 transition-transform">💸</div>
                <div className="text-sm">إدارة المصروفات</div>
                <div className="text-xs opacity-75 mt-1">تتبع التكاليف</div>
              </Link>

              {/* Reports */}
              <Link
                href={`/dashboard/${institutionId}/reports`}
                className="group bg-gradient-to-br from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white font-medium py-4 px-4 rounded-lg text-center transition-all duration-300 transform hover:scale-105 hover:shadow-lg"
              >
                <div className="text-2xl mb-2 group-hover:scale-110 transition-transform">📈</div>
                <div className="text-sm">التقارير التفصيلية</div>
                <div className="text-xs opacity-75 mt-1">15 تقرير KPI</div>
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}