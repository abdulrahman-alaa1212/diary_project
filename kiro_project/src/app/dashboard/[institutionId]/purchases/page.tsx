'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Institution, Supplier, Product, Purchase, PurchaseItem } from '@/types'
import { formatCurrency, formatDate } from '@/lib/utils'

interface PurchaseWithDetails extends Purchase {
  supplier_name: string
  items_count: number
  items?: Array<PurchaseItem & { product_name: string }>
}

interface PurchaseFilters {
  supplier_id: string
  status: string
  date_from: string
  date_to: string
  search: string
}

export default function PurchasesPage() {
  const params = useParams()
  const institutionId = params.institutionId as string
  
  const [institution, setInstitution] = useState<Institution | null>(null)
  const [purchases, setPurchases] = useState<PurchaseWithDetails[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showAddForm, setShowAddForm] = useState(false)
  const [showDetailModal, setShowDetailModal] = useState(false)
  const [selectedPurchase, setSelectedPurchase] = useState<PurchaseWithDetails | null>(null)
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [paymentAmount, setPaymentAmount] = useState('')
  const [filters, setFilters] = useState<PurchaseFilters>({
    supplier_id: '',
    status: '',
    date_from: '',
    date_to: '',
    search: ''
  })
  const [newPurchase, setNewPurchase] = useState({
    supplier_id: '',
    date: new Date().toISOString().split('T')[0],
    items: [{ product_id: '', qty: 0, unit_price: 0 }]
  })

  useEffect(() => {
    if (institutionId) {
      fetchData()
    }
  }, [institutionId])

  // Auto-apply filters when they change (with debounce for search)
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (institutionId) {
        fetchPurchases()
      }
    }, filters.search ? 500 : 0) // Debounce search by 500ms

    return () => clearTimeout(timeoutId)
  }, [filters, institutionId])

  const fetchData = async () => {
    try {
      setLoading(true)
      
      // Initialize sample data
      await fetch('/api/init', { method: 'POST' })
      
      // Fetch institution
      const institutionResponse = await fetch(`/api/institutions/${institutionId}`)
      const institutionData = await institutionResponse.json()
      
      if (institutionData.success) {
        setInstitution(institutionData.data)
      }

      // Fetch suppliers
      const suppliersResponse = await fetch(`/api/suppliers?institution_id=${institutionId}`)
      const suppliersData = await suppliersResponse.json()
      if (suppliersData.success) {
        setSuppliers(suppliersData.data)
      }

      // Fetch products
      const productsResponse = await fetch(`/api/products?institution_id=${institutionId}`)
      const productsData = await productsResponse.json()
      if (productsData.success) {
        setProducts(productsData.data)
      }

      // Fetch purchases with filters
      await fetchPurchases()
    } catch (err) {
      setError('حدث خطأ في الاتصال')
    } finally {
      setLoading(false)
    }
  }

  const fetchPurchases = async () => {
    try {
      const queryParams = new URLSearchParams({
        institution_id: institutionId,
        ...Object.fromEntries(Object.entries(filters).filter(([_, value]) => value))
      })

      const purchasesResponse = await fetch(`/api/purchases?${queryParams}`)
      const purchasesData = await purchasesResponse.json()
      if (purchasesData.success) {
        setPurchases(purchasesData.data)
      }
    } catch (err) {
      console.error('Error fetching purchases:', err)
    }
  }

  const addPurchaseItem = () => {
    setNewPurchase({
      ...newPurchase,
      items: [...newPurchase.items, { product_id: '', qty: 0, unit_price: 0 }]
    })
  }

  const removePurchaseItem = (index: number) => {
    const items = newPurchase.items.filter((_, i) => i !== index)
    setNewPurchase({ ...newPurchase, items })
  }

  const updatePurchaseItem = (index: number, field: string, value: any) => {
    const items = [...newPurchase.items]
    items[index] = { ...items[index], [field]: value }
    setNewPurchase({ ...newPurchase, items })
  }

  const calculateTotal = () => {
    return newPurchase.items.reduce((sum, item) => sum + (item.qty * item.unit_price), 0)
  }

  const handleAddPurchase = async (e: React.FormEvent) => {
    e.preventDefault()
    
    // Client-side validation
    if (!newPurchase.supplier_id) {
      setError('يرجى اختيار المورد')
      return
    }
    
    if (!newPurchase.date) {
      setError('يرجى تحديد التاريخ')
      return
    }
    
    if (newPurchase.items.length === 0) {
      setError('يرجى إضافة صنف واحد على الأقل')
      return
    }
    
    // Validate items
    for (let i = 0; i < newPurchase.items.length; i++) {
      const item = newPurchase.items[i]
      if (!item.product_id) {
        setError(`يرجى اختيار المنتج للصنف ${i + 1}`)
        return
      }
      if (item.qty <= 0) {
        setError(`يرجى إدخال كمية صحيحة للصنف ${i + 1}`)
        return
      }
      if (item.unit_price < 0) {
        setError(`يرجى إدخال سعر صحيح للصنف ${i + 1}`)
        return
      }
    }
    
    try {
      const response = await fetch('/api/purchases', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...newPurchase,
          institution_id: institutionId
        }),
      })

      const data = await response.json()

      if (data.success) {
        // Refresh data
        await fetchData()
        
        // Reset form
        setNewPurchase({
          supplier_id: '',
          date: new Date().toISOString().split('T')[0],
          items: [{ product_id: '', qty: 0, unit_price: 0 }]
        })
        setShowAddForm(false)
        setError(null)
      } else {
        setError(data.error?.message || 'فشل في إضافة المشترى')
      }
    } catch (err) {
      setError('حدث خطأ في الاتصال')
    }
  }

  const handleViewPurchase = async (purchaseId: string) => {
    try {
      const response = await fetch(`/api/purchases/${purchaseId}`)
      const data = await response.json()
      
      if (data.success) {
        setSelectedPurchase(data.data)
        setShowDetailModal(true)
      } else {
        setError('فشل في تحميل تفاصيل المشترى')
      }
    } catch (err) {
      setError('حدث خطأ في الاتصال')
    }
  }

  const handleMarkReceived = async (purchaseId: string) => {
    try {
      const response = await fetch(`/api/purchases/${purchaseId}/receive`, {
        method: 'POST'
      })
      
      const data = await response.json()
      
      if (data.success) {
        await fetchPurchases()
        if (selectedPurchase?.id === purchaseId) {
          setSelectedPurchase(data.data)
        }
      } else {
        setError(data.error?.message || 'فشل في تسجيل الاستلام')
      }
    } catch (err) {
      setError('حدث خطأ في الاتصال')
    }
  }

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!selectedPurchase || !paymentAmount) return
    
    try {
      const response = await fetch(`/api/purchases/${selectedPurchase.id}/payment`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: parseFloat(paymentAmount)
        }),
      })

      const data = await response.json()

      if (data.success) {
        await fetchPurchases()
        setSelectedPurchase(data.data)
        setPaymentAmount('')
        setShowPaymentModal(false)
      } else {
        setError(data.error?.message || 'فشل في تسجيل الدفع')
      }
    } catch (err) {
      setError('حدث خطأ في الاتصال')
    }
  }

  const handleFilterChange = (key: keyof PurchaseFilters, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }))
  }

  const applyFilters = () => {
    fetchPurchases()
  }

  const clearFilters = () => {
    setFilters({
      supplier_id: '',
      status: '',
      date_from: '',
      date_to: '',
      search: ''
    })
    setTimeout(() => fetchPurchases(), 100)
  }

  const getStatusLabel = (status: string) => {
    const labels = {
      pending: 'في الانتظار',
      received: 'تم الاستلام',
      partially_paid: 'مدفوع جزئياً',
      paid: 'مدفوع بالكامل'
    }
    return labels[status as keyof typeof labels] || status
  }

  const getStatusColor = (status: string) => {
    const colors = {
      pending: 'status-pending',
      received: 'status-received',
      partially_paid: 'bg-orange-100 text-orange-800',
      paid: 'status-paid'
    }
    return colors[status as keyof typeof colors] || 'bg-gray-100 text-gray-800'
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

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-6">
            <div className="flex items-center space-x-3 space-x-reverse">
              <Link href={`/dashboard/${institutionId}`} className="text-gray-500 hover:text-gray-700">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
              </Link>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  إدارة المشتريات
                </h1>
                <p className="text-gray-600">
                  {institution?.name} - تسجيل ومتابعة المشتريات
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-4 space-x-reverse">
              <button
                onClick={() => setShowAddForm(true)}
                className="btn-primary"
              >
                إضافة مشترى جديد
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
            <div className="flex justify-between items-center">
              <p className="text-red-800">{error}</p>
              <button 
                onClick={() => setError(null)}
                className="text-red-600 hover:text-red-800"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* Filters Section */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-8">
          <div className="px-6 py-4 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900">
              البحث والتصفية
            </h3>
          </div>
          <div className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
              <div>
                <label className="form-label">البحث</label>
                <input
                  type="text"
                  value={filters.search}
                  onChange={(e) => handleFilterChange('search', e.target.value)}
                  placeholder="البحث في المشتريات..."
                  className="form-input"
                />
              </div>
              <div>
                <label className="form-label">المورد</label>
                <select
                  value={filters.supplier_id}
                  onChange={(e) => handleFilterChange('supplier_id', e.target.value)}
                  className="form-input"
                >
                  <option value="">جميع الموردين</option>
                  {suppliers.map(supplier => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">الحالة</label>
                <select
                  value={filters.status}
                  onChange={(e) => handleFilterChange('status', e.target.value)}
                  className="form-input"
                >
                  <option value="">جميع الحالات</option>
                  <option value="pending">في الانتظار</option>
                  <option value="received">تم الاستلام</option>
                  <option value="partially_paid">مدفوع جزئياً</option>
                  <option value="paid">مدفوع بالكامل</option>
                </select>
              </div>
              <div>
                <label className="form-label">من تاريخ</label>
                <input
                  type="date"
                  value={filters.date_from}
                  onChange={(e) => handleFilterChange('date_from', e.target.value)}
                  className="form-input"
                />
              </div>
              <div>
                <label className="form-label">إلى تاريخ</label>
                <input
                  type="date"
                  value={filters.date_to}
                  onChange={(e) => handleFilterChange('date_to', e.target.value)}
                  className="form-input"
                />
              </div>
            </div>
            <div className="flex space-x-4 space-x-reverse">
              <button onClick={clearFilters} className="btn-secondary">
                مسح التصفية
              </button>
              <div className="text-sm text-gray-600">
                عدد النتائج: {purchases.length}
              </div>
            </div>
          </div>
        </div>

        {/* Add Purchase Form */}
        {showAddForm && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-8">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">
                إضافة مشترى جديد
              </h3>
            </div>
            <form onSubmit={handleAddPurchase} className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                <div>
                  <label className="form-label">المورد</label>
                  <select
                    value={newPurchase.supplier_id}
                    onChange={(e) => setNewPurchase({...newPurchase, supplier_id: e.target.value})}
                    className="form-input"
                    required
                  >
                    <option value="">اختر المورد</option>
                    {suppliers.map(supplier => (
                      <option key={supplier.id} value={supplier.id}>
                        {supplier.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label">التاريخ</label>
                  <input
                    type="date"
                    value={newPurchase.date}
                    onChange={(e) => setNewPurchase({...newPurchase, date: e.target.value})}
                    className="form-input"
                    required
                  />
                </div>
              </div>

              <div className="mb-6">
                <div className="flex justify-between items-center mb-4">
                  <h4 className="text-md font-medium text-gray-900">الأصناف</h4>
                  <button
                    type="button"
                    onClick={addPurchaseItem}
                    className="btn-secondary text-sm"
                  >
                    إضافة صنف
                  </button>
                </div>
                
                {newPurchase.items.map((item, index) => (
                  <div key={index} className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4 p-4 bg-gray-50 rounded-lg">
                    <div>
                      <label className="form-label">المنتج</label>
                      <select
                        value={item.product_id}
                        onChange={(e) => updatePurchaseItem(index, 'product_id', e.target.value)}
                        className="form-input"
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
                    <div>
                      <label className="form-label">الكمية</label>
                      <input
                        type="number"
                        step="0.01"
                        value={item.qty}
                        onChange={(e) => updatePurchaseItem(index, 'qty', parseFloat(e.target.value) || 0)}
                        className="form-input"
                        placeholder="0"
                        required
                      />
                    </div>
                    <div>
                      <label className="form-label">سعر الوحدة</label>
                      <input
                        type="number"
                        step="0.01"
                        value={item.unit_price}
                        onChange={(e) => updatePurchaseItem(index, 'unit_price', parseFloat(e.target.value) || 0)}
                        className="form-input"
                        placeholder="0.00"
                        required
                      />
                    </div>
                    <div className="flex items-end">
                      <div className="flex-1">
                        <label className="form-label">الإجمالي</label>
                        <div className="form-input bg-gray-100">
                          {(item.qty * item.unit_price).toFixed(2)} جنيه
                        </div>
                      </div>
                      {newPurchase.items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removePurchaseItem(index)}
                          className="mr-2 text-red-600 hover:text-red-800"
                        >
                          حذف
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                
                <div className="text-left mt-4">
                  <div className="text-lg font-semibold">
                    الإجمالي الكلي: {calculateTotal().toFixed(2)} جنيه
                  </div>
                </div>
              </div>

              <div className="flex space-x-4 space-x-reverse">
                <button type="submit" className="btn-primary">
                  حفظ المشترى
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="btn-secondary"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <div className="kpi-card text-center">
            <div className="kpi-value text-blue-600">
              {purchases.length}
            </div>
            <div className="kpi-label">إجمالي المشتريات</div>
          </div>
          
          <div className="kpi-card text-center">
            <div className="kpi-value text-green-600">
              {formatCurrency(purchases.reduce((sum, p) => sum + p.total, 0))}
            </div>
            <div className="kpi-label">إجمالي القيمة</div>
          </div>
          
          <div className="kpi-card text-center">
            <div className="kpi-value text-orange-600">
              {formatCurrency(purchases.reduce((sum, p) => sum + p.paid, 0))}
            </div>
            <div className="kpi-label">إجمالي المدفوع</div>
          </div>
          
          <div className="kpi-card text-center">
            <div className="kpi-value text-red-600">
              {formatCurrency(purchases.reduce((sum, p) => sum + (p.total - p.paid), 0))}
            </div>
            <div className="kpi-label">إجمالي المستحق</div>
          </div>
        </div>

        {/* Purchases List */}
        {purchases.length === 0 ? (
          <div className="text-center py-12">
            <div className="bg-white rounded-lg shadow-sm p-8 max-w-md mx-auto">
              <div className="text-gray-400 mb-4">
                <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                </svg>
              </div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                لا توجد مشتريات مسجلة
              </h3>
              <p className="text-gray-600 mb-6">
                ابدأ بتسجيل المشتريات من الموردين
              </p>
              <button
                onClick={() => setShowAddForm(true)}
                className="btn-primary"
              >
                إضافة مشترى جديد
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">
                قائمة المشتريات ({purchases.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="table">
                <thead className="table-header">
                  <tr>
                    <th className="table-header-cell">التاريخ</th>
                    <th className="table-header-cell">المورد</th>
                    <th className="table-header-cell">عدد الأصناف</th>
                    <th className="table-header-cell">إجمالي القيمة</th>
                    <th className="table-header-cell">المدفوع</th>
                    <th className="table-header-cell">المتبقي</th>
                    <th className="table-header-cell">الحالة</th>
                    <th className="table-header-cell">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="table-body">
                  {purchases.map((purchase) => (
                    <tr key={purchase.id} className="table-row">
                      <td className="table-cell">
                        {formatDate(purchase.date)}
                      </td>
                      <td className="table-cell">
                        <div className="font-medium text-gray-900">
                          {purchase.supplier_name}
                        </div>
                      </td>
                      <td className="table-cell">
                        {purchase.items_count} صنف
                      </td>
                      <td className="table-cell">
                        {formatCurrency(purchase.total)}
                      </td>
                      <td className="table-cell">
                        {formatCurrency(purchase.paid)}
                      </td>
                      <td className="table-cell">
                        <span className={purchase.total - purchase.paid > 0 ? 'text-red-600' : 'text-green-600'}>
                          {formatCurrency(purchase.total - purchase.paid)}
                        </span>
                      </td>
                      <td className="table-cell">
                        <span className={`status-badge ${getStatusColor(purchase.status)}`}>
                          {getStatusLabel(purchase.status)}
                        </span>
                      </td>
                      <td className="table-cell">
                        <div className="flex space-x-2 space-x-reverse">
                          <button 
                            onClick={() => handleViewPurchase(purchase.id)}
                            className="text-blue-600 hover:text-blue-800 text-sm"
                          >
                            عرض
                          </button>
                          {purchase.status === 'pending' && (
                            <button 
                              onClick={() => handleMarkReceived(purchase.id)}
                              className="text-green-600 hover:text-green-800 text-sm"
                            >
                              استلام
                            </button>
                          )}
                          {purchase.total - purchase.paid > 0 && (
                            <button 
                              onClick={() => {
                                setSelectedPurchase(purchase)
                                setShowPaymentModal(true)
                              }}
                              className="text-orange-600 hover:text-orange-800 text-sm"
                            >
                              دفع
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Purchase Detail Modal */}
        {showDetailModal && selectedPurchase && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full mx-4 max-h-[90vh] overflow-y-auto">
              <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
                <h3 className="text-lg font-semibold text-gray-900">
                  تفاصيل المشترى #{selectedPurchase.id.slice(-8)}
                </h3>
                <button
                  onClick={() => setShowDetailModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  ✕
                </button>
              </div>
              
              <div className="p-6">
                {/* Purchase Header Info */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                  <div>
                    <h4 className="text-md font-medium text-gray-900 mb-3">معلومات المشترى</h4>
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span className="text-gray-600">المورد:</span>
                        <span className="font-medium">{selectedPurchase.supplier_name}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">التاريخ:</span>
                        <span>{formatDate(selectedPurchase.date)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">الحالة:</span>
                        <span className={`status-badge ${getStatusColor(selectedPurchase.status)}`}>
                          {getStatusLabel(selectedPurchase.status)}
                        </span>
                      </div>
                    </div>
                  </div>
                  
                  <div>
                    <h4 className="text-md font-medium text-gray-900 mb-3">المعلومات المالية</h4>
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span className="text-gray-600">إجمالي القيمة:</span>
                        <span className="font-medium">{formatCurrency(selectedPurchase.total)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">المدفوع:</span>
                        <span className="text-green-600">{formatCurrency(selectedPurchase.paid)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">المتبقي:</span>
                        <span className="text-red-600">{formatCurrency(selectedPurchase.total - selectedPurchase.paid)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Purchase Items */}
                {selectedPurchase.items && selectedPurchase.items.length > 0 && (
                  <div className="mb-6">
                    <h4 className="text-md font-medium text-gray-900 mb-3">الأصناف المشتراة</h4>
                    <div className="overflow-x-auto">
                      <table className="table">
                        <thead className="table-header">
                          <tr>
                            <th className="table-header-cell">المنتج</th>
                            <th className="table-header-cell">الكمية</th>
                            <th className="table-header-cell">سعر الوحدة</th>
                            <th className="table-header-cell">الإجمالي</th>
                          </tr>
                        </thead>
                        <tbody className="table-body">
                          {selectedPurchase.items.map((item) => (
                            <tr key={item.id} className="table-row">
                              <td className="table-cell">{item.product_name}</td>
                              <td className="table-cell">{item.qty}</td>
                              <td className="table-cell">{formatCurrency(item.unit_price)}</td>
                              <td className="table-cell">{formatCurrency(item.total_price)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Document Display */}
                {selectedPurchase.doc_image_path && (
                  <div className="mb-6">
                    <h4 className="text-md font-medium text-gray-900 mb-3">المستندات المرفقة</h4>
                    <div className="border border-gray-200 rounded-lg p-4">
                      <div className="flex items-center space-x-3 space-x-reverse">
                        <div className="flex-shrink-0">
                          <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                          </svg>
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-medium text-gray-900">مستند المشترى</p>
                          <p className="text-sm text-gray-500">صورة أو مستند مرفق</p>
                        </div>
                        <div className="flex-shrink-0">
                          <button
                            onClick={() => window.open(`/api/media/${selectedPurchase.doc_image_path}`, '_blank')}
                            className="text-blue-600 hover:text-blue-800 text-sm"
                          >
                            عرض
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex space-x-4 space-x-reverse">
                  {selectedPurchase.status === 'pending' && (
                    <button
                      onClick={() => handleMarkReceived(selectedPurchase.id)}
                      className="btn-primary"
                    >
                      تسجيل الاستلام
                    </button>
                  )}
                  {selectedPurchase.total - selectedPurchase.paid > 0 && (
                    <button
                      onClick={() => setShowPaymentModal(true)}
                      className="btn-secondary"
                    >
                      تسجيل دفع
                    </button>
                  )}
                  <button
                    onClick={() => setShowDetailModal(false)}
                    className="btn-secondary"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Payment Modal */}
        {showPaymentModal && selectedPurchase && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
              <div className="px-6 py-4 border-b border-gray-200">
                <h3 className="text-lg font-semibold text-gray-900">
                  تسجيل دفع للمشترى
                </h3>
              </div>
              
              <form onSubmit={handleRecordPayment} className="p-6">
                <div className="mb-4">
                  <div className="text-sm text-gray-600 mb-2">
                    المورد: {selectedPurchase.supplier_name}
                  </div>
                  <div className="text-sm text-gray-600 mb-2">
                    إجمالي المشترى: {formatCurrency(selectedPurchase.total)}
                  </div>
                  <div className="text-sm text-gray-600 mb-4">
                    المتبقي: {formatCurrency(selectedPurchase.total - selectedPurchase.paid)}
                  </div>
                </div>

                <div className="mb-6">
                  <label className="form-label">مبلغ الدفع</label>
                  <input
                    type="number"
                    step="0.01"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    max={selectedPurchase.total - selectedPurchase.paid}
                    className="form-input"
                    placeholder="0.00"
                    required
                  />
                </div>

                <div className="flex space-x-4 space-x-reverse">
                  <button type="submit" className="btn-primary">
                    تسجيل الدفع
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPaymentModal(false)
                      setPaymentAmount('')
                    }}
                    className="btn-secondary"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}