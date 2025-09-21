'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import DashboardLayout from '@/components/DashboardLayout'
import InventoryDashboard from '@/components/InventoryDashboard'

interface StockLevel {
  product_id: string
  product_name: string
  category: string
  unit: string
  total_qty: number
  total_value: number
  batch_count: number
}

interface LowStockProduct {
  product_id: string
  product_name: string
  category: string
  current_qty: number
  threshold: number
}

interface ExpiringBatch {
  id: string
  product_name: string
  qty_on_hand: number
  expiry_date: string
  days_to_expiry: number
}

interface InventoryMovement {
  id: string
  product_name: string
  movement_type: 'in' | 'out'
  qty: number
  unit: string
  related_type?: string
  created_at: string
}

export default function InventoryPage() {
  const params = useParams()
  const institutionId = params.institutionId as string

  const [stockLevels, setStockLevels] = useState<StockLevel[]>([])
  const [lowStockProducts, setLowStockProducts] = useState<LowStockProduct[]>([])
  const [expiringBatches, setExpiringBatches] = useState<ExpiringBatch[]>([])
  const [recentMovements, setRecentMovements] = useState<InventoryMovement[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'overview' | 'batches' | 'movements' | 'adjustments'>('overview')
  const [selectedProduct, setSelectedProduct] = useState<string>('')
  const [searchTerm, setSearchTerm] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')

  useEffect(() => {
    fetchInventoryData()
  }, [institutionId])

  const fetchInventoryData = async () => {
    try {
      setLoading(true)
      
      // Fetch stock levels
      const stockResponse = await fetch(`/api/inventory?institution_id=${institutionId}`)
      const stockData = await stockResponse.json()
      
      if (stockData.success) {
        setStockLevels(stockData.data)
      }

      // Fetch analysis data (low stock, expiring batches)
      const analysisResponse = await fetch(`/api/inventory/analysis?institution_id=${institutionId}`)
      const analysisData = await analysisResponse.json()
      
      if (analysisData.success) {
        setLowStockProducts(analysisData.data.low_stock || [])
        setExpiringBatches(analysisData.data.expiring_batches || [])
      }

      // Fetch recent movements
      const movementsResponse = await fetch(`/api/inventory/movements?institution_id=${institutionId}&limit=20`)
      const movementsData = await movementsResponse.json()
      
      if (movementsData.success) {
        setRecentMovements(movementsData.data.movements || [])
      }

    } catch (error) {
      console.error('Error fetching inventory data:', error)
    } finally {
      setLoading(false)
    }
  }

  const filteredStockLevels = stockLevels.filter(item => {
    const matchesSearch = item.product_name.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesCategory = !categoryFilter || item.category === categoryFilter
    return matchesSearch && matchesCategory
  })

  const categories = [...new Set(stockLevels.map(item => item.category))]

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-EG', {
      style: 'currency',
      currency: 'EGP'
    }).format(amount)
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('ar-EG')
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

  const getMovementTypeLabel = (type: string) => {
    return type === 'in' ? 'وارد' : 'صادر'
  }

  const getMovementTypeColor = (type: string) => {
    return type === 'in' ? 'text-green-600' : 'text-red-600'
  }

  if (loading) {
    return (
      <DashboardLayout
        institutionId={institutionId}
        title="إدارة المخزون"
        subtitle="متابعة مستويات المخزون والحركات"
      >
        <div className="flex items-center justify-center py-12">
          <div className="text-center">
            <div className="loading-spinner mx-auto mb-4"></div>
            <p className="text-gray-600">جاري تحميل بيانات المخزون...</p>
          </div>
        </div>
      </DashboardLayout>
    )
  }

  return (
    <DashboardLayout
      institutionId={institutionId}
      title="إدارة المخزون"
      subtitle="متابعة مستويات المخزون والحركات"
      actions={
        <div className="flex items-center space-x-4 space-x-reverse">
          <button
            onClick={() => setActiveTab('adjustments')}
            className="btn-primary"
          >
            تعديل المخزون
          </button>
          <button
            onClick={fetchInventoryData}
            className="btn-secondary"
          >
            تحديث البيانات
          </button>
        </div>
      }
    >
      {/* Alert Cards */}
      {(lowStockProducts.length > 0 || expiringBatches.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          {/* Low Stock Alert */}
          {lowStockProducts.length > 0 && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6">
              <div className="flex items-center mb-4">
                <div className="flex-shrink-0">
                  <svg className="w-6 h-6 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
                  </svg>
                </div>
                <h3 className="mr-3 text-lg font-medium text-yellow-800">
                  تحذير: مخزون منخفض ({lowStockProducts.length} منتج)
                </h3>
              </div>
              <div className="space-y-2">
                {lowStockProducts.slice(0, 3).map((product) => (
                  <div key={product.product_id} className="flex justify-between items-center text-sm">
                    <span className="text-yellow-800">{product.product_name}</span>
                    <span className="text-yellow-600">
                      {product.current_qty} (الحد الأدنى: {product.threshold})
                    </span>
                  </div>
                ))}
                {lowStockProducts.length > 3 && (
                  <p className="text-sm text-yellow-600">
                    و {lowStockProducts.length - 3} منتجات أخرى...
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Expiring Batches Alert */}
          {expiringBatches.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-6">
              <div className="flex items-center mb-4">
                <div className="flex-shrink-0">
                  <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <h3 className="mr-3 text-lg font-medium text-red-800">
                  تحذير: منتجات قاربت على الانتهاء ({expiringBatches.length} دفعة)
                </h3>
              </div>
              <div className="space-y-2">
                {expiringBatches.slice(0, 3).map((batch) => (
                  <div key={batch.id} className="flex justify-between items-center text-sm">
                    <span className="text-red-800">{batch.product_name}</span>
                    <span className="text-red-600">
                      {batch.days_to_expiry} يوم ({formatDate(batch.expiry_date)})
                    </span>
                  </div>
                ))}
                {expiringBatches.length > 3 && (
                  <p className="text-sm text-red-600">
                    و {expiringBatches.length - 3} دفعات أخرى...
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tabs */}
      <div className="mb-6">
        <div className="border-b border-gray-200">
          <nav className="-mb-px flex space-x-8 space-x-reverse">
            {[
              { id: 'overview', label: 'نظرة عامة' },
              { id: 'batches', label: 'الدفعات' },
              { id: 'movements', label: 'حركات المخزون' },
              { id: 'adjustments', label: 'تعديلات المخزون' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  activeTab === tab.id
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Dashboard Overview */}
          <InventoryDashboard institutionId={institutionId} />
          
          {/* Filters */}
          <div className="bg-white p-6 rounded-lg shadow">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  البحث في المنتجات
                </label>
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="ابحث عن منتج..."
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  فلترة حسب الفئة
                </label>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="input-field"
                >
                  <option value="">جميع الفئات</option>
                  {categories.map((category) => (
                    <option key={category} value={category}>
                      {getCategoryLabel(category)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <button
                  onClick={() => {
                    setSearchTerm('')
                    setCategoryFilter('')
                  }}
                  className="btn-secondary w-full"
                >
                  مسح الفلاتر
                </button>
              </div>
            </div>
          </div>

          {/* Stock Levels Table */}
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-medium text-gray-900">
                مستويات المخزون ({filteredStockLevels.length} منتج)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      المنتج
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      الفئة
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      الكمية المتاحة
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      القيمة الإجمالية
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      عدد الدفعات
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      الإجراءات
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredStockLevels.map((item) => (
                    <tr key={item.product_id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">
                          {item.product_name}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                          {getCategoryLabel(item.category)}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {item.total_qty.toLocaleString('ar-EG')} {item.unit}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {formatCurrency(item.total_value)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {item.batch_count}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <button
                          onClick={() => {
                            setSelectedProduct(item.product_id)
                            setActiveTab('batches')
                          }}
                          className="text-blue-600 hover:text-blue-900 ml-4"
                        >
                          عرض الدفعات
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'batches' && (
        <BatchesTab 
          institutionId={institutionId}
          selectedProduct={selectedProduct}
          onProductChange={setSelectedProduct}
          stockLevels={stockLevels}
        />
      )}

      {activeTab === 'movements' && (
        <MovementsTab 
          institutionId={institutionId}
          recentMovements={recentMovements}
          stockLevels={stockLevels}
        />
      )}

      {activeTab === 'adjustments' && (
        <AdjustmentsTab 
          institutionId={institutionId}
          stockLevels={stockLevels}
          onAdjustmentComplete={fetchInventoryData}
        />
      )}
    </DashboardLayout>
  )
}

// Batches Tab Component
interface BatchesTabProps {
  institutionId: string
  selectedProduct: string
  onProductChange: (productId: string) => void
  stockLevels: StockLevel[]
}

function BatchesTab({ institutionId, selectedProduct, onProductChange, stockLevels }: BatchesTabProps) {
  const [batches, setBatches] = useState<any[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (selectedProduct) {
      fetchBatches()
    }
  }, [selectedProduct])

  const fetchBatches = async () => {
    if (!selectedProduct) return
    
    try {
      setLoading(true)
      const response = await fetch(`/api/inventory/batches?institution_id=${institutionId}&product_id=${selectedProduct}`)
      const data = await response.json()
      
      if (data.success) {
        setBatches(data.data.batches || [])
      }
    } catch (error) {
      console.error('Error fetching batches:', error)
    } finally {
      setLoading(false)
    }
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('ar-EG')
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-EG', {
      style: 'currency',
      currency: 'EGP'
    }).format(amount)
  }

  return (
    <div className="space-y-6">
      {/* Product Selection */}
      <div className="bg-white p-6 rounded-lg shadow">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              اختر المنتج لعرض دفعاته
            </label>
            <select
              value={selectedProduct}
              onChange={(e) => onProductChange(e.target.value)}
              className="input-field"
            >
              <option value="">اختر منتج...</option>
              {stockLevels.map((product) => (
                <option key={product.product_id} value={product.product_id}>
                  {product.product_name} ({product.total_qty} {product.unit})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Batches Table */}
      {selectedProduct && (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200">
            <h3 className="text-lg font-medium text-gray-900">
              دفعات المنتج ({batches.length} دفعة)
            </h3>
          </div>
          {loading ? (
            <div className="p-6 text-center">
              <div className="loading-spinner mx-auto mb-4"></div>
              <p className="text-gray-600">جاري تحميل الدفعات...</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      تاريخ الاستلام
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      الكمية المتبقية
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      تكلفة الوحدة
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      القيمة الإجمالية
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      تاريخ الانتهاء
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      المصدر
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {batches.map((batch) => (
                    <tr key={batch.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {formatDate(batch.received_date)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {batch.qty_on_hand.toLocaleString('ar-EG')} {batch.unit}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {formatCurrency(batch.cost_per_unit)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {formatCurrency(batch.qty_on_hand * batch.cost_per_unit)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {batch.expiry_date ? formatDate(batch.expiry_date) : 'غير محدد'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                          {batch.source_type === 'purchase' ? 'مشتريات' : 
                           batch.source_type === 'production' ? 'إنتاج' : 'تعديل'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// Movements Tab Component
interface MovementsTabProps {
  institutionId: string
  recentMovements: InventoryMovement[]
  stockLevels: StockLevel[]
}

function MovementsTab({ institutionId, recentMovements, stockLevels }: MovementsTabProps) {
  const [movements, setMovements] = useState<InventoryMovement[]>(recentMovements)
  const [loading, setLoading] = useState(false)
  const [filters, setFilters] = useState({
    product_id: '',
    movement_type: '',
    date_from: '',
    date_to: ''
  })

  const fetchMovements = async () => {
    try {
      setLoading(true)
      const params = new URLSearchParams({
        institution_id: institutionId,
        limit: '100',
        ...Object.fromEntries(Object.entries(filters).filter(([_, v]) => v))
      })
      
      const response = await fetch(`/api/inventory/movements?${params}`)
      const data = await response.json()
      
      if (data.success) {
        setMovements(data.data.movements || [])
      }
    } catch (error) {
      console.error('Error fetching movements:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchMovements()
  }, [filters])

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const getMovementTypeLabel = (type: string) => {
    return type === 'in' ? 'وارد' : 'صادر'
  }

  const getMovementTypeColor = (type: string) => {
    return type === 'in' ? 'text-green-600' : 'text-red-600'
  }

  const getRelatedTypeLabel = (type?: string) => {
    const labels: Record<string, string> = {
      purchase: 'مشتريات',
      production: 'إنتاج',
      sale: 'مبيعات',
      adjustment: 'تعديل',
      waste: 'تالف',
      transfer: 'نقل'
    }
    return type ? labels[type] || type : '-'
  }

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="bg-white p-6 rounded-lg shadow">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              المنتج
            </label>
            <select
              value={filters.product_id}
              onChange={(e) => setFilters(prev => ({ ...prev, product_id: e.target.value }))}
              className="input-field"
            >
              <option value="">جميع المنتجات</option>
              {stockLevels.map((product) => (
                <option key={product.product_id} value={product.product_id}>
                  {product.product_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              نوع الحركة
            </label>
            <select
              value={filters.movement_type}
              onChange={(e) => setFilters(prev => ({ ...prev, movement_type: e.target.value }))}
              className="input-field"
            >
              <option value="">جميع الحركات</option>
              <option value="in">وارد</option>
              <option value="out">صادر</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              من تاريخ
            </label>
            <input
              type="date"
              value={filters.date_from}
              onChange={(e) => setFilters(prev => ({ ...prev, date_from: e.target.value }))}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              إلى تاريخ
            </label>
            <input
              type="date"
              value={filters.date_to}
              onChange={(e) => setFilters(prev => ({ ...prev, date_to: e.target.value }))}
              className="input-field"
            />
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <button
            onClick={() => setFilters({ product_id: '', movement_type: '', date_from: '', date_to: '' })}
            className="btn-secondary ml-4"
          >
            مسح الفلاتر
          </button>
        </div>
      </div>

      {/* Movements Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200">
          <h3 className="text-lg font-medium text-gray-900">
            حركات المخزون ({movements.length} حركة)
          </h3>
        </div>
        {loading ? (
          <div className="p-6 text-center">
            <div className="loading-spinner mx-auto mb-4"></div>
            <p className="text-gray-600">جاري تحميل الحركات...</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    التاريخ والوقت
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    المنتج
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    نوع الحركة
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    الكمية
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    السبب
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {movements.map((movement) => (
                  <tr key={movement.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {formatDate(movement.created_at)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {movement.product_name}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        movement.movement_type === 'in' 
                          ? 'bg-green-100 text-green-800' 
                          : 'bg-red-100 text-red-800'
                      }`}>
                        {getMovementTypeLabel(movement.movement_type)}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {movement.qty.toLocaleString('ar-EG')} {movement.unit}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {getRelatedTypeLabel(movement.related_type)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

// Adjustments Tab Component
interface AdjustmentsTabProps {
  institutionId: string
  stockLevels: StockLevel[]
  onAdjustmentComplete: () => void
}

function AdjustmentsTab({ institutionId, stockLevels, onAdjustmentComplete }: AdjustmentsTabProps) {
  const [adjustmentForm, setAdjustmentForm] = useState({
    product_id: '',
    qty: '',
    reason: ''
  })
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!adjustmentForm.product_id || !adjustmentForm.qty || !adjustmentForm.reason) {
      setMessage({ type: 'error', text: 'جميع الحقول مطلوبة' })
      return
    }

    try {
      setSubmitting(true)
      setMessage(null)

      const response = await fetch('/api/inventory', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          type: 'adjustment',
          institution_id: institutionId,
          product_id: adjustmentForm.product_id,
          qty: parseFloat(adjustmentForm.qty),
          adjustment_reason: adjustmentForm.reason
        })
      })

      const data = await response.json()

      if (data.success) {
        setMessage({ type: 'success', text: 'تم تعديل المخزون بنجاح' })
        setAdjustmentForm({ product_id: '', qty: '', reason: '' })
        onAdjustmentComplete()
      } else {
        setMessage({ type: 'error', text: data.error?.message || 'حدث خطأ أثناء تعديل المخزون' })
      }
    } catch (error) {
      console.error('Error adjusting inventory:', error)
      setMessage({ type: 'error', text: 'حدث خطأ أثناء تعديل المخزون' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Adjustment Form */}
      <div className="bg-white p-6 rounded-lg shadow">
        <h3 className="text-lg font-medium text-gray-900 mb-6">تعديل المخزون</h3>
        
        {message && (
          <div className={`mb-4 p-4 rounded-md ${
            message.type === 'success' 
              ? 'bg-green-50 border border-green-200 text-green-800' 
              : 'bg-red-50 border border-red-200 text-red-800'
          }`}>
            {message.text}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                المنتج *
              </label>
              <select
                value={adjustmentForm.product_id}
                onChange={(e) => setAdjustmentForm(prev => ({ ...prev, product_id: e.target.value }))}
                className="input-field"
                required
              >
                <option value="">اختر منتج...</option>
                {stockLevels.map((product) => (
                  <option key={product.product_id} value={product.product_id}>
                    {product.product_name} (متاح: {product.total_qty} {product.unit})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                كمية التعديل * (موجب للزيادة، سالب للنقصان)
              </label>
              <input
                type="number"
                step="0.01"
                value={adjustmentForm.qty}
                onChange={(e) => setAdjustmentForm(prev => ({ ...prev, qty: e.target.value }))}
                placeholder="مثال: 10 أو -5"
                className="input-field"
                required
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              سبب التعديل *
            </label>
            <textarea
              value={adjustmentForm.reason}
              onChange={(e) => setAdjustmentForm(prev => ({ ...prev, reason: e.target.value }))}
              placeholder="اذكر سبب التعديل..."
              rows={3}
              className="input-field"
              required
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary"
            >
              {submitting ? 'جاري التعديل...' : 'تعديل المخزون'}
            </button>
          </div>
        </form>
      </div>

      {/* Instructions */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
        <h4 className="text-lg font-medium text-blue-900 mb-4">تعليمات تعديل المخزون</h4>
        <ul className="space-y-2 text-sm text-blue-800">
          <li className="flex items-start">
            <span className="flex-shrink-0 w-2 h-2 bg-blue-600 rounded-full mt-2 ml-3"></span>
            <span>استخدم الأرقام الموجبة لزيادة المخزون (مثل: 10)</span>
          </li>
          <li className="flex items-start">
            <span className="flex-shrink-0 w-2 h-2 bg-blue-600 rounded-full mt-2 ml-3"></span>
            <span>استخدم الأرقام السالبة لتقليل المخزون (مثل: -5)</span>
          </li>
          <li className="flex items-start">
            <span className="flex-shrink-0 w-2 h-2 bg-blue-600 rounded-full mt-2 ml-3"></span>
            <span>اذكر سبب التعديل بوضوح للمراجعة المستقبلية</span>
          </li>
          <li className="flex items-start">
            <span className="flex-shrink-0 w-2 h-2 bg-blue-600 rounded-full mt-2 ml-3"></span>
            <span>سيتم تسجيل جميع التعديلات في سجل المراجعة</span>
          </li>
        </ul>
      </div>
    </div>
  )
}