'use client'

import { useState, useEffect } from 'react'
import { Sale, SaleItem, Product } from '@/types'

interface SaleDetailsModalProps {
  saleId: string
  onClose: () => void
  onPayment?: (sale: Sale) => void
  onInvoice?: (sale: Sale) => void
}

export default function SaleDetailsModal({
  saleId,
  onClose,
  onPayment,
  onInvoice
}: SaleDetailsModalProps) {
  const [sale, setSale] = useState<Sale | null>(null)
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    fetchSaleDetails()
  }, [saleId])

  const fetchSaleDetails = async () => {
    try {
      setLoading(true)
      const [saleRes, productsRes] = await Promise.all([
        fetch(`/api/sales/${saleId}`),
        fetch(`/api/products?institution_id=${sale?.institution_id || ''}`)
      ])

      const [saleData, productsData] = await Promise.all([
        saleRes.json(),
        productsRes.json()
      ])

      if (saleData.success) {
        setSale(saleData.data)
        
        // Fetch products for this institution
        if (saleData.data.institution_id) {
          const prodRes = await fetch(`/api/products?institution_id=${saleData.data.institution_id}`)
          const prodData = await prodRes.json()
          if (prodData.success) {
            setProducts(prodData.data)
          }
        }
      } else {
        setError('فشل في تحميل تفاصيل البيعة')
      }
    } catch (error) {
      console.error('Error fetching sale details:', error)
      setError('حدث خطأ أثناء تحميل البيانات')
    } finally {
      setLoading(false)
    }
  }

  const getProductName = (productId: string) => {
    const product = products.find(p => p.id === productId)
    return product?.name || 'منتج غير معروف'
  }

  const getProductUnit = (productId: string) => {
    const product = products.find(p => p.id === productId)
    return product?.unit || 'وحدة'
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-EG', {
      style: 'currency',
      currency: 'EGP'
    }).format(amount)
  }

  const getStatusBadge = (status: string) => {
    const styles = {
      pending: 'bg-yellow-100 text-yellow-800',
      partially_paid: 'bg-blue-100 text-blue-800',
      paid: 'bg-green-100 text-green-800'
    }
    
    const labels = {
      pending: 'معلق',
      partially_paid: 'مدفوع جزئياً',
      paid: 'مدفوع'
    }

    return (
      <span className={`px-3 py-1 text-sm font-medium rounded-full ${styles[status as keyof typeof styles]}`}>
        {labels[status as keyof typeof labels]}
      </span>
    )
  }

  if (loading) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
        <div className="bg-white rounded-lg p-8">
          <div className="text-center">
            <div className="loading-spinner mx-auto mb-4"></div>
            <p className="text-gray-600">جاري تحميل تفاصيل البيعة...</p>
          </div>
        </div>
      </div>
    )
  }

  if (error || !sale) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
        <div className="bg-white rounded-lg p-8 max-w-md mx-4">
          <div className="text-center">
            <div className="text-red-500 mb-4">
              <svg className="w-12 h-12 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <p className="text-gray-600 mb-4">{error || 'البيعة غير موجودة'}</p>
            <button onClick={onClose} className="btn-primary">
              إغلاق
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg w-full max-w-4xl mx-4 max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          {/* Header */}
          <div className="flex justify-between items-start mb-6">
            <div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">
                تفاصيل البيعة #{sale.id.substring(0, 8)}
              </h3>
              <div className="flex items-center space-x-4 space-x-reverse">
                {getStatusBadge(sale.status)}
                <span className="text-sm text-gray-500">
                  {new Date(sale.date).toLocaleDateString('ar-EG')}
                </span>
              </div>
            </div>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Sale Info */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            <div className="bg-gray-50 rounded-lg p-4">
              <h4 className="font-medium text-gray-900 mb-3">معلومات البيعة</h4>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">رقم البيعة:</span>
                  <span className="text-sm font-medium">#{sale.id.substring(0, 8)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">التاريخ:</span>
                  <span className="text-sm font-medium">
                    {new Date(sale.date).toLocaleDateString('ar-EG')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">وقت الإنشاء:</span>
                  <span className="text-sm font-medium">
                    {new Date(sale.created_at).toLocaleString('ar-EG')}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-gray-50 rounded-lg p-4">
              <h4 className="font-medium text-gray-900 mb-3">معلومات العميل</h4>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">اسم العميل:</span>
                  <span className="text-sm font-medium">{sale.customer_name || 'عميل نقدي'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">نوع البيعة:</span>
                  <span className="text-sm font-medium">
                    {sale.customer_id ? 'بيعة آجلة' : 'بيعة نقدية'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Financial Summary */}
          <div className="bg-blue-50 rounded-lg p-6 mb-8">
            <h4 className="font-medium text-blue-900 mb-4">الملخص المالي</h4>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="text-center">
                <p className="text-sm text-blue-700">إجمالي البيعة</p>
                <p className="text-xl font-bold text-blue-900">{formatCurrency(sale.total)}</p>
              </div>
              <div className="text-center">
                <p className="text-sm text-blue-700">المدفوع</p>
                <p className="text-xl font-bold text-green-600">{formatCurrency(sale.paid)}</p>
              </div>
              <div className="text-center">
                <p className="text-sm text-blue-700">المتبقي</p>
                <p className="text-xl font-bold text-red-600">
                  {formatCurrency(sale.total - sale.paid)}
                </p>
              </div>
              <div className="text-center">
                <p className="text-sm text-blue-700">نسبة السداد</p>
                <p className="text-xl font-bold text-blue-900">
                  {Math.round((sale.paid / sale.total) * 100)}%
                </p>
              </div>
            </div>
          </div>

          {/* Sale Items */}
          <div className="mb-8">
            <h4 className="font-medium text-gray-900 mb-4">المنتجات المباعة</h4>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                      المنتج
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                      الكمية
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                      سعر الوحدة
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                      الإجمالي
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {sale.items?.map((item: SaleItem) => (
                    <tr key={item.id}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {getProductName(item.product_id)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {item.qty} {getProductUnit(item.product_id)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {formatCurrency(item.unit_price)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        {formatCurrency(item.total_price)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-gray-50">
                  <tr>
                    <td colSpan={3} className="px-6 py-4 text-sm font-medium text-gray-900 text-right">
                      الإجمالي:
                    </td>
                    <td className="px-6 py-4 text-sm font-bold text-gray-900">
                      {formatCurrency(sale.total)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Actions */}
          <div className="flex justify-end space-x-4 space-x-reverse pt-6 border-t">
            <button
              onClick={onClose}
              className="btn-secondary"
            >
              إغلاق
            </button>
            
            {onInvoice && (
              <button
                onClick={() => onInvoice(sale)}
                className="btn-secondary"
              >
                <svg className="w-5 h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                </svg>
                طباعة فاتورة
              </button>
            )}

            {sale.status !== 'paid' && onPayment && (
              <button
                onClick={() => onPayment(sale)}
                className="btn-primary"
              >
                <svg className="w-5 h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
                </svg>
                تسجيل دفعة
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}