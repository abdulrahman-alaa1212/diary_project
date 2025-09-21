'use client'

import { useState, useEffect } from 'react'

interface ProductionStats {
  total_productions: number
  completed_productions: number
  cancelled_productions: number
  total_output_qty: number
  total_cost: number
  avg_cost_per_unit: number
  by_product: Array<{
    product_id: string
    product_name: string
    production_count: number
    total_output: number
    total_cost: number
    avg_cost_per_unit: number
  }>
  by_status: Array<{
    status: string
    count: number
    percentage: number
  }>
}

interface ProductionStatisticsProps {
  institutionId: string
  dateFrom?: string
  dateTo?: string
}

export default function ProductionStatistics({ institutionId, dateFrom, dateTo }: ProductionStatisticsProps) {
  const [stats, setStats] = useState<ProductionStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [dateRange, setDateRange] = useState({
    from: dateFrom || '',
    to: dateTo || ''
  })

  useEffect(() => {
    fetchStatistics()
  }, [institutionId, dateRange.from, dateRange.to])

  const fetchStatistics = async () => {
    try {
      setLoading(true)
      
      const params = new URLSearchParams({
        institution_id: institutionId,
        ...(dateRange.from && { date_from: dateRange.from }),
        ...(dateRange.to && { date_to: dateRange.to })
      })

      const response = await fetch(`/api/productions/statistics?${params}`)
      const data = await response.json()

      if (data.success) {
        setStats(data.data)
      }
    } catch (error) {
      console.error('Error fetching statistics:', error)
    } finally {
      setLoading(false)
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-EG', {
      style: 'currency',
      currency: 'EGP',
      minimumFractionDigits: 2
    }).format(amount)
  }

  const formatPercentage = (percentage: number) => {
    return `${percentage.toFixed(1)}%`
  }

  const getStatusLabel = (status: string) => {
    const labels = {
      planned: 'مخطط',
      in_progress: 'قيد التنفيذ',
      completed: 'مكتمل',
      cancelled: 'ملغي'
    }
    return labels[status as keyof typeof labels] || status
  }

  const getStatusColor = (status: string) => {
    const colors = {
      planned: 'bg-blue-500',
      in_progress: 'bg-yellow-500',
      completed: 'bg-green-500',
      cancelled: 'bg-red-500'
    }
    return colors[status as keyof typeof colors] || 'bg-gray-500'
  }

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center justify-center py-8">
          <div className="text-center">
            <div className="loading-spinner mx-auto mb-4"></div>
            <p className="text-gray-600">جاري تحميل الإحصائيات...</p>
          </div>
        </div>
      </div>
    )
  }

  if (!stats) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <div className="text-center py-8">
          <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          <h3 className="mt-2 text-sm font-medium text-gray-900">لا توجد إحصائيات</h3>
          <p className="mt-1 text-sm text-gray-500">لا توجد عمليات إنتاج في الفترة المحددة</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Date Range Filter */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-medium text-gray-900 mb-4">فترة الإحصائيات</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">من تاريخ</label>
            <input
              type="date"
              value={dateRange.from}
              onChange={(e) => setDateRange(prev => ({ ...prev, from: e.target.value }))}
              className="form-input"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">إلى تاريخ</label>
            <input
              type="date"
              value={dateRange.to}
              onChange={(e) => setDateRange(prev => ({ ...prev, to: e.target.value }))}
              className="form-input"
            />
          </div>
        </div>
      </div>

      {/* Overall Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-2 bg-blue-100 rounded-lg">
              <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
            </div>
            <div className="mr-4">
              <p className="text-sm font-medium text-gray-600">إجمالي العمليات</p>
              <p className="text-2xl font-semibold text-gray-900">{stats.total_productions}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-2 bg-green-100 rounded-lg">
              <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div className="mr-4">
              <p className="text-sm font-medium text-gray-600">العمليات المكتملة</p>
              <p className="text-2xl font-semibold text-gray-900">{stats.completed_productions}</p>
              <p className="text-xs text-gray-500">
                {stats.total_productions > 0 ? formatPercentage((stats.completed_productions / stats.total_productions) * 100) : '0%'}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-2 bg-purple-100 rounded-lg">
              <svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
              </svg>
            </div>
            <div className="mr-4">
              <p className="text-sm font-medium text-gray-600">إجمالي الإنتاج</p>
              <p className="text-2xl font-semibold text-gray-900">{stats.total_output_qty.toFixed(2)}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-2 bg-yellow-100 rounded-lg">
              <svg className="w-6 h-6 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
              </svg>
            </div>
            <div className="mr-4">
              <p className="text-sm font-medium text-gray-600">إجمالي التكلفة</p>
              <p className="text-2xl font-semibold text-gray-900">{formatCurrency(stats.total_cost)}</p>
              <p className="text-xs text-gray-500">
                متوسط: {formatCurrency(stats.avg_cost_per_unit)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Status Distribution */}
      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b border-gray-200">
          <h3 className="text-lg font-medium text-gray-900">توزيع العمليات حسب الحالة</h3>
        </div>
        
        <div className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Status Chart */}
            <div>
              <div className="space-y-4">
                {stats.by_status.map((status, index) => (
                  <div key={status.status} className="flex items-center justify-between">
                    <div className="flex items-center">
                      <div className={`w-4 h-4 rounded-full ml-3 ${getStatusColor(status.status)}`}></div>
                      <span className="text-sm font-medium text-gray-900">
                        {getStatusLabel(status.status)}
                      </span>
                    </div>
                    <div className="flex items-center">
                      <span className="text-sm text-gray-600 ml-2">{status.count}</span>
                      <span className="text-sm font-medium text-gray-900">
                        {formatPercentage(status.percentage)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Status Progress Bars */}
            <div>
              <div className="space-y-4">
                {stats.by_status.map((status, index) => (
                  <div key={status.status}>
                    <div className="flex justify-between text-sm text-gray-600 mb-1">
                      <span>{getStatusLabel(status.status)}</span>
                      <span>{formatPercentage(status.percentage)}</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div 
                        className={`h-2 rounded-full ${getStatusColor(status.status)}`}
                        style={{ width: `${status.percentage}%` }}
                      ></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Production by Product */}
      {stats.by_product.length > 0 && (
        <div className="bg-white rounded-lg shadow">
          <div className="px-6 py-4 border-b border-gray-200">
            <h3 className="text-lg font-medium text-gray-900">الإنتاج حسب المنتج</h3>
          </div>
          
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    المنتج
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    عدد العمليات
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    إجمالي الإنتاج
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    إجمالي التكلفة
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    متوسط تكلفة الوحدة
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    النسبة من الإنتاج
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {stats.by_product.map((product, index) => {
                  const productionPercentage = stats.total_output_qty > 0 ? (product.total_output / stats.total_output_qty) * 100 : 0
                  
                  return (
                    <tr key={product.product_id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <div className={`w-3 h-3 rounded-full ml-3`} 
                               style={{ backgroundColor: `hsl(${(index * 360) / stats.by_product.length}, 70%, 50%)` }}>
                          </div>
                          <div className="text-sm font-medium text-gray-900">
                            {product.product_name}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {product.production_count}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {product.total_output.toFixed(2)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {formatCurrency(product.total_cost)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {formatCurrency(product.avg_cost_per_unit)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        <div className="flex items-center">
                          <div className="flex-1 bg-gray-200 rounded-full h-2 ml-3">
                            <div 
                              className="bg-blue-600 h-2 rounded-full"
                              style={{ width: `${productionPercentage}%` }}
                            ></div>
                          </div>
                          <span className="text-xs font-medium">
                            {formatPercentage(productionPercentage)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Key Insights */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-medium text-gray-900 mb-4">رؤى مهمة</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-3">الأداء العام</h4>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">معدل إكمال العمليات:</span>
                <span className="font-medium text-gray-900">
                  {stats.total_productions > 0 ? formatPercentage((stats.completed_productions / stats.total_productions) * 100) : '0%'}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">معدل الإلغاء:</span>
                <span className="font-medium text-gray-900">
                  {stats.total_productions > 0 ? formatPercentage((stats.cancelled_productions / stats.total_productions) * 100) : '0%'}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">متوسط الإنتاج لكل عملية:</span>
                <span className="font-medium text-gray-900">
                  {stats.completed_productions > 0 ? (stats.total_output_qty / stats.completed_productions).toFixed(2) : '0'}
                </span>
              </div>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-3">التكاليف</h4>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">متوسط تكلفة العملية:</span>
                <span className="font-medium text-gray-900">
                  {stats.completed_productions > 0 ? formatCurrency(stats.total_cost / stats.completed_productions) : formatCurrency(0)}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">أعلى منتج تكلفة:</span>
                <span className="font-medium text-gray-900">
                  {stats.by_product.length > 0 ? 
                    stats.by_product.reduce((max, product) => 
                      product.avg_cost_per_unit > max.avg_cost_per_unit ? product : max
                    ).product_name : 'لا يوجد'
                  }
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">أقل منتج تكلفة:</span>
                <span className="font-medium text-gray-900">
                  {stats.by_product.length > 0 ? 
                    stats.by_product.reduce((min, product) => 
                      product.avg_cost_per_unit < min.avg_cost_per_unit ? product : min
                    ).product_name : 'لا يوجد'
                  }
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}