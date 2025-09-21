'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Product, Institution } from '@/types'
import { formatCurrency } from '@/lib/utils'

export default function ProductsPage() {
  const params = useParams()
  const institutionId = params.institutionId as string
  
  const [institution, setInstitution] = useState<Institution | null>(null)
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showAddForm, setShowAddForm] = useState(false)
  const [newProduct, setNewProduct] = useState({
    name: '',
    category: 'raw_milk' as Product['category'],
    unit: '',
    price_per_unit: 0
  })

  useEffect(() => {
    if (institutionId) {
      fetchData()
    }
  }, [institutionId])

  const fetchData = async () => {
    try {
      setLoading(true)
      
      // Fetch institution
      const institutionResponse = await fetch(`/api/institutions/${institutionId}`)
      const institutionData = await institutionResponse.json()
      
      if (institutionData.success) {
        setInstitution(institutionData.data)
      }

      // Fetch products
      const productsResponse = await fetch(`/api/products?institution_id=${institutionId}`)
      const productsData = await productsResponse.json()
      
      if (productsData.success) {
        setProducts(productsData.data)
      } else {
        setError('فشل في تحميل المنتجات')
      }
    } catch (err) {
      setError('حدث خطأ في الاتصال')
    } finally {
      setLoading(false)
    }
  }

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault()
    
    try {
      const response = await fetch('/api/products', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...newProduct,
          institution_id: institutionId
        }),
      })

      const data = await response.json()

      if (data.success) {
        setProducts([...products, data.data])
        setNewProduct({
          name: '',
          category: 'raw_milk',
          unit: '',
          price_per_unit: 0
        })
        setShowAddForm(false)
      } else {
        setError(data.error?.message || 'فشل في إضافة المنتج')
      }
    } catch (err) {
      setError('حدث خطأ في الاتصال')
    }
  }

  const getCategoryLabel = (category: string) => {
    const labels = {
      raw_milk: 'لبن خام',
      cream: 'كريمة',
      butter: 'زبدة',
      cheese: 'جبن',
      byproduct: 'منتجات ثانوية',
      input: 'مواد خام',
      sorted: 'لبن مفروز'
    }
    return labels[category as keyof typeof labels] || category
  }

  const getCategoryColor = (category: string) => {
    const colors = {
      raw_milk: 'bg-blue-100 text-blue-800',
      cream: 'bg-yellow-100 text-yellow-800',
      butter: 'bg-orange-100 text-orange-800',
      cheese: 'bg-green-100 text-green-800',
      byproduct: 'bg-gray-100 text-gray-800',
      input: 'bg-purple-100 text-purple-800',
      sorted: 'bg-indigo-100 text-indigo-800'
    }
    return colors[category as keyof typeof colors] || 'bg-gray-100 text-gray-800'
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

  if (error || !institution) {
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
                  إدارة المنتجات
                </h1>
                <p className="text-gray-600">
                  {institution.name} - إدارة المنتجات والمواد الخام
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-4 space-x-reverse">
              <button
                onClick={() => setShowAddForm(true)}
                className="btn-primary"
              >
                إضافة منتج جديد
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
            <p className="text-red-800">{error}</p>
          </div>
        )}

        {/* Add Product Form */}
        {showAddForm && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-8">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">
                إضافة منتج جديد
              </h3>
            </div>
            <form onSubmit={handleAddProduct} className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="form-label">اسم المنتج</label>
                  <input
                    type="text"
                    value={newProduct.name}
                    onChange={(e) => setNewProduct({...newProduct, name: e.target.value})}
                    className="form-input"
                    placeholder="مثال: لبن خام جاموسي"
                    required
                  />
                </div>
                <div>
                  <label className="form-label">الفئة</label>
                  <select
                    value={newProduct.category}
                    onChange={(e) => setNewProduct({...newProduct, category: e.target.value as Product['category']})}
                    className="form-input"
                    required
                  >
                    <option value="raw_milk">لبن خام</option>
                    <option value="cream">كريمة</option>
                    <option value="butter">زبدة</option>
                    <option value="cheese">جبن</option>
                    <option value="byproduct">منتجات ثانوية</option>
                    <option value="input">مواد خام</option>
                    <option value="sorted">لبن مفروز</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">الوحدة</label>
                  <input
                    type="text"
                    value={newProduct.unit}
                    onChange={(e) => setNewProduct({...newProduct, unit: e.target.value})}
                    className="form-input"
                    placeholder="لتر، كيلو، صفيحة"
                    required
                  />
                </div>
                <div>
                  <label className="form-label">السعر المرجعي</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newProduct.price_per_unit}
                    onChange={(e) => setNewProduct({...newProduct, price_per_unit: parseFloat(e.target.value) || 0})}
                    className="form-input"
                    placeholder="0.00"
                    required
                  />
                </div>
              </div>
              <div className="flex space-x-4 space-x-reverse mt-6">
                <button type="submit" className="btn-primary">
                  حفظ المنتج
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

        {/* Products List */}
        {products.length === 0 ? (
          <div className="text-center py-12">
            <div className="bg-white rounded-lg shadow-sm p-8 max-w-md mx-auto">
              <div className="text-gray-400 mb-4">
                <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                </svg>
              </div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                لا توجد منتجات مسجلة
              </h3>
              <p className="text-gray-600 mb-6">
                ابدأ بإضافة المنتجات والمواد الخام للمؤسسة
              </p>
              <button
                onClick={() => setShowAddForm(true)}
                className="btn-primary"
              >
                إضافة منتج جديد
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">
                قائمة المنتجات ({products.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="table">
                <thead className="table-header">
                  <tr>
                    <th className="table-header-cell">اسم المنتج</th>
                    <th className="table-header-cell">الفئة</th>
                    <th className="table-header-cell">الوحدة</th>
                    <th className="table-header-cell">السعر المرجعي</th>
                    <th className="table-header-cell">تاريخ الإضافة</th>
                    <th className="table-header-cell">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="table-body">
                  {products.map((product) => (
                    <tr key={product.id} className="table-row">
                      <td className="table-cell">
                        <div className="font-medium text-gray-900">
                          {product.name}
                        </div>
                        {product.sku && (
                          <div className="text-sm text-gray-500">
                            كود: {product.sku}
                          </div>
                        )}
                      </td>
                      <td className="table-cell">
                        <span className={`status-badge ${getCategoryColor(product.category)}`}>
                          {getCategoryLabel(product.category)}
                        </span>
                      </td>
                      <td className="table-cell">{product.unit}</td>
                      <td className="table-cell">
                        {formatCurrency(product.price_per_unit)}
                      </td>
                      <td className="table-cell">
                        {new Date(product.created_at).toLocaleDateString('ar-EG')}
                      </td>
                      <td className="table-cell">
                        <div className="flex space-x-2 space-x-reverse">
                          <button className="text-blue-600 hover:text-blue-800 text-sm">
                            تعديل
                          </button>
                          <button className="text-red-600 hover:text-red-800 text-sm">
                            حذف
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Statistics */}
        {products.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mt-8">
            <div className="kpi-card text-center">
              <div className="kpi-value text-blue-600">
                {products.length}
              </div>
              <div className="kpi-label">إجمالي المنتجات</div>
            </div>
            
            <div className="kpi-card text-center">
              <div className="kpi-value text-green-600">
                {products.filter(p => p.category === 'raw_milk').length}
              </div>
              <div className="kpi-label">المواد الخام</div>
            </div>
            
            <div className="kpi-card text-center">
              <div className="kpi-value text-purple-600">
                {products.filter(p => ['cheese', 'butter', 'cream'].includes(p.category)).length}
              </div>
              <div className="kpi-label">المنتجات النهائية</div>
            </div>
            
            <div className="kpi-card text-center">
              <div className="kpi-value text-orange-600">
                {formatCurrency(products.reduce((sum, p) => sum + p.price_per_unit, 0) / products.length)}
              </div>
              <div className="kpi-label">متوسط السعر</div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}