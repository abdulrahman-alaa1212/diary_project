'use client'

import { useState, useEffect } from 'react'

interface EfficiencyData {
  total_input_cost: number
  total_output_value: number
  efficiency_ratio: number
  waste_percentage: number
  top_efficient_products: Array<{
    product_name: string
    efficiency_ratio: number
    production_count: number
  }>
}

interface ProductionEfficiencyProps {
  institutionId: string
  dateFrom?: string
  dateTo?: string
}

export default function ProductionEfficiency({ institutionId, dateFrom, dateTo }: ProductionEfficiencyProps) {
  const [efficiency, setEfficiency] = useState<EfficiencyData | null>(null)
  const [loading, setLoading] = useState(true)
  const [dateRange, setDateRange] = useState({
    from: dateFrom || '',
    to: dateTo || ''
  })

  useEffect(() => {
    fetchEfficiencyData()
  }, [institutionId, dateRange.from, dateRange.to])

  const fetchEfficiencyData = async () => {
    try {
      setLoading(true)
      
      const params = new URLSearchParams({
        institution_id: institutionId,
        ...(dateRange.from && { date_from: dateRange.from }),
        ...(dateRange.to && { date_to: dateRange.to })
      })

      const response = await fetch(`/api/productions/efficiency?${params}`)
      const data = await response.json()

      if (data.success) {
        setEfficiency(data.data)
      }
    } catch (error) {
      console.error('Error fetching efficiency data:', error)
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

  const formatRatio = (ratio: number) => {
    return `${ratio.toFixed(2)}:1`
  }

  const getEfficiencyColor = (ratio: number) => {
    if (ratio >= 1.5) return 'text-green-600'
    if (ratio >= 1.2) return 'text-yellow-600'
    if (ratio >= 1.0) return 'text-orange-600'
    return 'text-red-600'
  }

  const getEfficiencyBgColor = (ratio: number) => {
    if (ratio >= 1.5) return 'bg-green-100'
    if (ratio >= 1.2) return 'bg-yellow-100'
    if (ratio >= 1.0) return 'bg-orange-100'
    return 'bg-red-100'
  }

  const getEfficiencyLabel = (ratio: number) => {
    if (ratio >= 1.5) return 'ممتاز'
    if (ratio >= 1.2) return 'جيد'
    if (ratio >= 1.0) return 'مقبول'
    return 'ضعيف'
  }

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center justify-center py-8">
          <div className="text-center">
            <div className="loading-spinner mx-auto mb-4"></div>
            <p className="text-gray-600">جاري تحميل بيانات الكفاءة...</p>
          </div>
        </div>
      </div>
    )
  }

  if (!efficiency) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <div className="text-center py-8">
          <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          <h3 className="mt-2 text-sm font-medium text-gray-900">لا توجد بيانات كفاءة</h3>
          <p className="mt-1 text-sm text-gray-500">لا توجد عمليات إنتاج مكتملة لحساب الكفاءة</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Date Range Filter */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-medium text-gray-900 mb-4">فترة التحليل</h3>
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

      {/* Overall Efficiency Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-2 bg-blue-100 rounded-lg">
              <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
              </svg>
            </div>
            <div className="mr-4">
              <p className="text-sm font-medium text-gray-600">تكلفة المدخلات</p>
              <p className="text-2xl font-semibold text-gray-900">
                {formatCurrency(efficiency.total_input_cost)}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-2 bg-green-100 rounded-lg">
              <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
              </svg>
            </div>
            <div className="mr-4">
              <p className="text-sm font-medium text-gray-600">قيمة المخرجات</p>
              <p className="text-2xl font-semibold text-gray-900">
                {formatCurrency(efficiency.total_output_value)}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className={`p-2 rounded-lg ${getEfficiencyBgColor(efficiency.efficiency_ratio)}`}>
              <svg className={`w-6 h-6 ${getEfficiencyColor(efficiency.efficiency_ratio)}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <div className="mr-4">
              <p className="text-sm font-medium text-gray-600">نسبة الكفاءة</p>
              <p className={`text-2xl font-semibold ${getEfficiencyColor(efficiency.efficiency_ratio)}`}>
                {formatRatio(efficiency.efficiency_ratio)}
              </p>
              <p className={`text-xs ${getEfficiencyColor(efficiency.efficiency_ratio)}`}>
                {getEfficiencyLabel(efficiency.efficiency_ratio)}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-2 bg-red-100 rounded-lg">
              <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
              </svg>
            </div>
            <div className="mr-4">
              <p className="text-sm font-medium text-gray-600">نسبة الهدر</p>
              <p className="text-2xl font-semibold text-red-600">
                {formatPercentage(efficiency.waste_percentage)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Efficiency Explanation */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-medium text-gray-900 mb-4">شرح مؤشرات الكفاءة</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-2">نسبة الكفاءة</h4>
            <p className="text-sm text-gray-600 mb-4">
              تُحسب بقسمة قيمة المخرجات على تكلفة المدخلات. النسبة الأعلى من 1 تعني ربحية أكبر.
            </p>
            
            <div className="space-y-2">
              <div className="flex items-center">
                <div className="w-3 h-3 bg-green-500 rounded-full ml-2"></div>
                <span className="text-sm text-gray-600">ممتاز: 1.5 أو أكثر</span>
              </div>
              <div className="flex items-center">
                <div className="w-3 h-3 bg-yellow-500 rounded-full ml-2"></div>
                <span className="text-sm text-gray-600">جيد: 1.2 - 1.49</span>
              </div>
              <div className="flex items-center">
                <div className="w-3 h-3 bg-orange-500 rounded-full ml-2"></div>
                <span className="text-sm text-gray-600">مقبول: 1.0 - 1.19</span>
              </div>
              <div className="flex items-center">
                <div className="w-3 h-3 bg-red-500 rounded-full ml-2"></div>
                <span className="text-sm text-gray-600">ضعيف: أقل من 1.0</span>
              </div>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-2">نسبة الهدر</h4>
            <p className="text-sm text-gray-600 mb-4">
              تُحسب كنسبة مئوية من الفرق بين التكلفة والقيمة. النسبة الأقل تعني كفاءة أكبر.
            </p>

            {/* Efficiency Progress Bar */}
            <div className="mb-4">
              <div className="flex justify-between text-sm text-gray-600 mb-1">
                <span>الكفاءة الحالية</span>
                <span>{formatPercentage((efficiency.efficiency_ratio - 1) * 100)}</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div 
                  className={`h-2 rounded-full ${
                    efficiency.efficiency_ratio >= 1.5 ? 'bg-green-500' :
                    efficiency.efficiency_ratio >= 1.2 ? 'bg-yellow-500' :
                    efficiency.efficiency_ratio >= 1.0 ? 'bg-orange-500' : 'bg-red-500'
                  }`}
                  style={{ width: `${Math.min(100, (efficiency.efficiency_ratio / 2) * 100)}%` }}
                ></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Top Efficient Products */}
      {efficiency.top_efficient_products.length > 0 && (
        <div className="bg-white rounded-lg shadow">
          <div className="px-6 py-4 border-b border-gray-200">
            <h3 className="text-lg font-medium text-gray-900">المنتجات الأكثر كفاءة</h3>
          </div>
          
          <div className="p-6">
            <div className="space-y-4">
              {efficiency.top_efficient_products.map((product, index) => (
                <div key={index} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div className="flex items-center">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-sm ${
                      index === 0 ? 'bg-yellow-500' :
                      index === 1 ? 'bg-gray-400' :
                      index === 2 ? 'bg-orange-600' : 'bg-blue-500'
                    }`}>
                      {index + 1}
                    </div>
                    <div className="mr-4">
                      <h4 className="text-sm font-medium text-gray-900">{product.product_name}</h4>
                      <p className="text-xs text-gray-500">
                        {product.production_count} عملية إنتاج
                      </p>
                    </div>
                  </div>
                  
                  <div className="text-left">
                    <p className={`text-lg font-semibold ${getEfficiencyColor(product.efficiency_ratio)}`}>
                      {formatRatio(product.efficiency_ratio)}
                    </p>
                    <p className={`text-xs ${getEfficiencyColor(product.efficiency_ratio)}`}>
                      {getEfficiencyLabel(product.efficiency_ratio)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Recommendations */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-medium text-gray-900 mb-4">توصيات لتحسين الكفاءة</h3>
        <div className="space-y-3">
          {efficiency.efficiency_ratio < 1.0 && (
            <div className="flex items-start p-3 bg-red-50 rounded-lg">
              <svg className="w-5 h-5 text-red-600 mt-0.5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
              </svg>
              <div>
                <p className="text-sm font-medium text-red-800">كفاءة منخفضة</p>
                <p className="text-sm text-red-700">
                  تكلفة الإنتاج أعلى من قيمة المنتجات. راجع أسعار المواد الخام وأسعار البيع.
                </p>
              </div>
            </div>
          )}
          
          {efficiency.waste_percentage > 20 && (
            <div className="flex items-start p-3 bg-yellow-50 rounded-lg">
              <svg className="w-5 h-5 text-yellow-600 mt-0.5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div>
                <p className="text-sm font-medium text-yellow-800">نسبة هدر عالية</p>
                <p className="text-sm text-yellow-700">
                  نسبة الهدر أعلى من 20%. حاول تحسين عمليات الإنتاج وتقليل الفاقد.
                </p>
              </div>
            </div>
          )}
          
          {efficiency.efficiency_ratio >= 1.5 && (
            <div className="flex items-start p-3 bg-green-50 rounded-lg">
              <svg className="w-5 h-5 text-green-600 mt-0.5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div>
                <p className="text-sm font-medium text-green-800">كفاءة ممتازة</p>
                <p className="text-sm text-green-700">
                  كفاءة الإنتاج ممتازة. حافظ على هذا المستوى وفكر في زيادة الإنتاج.
                </p>
              </div>
            </div>
          )}
          
          <div className="flex items-start p-3 bg-blue-50 rounded-lg">
            <svg className="w-5 h-5 text-blue-600 mt-0.5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div>
              <p className="text-sm font-medium text-blue-800">نصائح عامة</p>
              <ul className="text-sm text-blue-700 mt-1 space-y-1">
                <li>• راقب أسعار المواد الخام بانتظام</li>
                <li>• حسّن من عمليات التخزين لتقليل التلف</li>
                <li>• ادرس إمكانية زيادة أسعار البيع للمنتجات عالية الجودة</li>
                <li>• ركز على المنتجات الأكثر كفاءة في الإنتاج</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}