'use client'

import { useState, useEffect } from 'react'

interface CostAnalysis {
  production_id: string
  date: string
  product_name: string
  output_qty: number
  total_cost: number
  cost_per_unit: number
  input_breakdown: Array<{
    product_name: string
    qty: number
    cost_per_unit: number
    total_cost: number
    percentage: number
  }>
}

interface ProductionCostAnalysisProps {
  institutionId: string
  productionId?: string
}

export default function ProductionCostAnalysis({ institutionId, productionId }: ProductionCostAnalysisProps) {
  const [analyses, setAnalyses] = useState<CostAnalysis[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedAnalysis, setSelectedAnalysis] = useState<CostAnalysis | null>(null)
  const [showDetails, setShowDetails] = useState(false)

  useEffect(() => {
    fetchCostAnalysis()
  }, [institutionId, productionId])

  const fetchCostAnalysis = async () => {
    try {
      setLoading(true)
      
      const params = new URLSearchParams({
        institution_id: institutionId,
        ...(productionId && { production_id: productionId })
      })

      const response = await fetch(`/api/productions/cost-analysis?${params}`)
      const data = await response.json()

      if (data.success) {
        setAnalyses(data.data)
      }
    } catch (error) {
      console.error('Error fetching cost analysis:', error)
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

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center justify-center py-8">
          <div className="text-center">
            <div className="loading-spinner mx-auto mb-4"></div>
            <p className="text-gray-600">جاري تحميل تحليل التكاليف...</p>
          </div>
        </div>
      </div>
    )
  }

  if (analyses.length === 0) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <div className="text-center py-8">
          <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          <h3 className="mt-2 text-sm font-medium text-gray-900">لا توجد بيانات تحليل التكاليف</h3>
          <p className="mt-1 text-sm text-gray-500">لا توجد عمليات إنتاج مكتملة لتحليل التكاليف</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-2 bg-blue-100 rounded-lg">
              <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <div className="mr-4">
              <p className="text-sm font-medium text-gray-600">إجمالي العمليات</p>
              <p className="text-2xl font-semibold text-gray-900">{analyses.length}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-2 bg-green-100 rounded-lg">
              <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
              </svg>
            </div>
            <div className="mr-4">
              <p className="text-sm font-medium text-gray-600">إجمالي التكاليف</p>
              <p className="text-2xl font-semibold text-gray-900">
                {formatCurrency(analyses.reduce((sum, analysis) => sum + analysis.total_cost, 0))}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <div className="p-2 bg-purple-100 rounded-lg">
              <svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
              </svg>
            </div>
            <div className="mr-4">
              <p className="text-sm font-medium text-gray-600">متوسط التكلفة</p>
              <p className="text-2xl font-semibold text-gray-900">
                {formatCurrency(analyses.reduce((sum, analysis) => sum + analysis.cost_per_unit, 0) / analyses.length)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Cost Analysis Table */}
      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b border-gray-200">
          <h3 className="text-lg font-medium text-gray-900">تحليل تكاليف الإنتاج</h3>
        </div>
        
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  التاريخ
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  المنتج
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  الكمية المنتجة
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  التكلفة الإجمالية
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  تكلفة الوحدة
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  الإجراءات
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {analyses.map((analysis) => (
                <tr key={analysis.production_id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {new Date(analysis.date).toLocaleDateString('ar-EG')}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {analysis.product_name}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {analysis.output_qty.toFixed(2)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {formatCurrency(analysis.total_cost)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {formatCurrency(analysis.cost_per_unit)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    <button
                      onClick={() => {
                        setSelectedAnalysis(analysis)
                        setShowDetails(true)
                      }}
                      className="text-blue-600 hover:text-blue-900"
                    >
                      عرض التفاصيل
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cost Breakdown Modal */}
      {showDetails && selectedAnalysis && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-medium text-gray-900">
                  تفاصيل تكاليف الإنتاج - {selectedAnalysis.product_name}
                </h3>
                <button
                  onClick={() => {
                    setShowDetails(false)
                    setSelectedAnalysis(null)
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="p-6">
              {/* Production Summary */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                <div className="bg-gray-50 rounded-lg p-4">
                  <h4 className="text-sm font-medium text-gray-500 mb-2">التاريخ</h4>
                  <p className="text-lg font-semibold text-gray-900">
                    {new Date(selectedAnalysis.date).toLocaleDateString('ar-EG')}
                  </p>
                </div>
                <div className="bg-gray-50 rounded-lg p-4">
                  <h4 className="text-sm font-medium text-gray-500 mb-2">الكمية المنتجة</h4>
                  <p className="text-lg font-semibold text-gray-900">
                    {selectedAnalysis.output_qty.toFixed(2)}
                  </p>
                </div>
                <div className="bg-gray-50 rounded-lg p-4">
                  <h4 className="text-sm font-medium text-gray-500 mb-2">تكلفة الوحدة</h4>
                  <p className="text-lg font-semibold text-gray-900">
                    {formatCurrency(selectedAnalysis.cost_per_unit)}
                  </p>
                </div>
              </div>

              {/* Input Cost Breakdown */}
              <div className="mb-8">
                <h4 className="text-lg font-medium text-gray-900 mb-4">تفصيل تكاليف المواد الخام</h4>
                
                {/* Pie Chart Representation */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  <div>
                    <div className="space-y-3">
                      {selectedAnalysis.input_breakdown.map((input, index) => (
                        <div key={index} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                          <div className="flex items-center">
                            <div 
                              className="w-4 h-4 rounded-full ml-3"
                              style={{ 
                                backgroundColor: `hsl(${(index * 360) / selectedAnalysis.input_breakdown.length}, 70%, 50%)` 
                              }}
                            ></div>
                            <div>
                              <p className="text-sm font-medium text-gray-900">{input.product_name}</p>
                              <p className="text-xs text-gray-500">
                                {input.qty} × {formatCurrency(input.cost_per_unit)}
                              </p>
                            </div>
                          </div>
                          <div className="text-left">
                            <p className="text-sm font-semibold text-gray-900">
                              {formatCurrency(input.total_cost)}
                            </p>
                            <p className="text-xs text-gray-500">
                              {formatPercentage(input.percentage)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-center">
                    <div className="text-center">
                      <div className="text-3xl font-bold text-gray-900 mb-2">
                        {formatCurrency(selectedAnalysis.total_cost)}
                      </div>
                      <p className="text-sm text-gray-500">إجمالي التكلفة</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Detailed Table */}
              <div>
                <h4 className="text-lg font-medium text-gray-900 mb-4">جدول تفصيلي</h4>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          المادة الخام
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          الكمية
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          تكلفة الوحدة
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          التكلفة الإجمالية
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          النسبة المئوية
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {selectedAnalysis.input_breakdown.map((input, index) => (
                        <tr key={index}>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                            {input.product_name}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {input.qty.toFixed(2)}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {formatCurrency(input.cost_per_unit)}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {formatCurrency(input.total_cost)}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            <div className="flex items-center">
                              <div className="flex-1 bg-gray-200 rounded-full h-2 ml-3">
                                <div 
                                  className="bg-blue-600 h-2 rounded-full"
                                  style={{ width: `${input.percentage}%` }}
                                ></div>
                              </div>
                              <span className="text-xs font-medium">
                                {formatPercentage(input.percentage)}
                              </span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}