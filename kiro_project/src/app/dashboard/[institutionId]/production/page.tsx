'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import DashboardLayout from '@/components/DashboardLayout'
import ProductionCostAnalysis from '@/components/ProductionCostAnalysis'
import ProductionEfficiency from '@/components/ProductionEfficiency'
import ProductionStatistics from '@/components/ProductionStatistics'
import { Production, Product, CreateProductionRequest, ProductionInput } from '@/types'

interface ProductionWithDetails extends Production {
  product_name: string
  input_products: string[]
}

interface ProductionStats {
  total_productions: number
  completed_productions: number
  cancelled_productions: number
  total_output_qty: number
  total_cost: number
  avg_cost_per_unit: number
}

type TabType = 'overview' | 'cost-analysis' | 'efficiency' | 'statistics'

export default function ProductionPage() {
  const params = useParams()
  const institutionId = params.institutionId as string

  const [activeTab, setActiveTab] = useState<TabType>('overview')
  const [productions, setProductions] = useState<ProductionWithDetails[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [stats, setStats] = useState<ProductionStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [selectedProduction, setSelectedProduction] = useState<ProductionWithDetails | null>(null)
  const [showDetails, setShowDetails] = useState(false)
  
  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [productFilter, setProductFilter] = useState<string>('')
  const [dateFromFilter, setDateFromFilter] = useState<string>('')
  const [dateToFilter, setDateToFilter] = useState<string>('')

  useEffect(() => {
    if (activeTab === 'overview') {
      fetchData()
    }
  }, [institutionId, statusFilter, productFilter, dateFromFilter, dateToFilter, activeTab])

  const fetchData = async () => {
    try {
      setLoading(true)
      
      // Fetch productions with filters
      const params = new URLSearchParams({
        institution_id: institutionId,
        ...(statusFilter && { status: statusFilter }),
        ...(productFilter && { product_id: productFilter }),
        ...(dateFromFilter && { date_from: dateFromFilter }),
        ...(dateToFilter && { date_to: dateToFilter })
      })

      const [productionsRes, productsRes, statsRes] = await Promise.all([
        fetch(`/api/productions?${params}`),
        fetch(`/api/products?institution_id=${institutionId}`),
        fetch(`/api/productions/statistics?institution_id=${institutionId}`)
      ])

      const [productionsData, productsData, statsData] = await Promise.all([
        productionsRes.json(),
        productsRes.json(),
        statsRes.json()
      ])

      if (productionsData.success) {
        setProductions(productionsData.data.productions)
      }

      if (productsData.success) {
        setProducts(productsData.data)
      }

      if (statsData.success) {
        setStats(statsData.data)
      }

    } catch (error) {
      console.error('Error fetching data:', error)
    } finally {
      setLoading(false)
    }
  }

  const getStatusBadge = (status: string) => {
    const statusConfig = {
      planned: { label: 'مخطط', class: 'bg-blue-100 text-blue-800' },
      in_progress: { label: 'قيد التنفيذ', class: 'bg-yellow-100 text-yellow-800' },
      completed: { label: 'مكتمل', class: 'bg-green-100 text-green-800' },
      cancelled: { label: 'ملغي', class: 'bg-red-100 text-red-800' }
    }
    
    const config = statusConfig[status as keyof typeof statusConfig] || { label: status, class: 'bg-gray-100 text-gray-800' }
    
    return (
      <span className={`px-2 py-1 text-xs font-medium rounded-full ${config.class}`}>
        {config.label}
      </span>
    )
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-EG', {
      style: 'currency',
      currency: 'EGP',
      minimumFractionDigits: 2
    }).format(amount)
  }

  const handleExecuteProduction = async (productionId: string) => {
    if (!confirm('هل أنت متأكد من تنفيذ هذا الإنتاج؟ سيتم استهلاك المواد الخام وإنتاج المنتج النهائي.')) {
      return
    }

    try {
      const response = await fetch(`/api/productions/${productionId}/execute`, {
        method: 'POST'
      })

      const data = await response.json()

      if (data.success) {
        alert('تم تنفيذ الإنتاج بنجاح')
        fetchData()
      } else {
        alert(`خطأ في تنفيذ الإنتاج: ${data.error?.message}`)
      }
    } catch (error) {
      console.error('Error executing production:', error)
      alert('حدث خطأ أثناء تنفيذ الإنتاج')
    }
  }

  const handleCancelProduction = async (productionId: string) => {
    const reason = prompt('سبب الإلغاء:')
    if (!reason) return

    try {
      const response = await fetch(`/api/productions/${productionId}?reason=${encodeURIComponent(reason)}`, {
        method: 'DELETE'
      })

      const data = await response.json()

      if (data.success) {
        alert('تم إلغاء الإنتاج بنجاح')
        fetchData()
      } else {
        alert(`خطأ في إلغاء الإنتاج: ${data.error?.message}`)
      }
    } catch (error) {
      console.error('Error cancelling production:', error)
      alert('حدث خطأ أثناء إلغاء الإنتاج')
    }
  }

  const tabs = [
    { id: 'overview', name: 'نظرة عامة', icon: '📊' },
    { id: 'cost-analysis', name: 'تحليل التكاليف', icon: '💰' },
    { id: 'efficiency', name: 'الكفاءة', icon: '⚡' },
    { id: 'statistics', name: 'الإحصائيات', icon: '📈' }
  ]

  if (loading && activeTab === 'overview') {
    return (
      <DashboardLayout
        institutionId={institutionId}
        title="إدارة الإنتاج"
        subtitle="إدارة عمليات الإنتاج والتصنيع"
      >
        <div className="flex items-center justify-center py-12">
          <div className="text-center">
            <div className="loading-spinner mx-auto mb-4"></div>
            <p className="text-gray-600">جاري تحميل بيانات الإنتاج...</p>
          </div>
        </div>
      </DashboardLayout>
    )
  }

  return (
    <DashboardLayout
      institutionId={institutionId}
      title="إدارة الإنتاج"
      subtitle="إدارة عمليات الإنتاج والتصنيع"
      actions={
        activeTab === 'overview' && (
          <button
            onClick={() => setShowCreateForm(true)}
            className="btn-primary"
          >
            <svg className="w-5 h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            إنتاج جديد
          </button>
        )
      }
    >
      {/* Tabs Navigation */}
      <div className="mb-8">
        <div className="border-b border-gray-200">
          <nav className="-mb-px flex space-x-8 space-x-reverse">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as TabType)}
                className={`
                  py-2 px-1 border-b-2 font-medium text-sm whitespace-nowrap
                  ${activeTab === tab.id
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }
                `}
              >
                <span className="ml-2">{tab.icon}</span>
                {tab.name}
              </button>
            ))}
          </nav>
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div>
      {/* Statistics Cards */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center">
              <div className="p-2 bg-blue-100 rounded-lg">
                <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
              </div>
              <div className="mr-4">
                <p className="text-sm font-medium text-gray-600">إجمالي الإنتاج</p>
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
                <p className="text-sm font-medium text-gray-600">الإنتاج المكتمل</p>
                <p className="text-2xl font-semibold text-gray-900">{stats.completed_productions}</p>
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
                <p className="text-sm font-medium text-gray-600">إجمالي الكمية</p>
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
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-lg shadow mb-6">
        <div className="p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4">تصفية النتائج</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">الحالة</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="form-select"
              >
                <option value="">جميع الحالات</option>
                <option value="planned">مخطط</option>
                <option value="in_progress">قيد التنفيذ</option>
                <option value="completed">مكتمل</option>
                <option value="cancelled">ملغي</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">المنتج</label>
              <select
                value={productFilter}
                onChange={(e) => setProductFilter(e.target.value)}
                className="form-select"
              >
                <option value="">جميع المنتجات</option>
                {products.map(product => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">من تاريخ</label>
              <input
                type="date"
                value={dateFromFilter}
                onChange={(e) => setDateFromFilter(e.target.value)}
                className="form-input"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">إلى تاريخ</label>
              <input
                type="date"
                value={dateToFilter}
                onChange={(e) => setDateToFilter(e.target.value)}
                className="form-input"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Productions Table */}
      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b border-gray-200">
          <h3 className="text-lg font-medium text-gray-900">عمليات الإنتاج</h3>
        </div>
        
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  التاريخ
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  المنتج النهائي
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  المواد الخام
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  الكمية المنتجة
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  التكلفة الإجمالية
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  الحالة
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  الإجراءات
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {productions.map((production) => (
                <tr key={production.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {new Date(production.date).toLocaleDateString('ar-EG')}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {production.product_name}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-900">
                    <div className="max-w-xs">
                      {production.input_products.join(', ')}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {production.output_qty} {production.unit}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {formatCurrency(production.cost_total)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {getStatusBadge(production.status)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    <div className="flex space-x-2 space-x-reverse">
                      <button
                        onClick={() => {
                          setSelectedProduction(production)
                          setShowDetails(true)
                        }}
                        className="text-blue-600 hover:text-blue-900"
                      >
                        عرض
                      </button>
                      
                      {production.status === 'planned' && (
                        <button
                          onClick={() => handleExecuteProduction(production.id)}
                          className="text-green-600 hover:text-green-900"
                        >
                          تنفيذ
                        </button>
                      )}
                      
                      {production.status !== 'cancelled' && (
                        <button
                          onClick={() => handleCancelProduction(production.id)}
                          className="text-red-600 hover:text-red-900"
                        >
                          إلغاء
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          
          {productions.length === 0 && (
            <div className="text-center py-12">
              <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
              <h3 className="mt-2 text-sm font-medium text-gray-900">لا توجد عمليات إنتاج</h3>
              <p className="mt-1 text-sm text-gray-500">ابدأ بإنشاء عملية إنتاج جديدة</p>
            </div>
          )}
        </div>
      </div>

        </div>
      )}

      {activeTab === 'cost-analysis' && (
        <ProductionCostAnalysis institutionId={institutionId} />
      )}

      {activeTab === 'efficiency' && (
        <ProductionEfficiency institutionId={institutionId} />
      )}

      {activeTab === 'statistics' && (
        <ProductionStatistics institutionId={institutionId} />
      )}

      {/* Create Production Modal */}
      {showCreateForm && (
        <CreateProductionModal
          institutionId={institutionId}
          products={products}
          onClose={() => setShowCreateForm(false)}
          onSuccess={() => {
            setShowCreateForm(false)
            fetchData()
          }}
        />
      )}

      {/* Production Details Modal */}
      {showDetails && selectedProduction && (
        <ProductionDetailsModal
          production={selectedProduction}
          onClose={() => {
            setShowDetails(false)
            setSelectedProduction(null)
          }}
        />
      )}
    </DashboardLayout>
  )
}

// Create Production Modal Component
interface CreateProductionModalProps {
  institutionId: string
  products: Product[]
  onClose: () => void
  onSuccess: () => void
}

function CreateProductionModal({ institutionId, products, onClose, onSuccess }: CreateProductionModalProps) {
  const [formData, setFormData] = useState<CreateProductionRequest>({
    institution_id: institutionId,
    date: new Date().toISOString().split('T')[0],
    product_id: '',
    inputs: [],
    output_qty: 0,
    unit: ''
  })
  const [availableStock, setAvailableStock] = useState<Record<string, number>>({})
  const [validation, setValidation] = useState<any>(null)
  const [loading, setLoading] = useState(false)

  const addInput = () => {
    setFormData(prev => ({
      ...prev,
      inputs: [...prev.inputs, { product_id: '', qty: 0 }]
    }))
  }

  const removeInput = (index: number) => {
    setFormData(prev => ({
      ...prev,
      inputs: prev.inputs.filter((_, i) => i !== index)
    }))
  }

  const updateInput = (index: number, field: keyof ProductionInput, value: any) => {
    setFormData(prev => ({
      ...prev,
      inputs: prev.inputs.map((input, i) => 
        i === index ? { ...input, [field]: value } : input
      )
    }))
  }

  const validateInputs = async () => {
    if (formData.inputs.length === 0) return

    try {
      const response = await fetch('/api/productions/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          institution_id: institutionId,
          inputs: formData.inputs
        })
      })

      const data = await response.json()
      if (data.success) {
        setValidation(data.data)
      }
    } catch (error) {
      console.error('Error validating inputs:', error)
    }
  }

  useEffect(() => {
    if (formData.inputs.length > 0) {
      validateInputs()
    }
  }, [formData.inputs])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!formData.product_id || formData.inputs.length === 0 || formData.output_qty <= 0) {
      alert('يرجى ملء جميع الحقول المطلوبة')
      return
    }

    if (validation && !validation.valid) {
      alert('لا توجد كمية كافية من المواد الخام المطلوبة')
      return
    }

    setLoading(true)

    try {
      const response = await fetch('/api/productions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      })

      const data = await response.json()

      if (data.success) {
        alert('تم إنشاء عملية الإنتاج بنجاح')
        onSuccess()
      } else {
        alert(`خطأ في إنشاء عملية الإنتاج: ${data.error?.message}`)
      }
    } catch (error) {
      console.error('Error creating production:', error)
      alert('حدث خطأ أثناء إنشاء عملية الإنتاج')
    } finally {
      setLoading(false)
    }
  }

  const selectedProduct = products.find(p => p.id === formData.product_id)

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full mx-4 max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-medium text-gray-900">إنشاء عملية إنتاج جديدة</h3>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                تاريخ الإنتاج *
              </label>
              <input
                type="date"
                value={formData.date}
                onChange={(e) => setFormData(prev => ({ ...prev, date: e.target.value }))}
                className="form-input"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                المنتج النهائي *
              </label>
              <select
                value={formData.product_id}
                onChange={(e) => {
                  const product = products.find(p => p.id === e.target.value)
                  setFormData(prev => ({ 
                    ...prev, 
                    product_id: e.target.value,
                    unit: product?.unit || ''
                  }))
                }}
                className="form-select"
                required
              >
                <option value="">اختر المنتج</option>
                {products.map(product => (
                  <option key={product.id} value={product.id}>
                    {product.name} ({product.unit})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                الكمية المنتجة *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={formData.output_qty}
                onChange={(e) => setFormData(prev => ({ ...prev, output_qty: parseFloat(e.target.value) || 0 }))}
                className="form-input"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                الوحدة
              </label>
              <input
                type="text"
                value={formData.unit || selectedProduct?.unit || ''}
                onChange={(e) => setFormData(prev => ({ ...prev, unit: e.target.value }))}
                className="form-input"
                placeholder="كيلو، لتر، قطعة..."
              />
            </div>
          </div>

          {/* Production Inputs */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-lg font-medium text-gray-900">المواد الخام المطلوبة</h4>
              <button
                type="button"
                onClick={addInput}
                className="btn-secondary"
              >
                <svg className="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                إضافة مادة خام
              </button>
            </div>

            {formData.inputs.map((input, index) => (
              <div key={index} className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4 p-4 border border-gray-200 rounded-lg">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    المادة الخام
                  </label>
                  <select
                    value={input.product_id}
                    onChange={(e) => updateInput(index, 'product_id', e.target.value)}
                    className="form-select"
                    required
                  >
                    <option value="">اختر المادة الخام</option>
                    {products.map(product => (
                      <option key={product.id} value={product.id}>
                        {product.name} ({product.unit})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    الكمية المطلوبة
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={input.qty}
                    onChange={(e) => updateInput(index, 'qty', parseFloat(e.target.value) || 0)}
                    className="form-input"
                    required
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => removeInput(index)}
                    className="btn-danger w-full"
                  >
                    حذف
                  </button>
                </div>
              </div>
            ))}

            {formData.inputs.length === 0 && (
              <div className="text-center py-8 border-2 border-dashed border-gray-300 rounded-lg">
                <p className="text-gray-500">لم يتم إضافة مواد خام بعد</p>
                <button
                  type="button"
                  onClick={addInput}
                  className="mt-2 btn-secondary"
                >
                  إضافة أول مادة خام
                </button>
              </div>
            )}
          </div>

          {/* Validation Results */}
          {validation && (
            <div className={`mb-6 p-4 rounded-lg ${validation.valid ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'}`}>
              <h5 className={`font-medium mb-2 ${validation.valid ? 'text-green-800' : 'text-red-800'}`}>
                {validation.valid ? 'جميع المواد متوفرة' : 'نقص في المواد الخام'}
              </h5>
              
              {!validation.valid && validation.issues && (
                <ul className="text-sm text-red-700 space-y-1">
                  {validation.issues.map((issue: any, index: number) => (
                    <li key={index}>
                      {issue.product_name}: مطلوب {issue.required}، متوفر {issue.available}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="flex justify-end space-x-4 space-x-reverse">
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={loading || (validation && !validation.valid)}
              className="btn-primary disabled:opacity-50"
            >
              {loading ? 'جاري الإنشاء...' : 'إنشاء عملية الإنتاج'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// Production Details Modal Component
interface ProductionDetailsModalProps {
  production: ProductionWithDetails
  onClose: () => void
}

function ProductionDetailsModal({ production, onClose }: ProductionDetailsModalProps) {
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-EG', {
      style: 'currency',
      currency: 'EGP',
      minimumFractionDigits: 2
    }).format(amount)
  }

  const getStatusBadge = (status: string) => {
    const statusConfig = {
      planned: { label: 'مخطط', class: 'bg-blue-100 text-blue-800' },
      in_progress: { label: 'قيد التنفيذ', class: 'bg-yellow-100 text-yellow-800' },
      completed: { label: 'مكتمل', class: 'bg-green-100 text-green-800' },
      cancelled: { label: 'ملغي', class: 'bg-red-100 text-red-800' }
    }
    
    const config = statusConfig[status as keyof typeof statusConfig] || { label: status, class: 'bg-gray-100 text-gray-800' }
    
    return (
      <span className={`px-3 py-1 text-sm font-medium rounded-full ${config.class}`}>
        {config.label}
      </span>
    )
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full mx-4 max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-medium text-gray-900">تفاصيل عملية الإنتاج</h3>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <div className="p-6">
          {/* Basic Information */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            <div>
              <h4 className="text-lg font-medium text-gray-900 mb-4">المعلومات الأساسية</h4>
              <div className="space-y-3">
                <div>
                  <span className="text-sm font-medium text-gray-500">التاريخ:</span>
                  <p className="text-sm text-gray-900">{new Date(production.date).toLocaleDateString('ar-EG')}</p>
                </div>
                <div>
                  <span className="text-sm font-medium text-gray-500">المنتج النهائي:</span>
                  <p className="text-sm text-gray-900">{production.product_name}</p>
                </div>
                <div>
                  <span className="text-sm font-medium text-gray-500">الكمية المنتجة:</span>
                  <p className="text-sm text-gray-900">{production.output_qty} {production.unit}</p>
                </div>
                <div>
                  <span className="text-sm font-medium text-gray-500">الحالة:</span>
                  <div className="mt-1">{getStatusBadge(production.status)}</div>
                </div>
              </div>
            </div>

            <div>
              <h4 className="text-lg font-medium text-gray-900 mb-4">التكاليف</h4>
              <div className="space-y-3">
                <div>
                  <span className="text-sm font-medium text-gray-500">التكلفة الإجمالية:</span>
                  <p className="text-lg font-semibold text-gray-900">{formatCurrency(production.cost_total)}</p>
                </div>
                <div>
                  <span className="text-sm font-medium text-gray-500">تكلفة الوحدة:</span>
                  <p className="text-sm text-gray-900">
                    {production.output_qty > 0 ? formatCurrency(production.cost_total / production.output_qty) : 'غير محدد'}
                  </p>
                </div>
                <div>
                  <span className="text-sm font-medium text-gray-500">تاريخ الإنشاء:</span>
                  <p className="text-sm text-gray-900">{new Date(production.created_at).toLocaleString('ar-EG')}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Input Materials */}
          <div className="mb-8">
            <h4 className="text-lg font-medium text-gray-900 mb-4">المواد الخام المستخدمة</h4>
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
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {production.input_summary.map((input, index) => (
                    <tr key={index}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {production.input_products[index] || 'غير معروف'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {input.qty}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {input.cost_per_unit ? formatCurrency(input.cost_per_unit) : 'غير محدد'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {input.cost_per_unit ? formatCurrency(input.qty * input.cost_per_unit) : 'غير محدد'}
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
  )
}