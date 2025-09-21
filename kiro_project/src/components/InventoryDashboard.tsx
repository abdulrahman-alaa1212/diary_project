'use client'

import { useState, useEffect } from 'react'

interface InventoryStats {
  total_products: number
  total_value: number
  low_stock_count: number
  expiring_count: number
  zero_stock_count: number
}

interface CategoryBreakdown {
  category: string
  count: number
  value: number
  percentage: number
}

interface InventoryDashboardProps {
  institutionId: string
}

export default function InventoryDashboard({ institutionId }: InventoryDashboardProps) {
  const [stats, setStats] = useState<InventoryStats | null>(null)
  const [categoryBreakdown, setCategoryBreakdown] = useState<CategoryBreakdown[]>([])
  const [alerts, setAlerts] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchDashboardData()
  }, [institutionId])

  const fetchDashboardData = async () => {
    try {
      setLoading(true)
      
      // Fetch stock levels for stats
      const stockResponse = await fetch(`/api/inventory?institution_id=${institutionId}`)
      const stockData = await stockResponse.json()
      
      if (stockData.success) {
        const stockLevels = stockData.data
        
        // Calculate stats
        const totalProducts = stockLevels.length
        const totalValue = stockLevels.reduce((sum: number, item: any) => sum + item.total_value, 0)
        const lowStockCount = stockLevels.filter((item: any) => item.total_qty <= 10).length
        const zeroStockCount = stockLevels.filter((item: any) => item.total_qty === 0).length
        
        setStats({
          total_products: totalProducts,
          total_value: totalValue,
          low_stock_count: lowStockCount,
          expiring_count: 0, // Will be updated from alerts
          zero_stock_count: zeroStockCount
        })

        // Calculate category breakdown
        const categoryMap = new Map<string, { count: number, value: number }>()
        stockLevels.forEach((item: any) => {
          const existing = categoryMap.get(item.category) || { count: 0, value: 0 }
          categoryMap.set(item.category, {
            count: existing.count + 1,
            value: existing.value + item.total_value
          })
        })

        const breakdown = Array.from(categoryMap.entries()).map(([category, data]) => ({
          category,
          count: data.count,
          value: data.value,
          percentage: totalValue > 0 ? (data.value / totalValue) * 100 : 0
        }))

        setCategoryBreakdown(breakdown)
      }

      // Fetch alerts
      const alertsResponse = await fetch(`/api/inventory/alerts?institution_id=${institutionId}&type=all`)
      const alertsData = await alertsResponse.json()
      
      if (alertsData.success) {
        setAlerts(alertsData.data)
        
        // Update expiring count in stats
        const expiringAlert = alertsData.data.alerts?.find((alert: any) => alert.type === 'expiring')
        if (expiringAlert && stats) {
          setStats(prev => prev ? { ...prev, expiring_count: expiringAlert.count } : null)
        }
      }

    } catch (error) {
      console.error('Error fetching dashboard data:', error)
    } finally {
      setLoading(false)
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-EG', {
      style: 'currency',
      currency: 'EGP'
    }).format(amount)
  }

  const getCategoryLabel = (category: string) => {
    const labels: Record<string, string> = {
      raw_milk: 'لبن خام',
      cream: 'قشطة',
      butter: 'زبدة',
      cheese: 'جبن',
      byproduct: 'منتجات ثانوية',
      input: 'مواد خام'
    }
    return labels[category] || category
  }

  const getCategoryColor = (category: string) => {
    const colors: Record<string, string> = {
      raw_milk: 'bg-blue-500',
      cream: 'bg-yellow-500',
      butter: 'bg-orange-500',
      cheese: 'bg-green-500',
      byproduct: 'bg-purple-500',
      input: 'bg-gray-500'
    }
    return colors[category] || 'bg-gray-400'
  }

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="bg-white p-6 rounded-lg shadow animate-pulse">
            <div className="h-4 bg-gray-200 rounded mb-2"></div>
            <div className="h-8 bg-gray-200 rounded"></div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <div className="w-8 h-8 bg-blue-500 rounded-lg flex items-center justify-center">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                </svg>
              </div>
            </div>
            <div className="mr-4">
              <p className="text-sm font-medium text-gray-600">إجمالي المنتجات</p>
              <p className="text-2xl font-semibold text-gray-900">
                {stats?.total_products.toLocaleString('ar-EG') || 0}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <div className="w-8 h-8 bg-green-500 rounded-lg flex items-center justify-center">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
                </svg>
              </div>
            </div>
            <div className="mr-4">
              <p className="text-sm font-medium text-gray-600">القيمة الإجمالية</p>
              <p className="text-2xl font-semibold text-gray-900">
                {stats ? formatCurrency(stats.total_value) : formatCurrency(0)}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <div className="w-8 h-8 bg-yellow-500 rounded-lg flex items-center justify-center">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
                </svg>
              </div>
            </div>
            <div className="mr-4">
              <p className="text-sm font-medium text-gray-600">مخزون منخفض</p>
              <p className="text-2xl font-semibold text-gray-900">
                {stats?.low_stock_count.toLocaleString('ar-EG') || 0}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <div className="w-8 h-8 bg-red-500 rounded-lg flex items-center justify-center">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
            </div>
            <div className="mr-4">
              <p className="text-sm font-medium text-gray-600">قارب على الانتهاء</p>
              <p className="text-2xl font-semibold text-gray-900">
                {stats?.expiring_count.toLocaleString('ar-EG') || 0}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-lg shadow">
          <h3 className="text-lg font-medium text-gray-900 mb-4">توزيع المخزون حسب الفئة</h3>
          <div className="space-y-4">
            {categoryBreakdown.map((category) => (
              <div key={category.category} className="flex items-center justify-between">
                <div className="flex items-center">
                  <div className={`w-4 h-4 rounded-full ${getCategoryColor(category.category)} ml-3`}></div>
                  <span className="text-sm font-medium text-gray-900">
                    {getCategoryLabel(category.category)}
                  </span>
                </div>
                <div className="text-left">
                  <div className="text-sm font-medium text-gray-900">
                    {category.count} منتج
                  </div>
                  <div className="text-xs text-gray-500">
                    {formatCurrency(category.value)} ({category.percentage.toFixed(1)}%)
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Quick Alerts */}
        <div className="bg-white p-6 rounded-lg shadow">
          <h3 className="text-lg font-medium text-gray-900 mb-4">التنبيهات السريعة</h3>
          <div className="space-y-3">
            {alerts?.alerts?.map((alert: any, index: number) => (
              <div key={index} className={`p-3 rounded-lg border ${
                alert.severity === 'high' 
                  ? 'bg-red-50 border-red-200' 
                  : alert.severity === 'medium'
                  ? 'bg-yellow-50 border-yellow-200'
                  : 'bg-blue-50 border-blue-200'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center">
                    <div className={`w-2 h-2 rounded-full ml-2 ${
                      alert.severity === 'high' 
                        ? 'bg-red-500' 
                        : alert.severity === 'medium'
                        ? 'bg-yellow-500'
                        : 'bg-blue-500'
                    }`}></div>
                    <span className={`text-sm font-medium ${
                      alert.severity === 'high' 
                        ? 'text-red-800' 
                        : alert.severity === 'medium'
                        ? 'text-yellow-800'
                        : 'text-blue-800'
                    }`}>
                      {alert.message}
                    </span>
                  </div>
                  <span className={`text-xs px-2 py-1 rounded-full ${
                    alert.severity === 'high' 
                      ? 'bg-red-100 text-red-800' 
                      : alert.severity === 'medium'
                      ? 'bg-yellow-100 text-yellow-800'
                      : 'bg-blue-100 text-blue-800'
                  }`}>
                    {alert.count}
                  </span>
                </div>
              </div>
            )) || (
              <div className="text-center py-4 text-gray-500">
                <svg className="w-8 h-8 mx-auto mb-2 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p className="text-sm">لا توجد تنبيهات حالياً</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Visual Chart Placeholder */}
      <div className="bg-white p-6 rounded-lg shadow">
        <h3 className="text-lg font-medium text-gray-900 mb-4">مخطط توزيع القيم</h3>
        <div className="h-64 flex items-center justify-center bg-gray-50 rounded-lg">
          <div className="text-center">
            <svg className="w-12 h-12 mx-auto mb-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            <p className="text-gray-500">مخطط بياني تفاعلي</p>
            <p className="text-sm text-gray-400">يمكن إضافة مكتبة رسوم بيانية مثل Chart.js أو Recharts</p>
          </div>
        </div>
      </div>
    </div>
  )
}