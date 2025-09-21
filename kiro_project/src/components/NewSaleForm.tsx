'use client'

import { useState, useEffect } from 'react'
import { Customer, Product } from '@/types'

interface SaleItem {
  product_id: string
  product_name: string
  qty: number
  unit_price: number
  available_stock: number
}

interface NewSaleFormProps {
  institutionId: string
  customers: Customer[]
  products: Product[]
  onSubmit: (saleData: any) => Promise<void>
  onCancel: () => void
  loading?: boolean
}

export default function NewSaleForm({
  institutionId,
  customers,
  products,
  onSubmit,
  onCancel,
  loading = false
}: NewSaleFormProps) {
  const [formData, setFormData] = useState({
    customer_id: '',
    customer_name: '',
    date: new Date().toISOString().split('T')[0],
    is_cash_sale: true
  })
  
  const [items, setItems] = useState<SaleItem[]>([])
  const [availableStock, setAvailableStock] = useState<Record<string, number>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    fetchInventoryStock()
  }, [institutionId])

  const fetchInventoryStock = async () => {
    try {
      const response = await fetch(`/api/inventory?institution_id=${institutionId}`)
      const data = await response.json()
      
      if (data.success) {
        const stockMap: Record<string, number> = {}
        data.data.forEach((batch: any) => {
          if (!stockMap[batch.product_id]) {
            stockMap[batch.product_id] = 0
          }
          stockMap[batch.product_id] += batch.qty_on_hand
        })
        setAvailableStock(stockMap)
      }
    } catch (error) {
      console.error('Error fetching inventory:', error)
    }
  }

  const handleCustomerChange = (customerId: string) => {
    const customer = customers.find(c => c.id === customerId)
    setFormData({
      ...formData,
      customer_id: customerId,
      customer_name: customer?.name || '',
      is_cash_sale: !customerId
    })
  }

  const addItem = () => {
    setItems([...items, {
      product_id: '',
      product_name: '',
      qty: 1,
      unit_price: 0,
      available_stock: 0
    }])
  }

  const removeItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index))
  }

  const updateItem = (index: number, field: keyof SaleItem, value: any) => {
    const newItems = [...items]
    newItems[index] = { ...newItems[index], [field]: value }
    
    if (field === 'product_id') {
      const product = products.find(p => p.id === value)
      if (product) {
        newItems[index].product_name = product.name
        newItems[index].unit_price = product.price_per_unit
        newItems[index].available_stock = availableStock[value] || 0
      }
    }
    
    setItems(newItems)
  }

  const validateForm = () => {
    const newErrors: Record<string, string> = {}

    if (!formData.date) {
      newErrors.date = 'التاريخ مطلوب'
    }

    if (items.length === 0) {
      newErrors.items = 'يجب إضافة منتج واحد على الأقل'
    }

    items.forEach((item, index) => {
      if (!item.product_id) {
        newErrors[`item_${index}_product`] = 'المنتج مطلوب'
      }
      if (item.qty <= 0) {
        newErrors[`item_${index}_qty`] = 'الكمية يجب أن تكون أكبر من صفر'
      }
      if (item.unit_price <= 0) {
        newErrors[`item_${index}_price`] = 'السعر يجب أن يكون أكبر من صفر'
      }
      if (item.qty > item.available_stock) {
        newErrors[`item_${index}_stock`] = `الكمية المتاحة: ${item.available_stock}`
      }
    })

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!validateForm()) {
      return
    }

    setSubmitting(true)
    
    try {
      const saleData = {
        institution_id: institutionId,
        customer_id: formData.is_cash_sale ? undefined : formData.customer_id,
        customer_name: formData.is_cash_sale ? 'عميل نقدي' : formData.customer_name,
        date: formData.date,
        items: items.map(item => ({
          product_id: item.product_id,
          qty: item.qty,
          unit_price: item.unit_price
        }))
      }

      await onSubmit(saleData)
    } catch (error) {
      console.error('Error creating sale:', error)
    } finally {
      setSubmitting(false)
    }
  }

  const calculateTotal = () => {
    return items.reduce((sum, item) => sum + (item.qty * item.unit_price), 0)
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-EG', {
      style: 'currency',
      currency: 'EGP'
    }).format(amount)
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg w-full max-w-4xl mx-4 max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-xl font-semibold text-gray-900">بيعة جديدة</h3>
            <button
              onClick={onCancel}
              className="text-gray-400 hover:text-gray-600"
              disabled={submitting}
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Sale Info */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  التاريخ *
                </label>
                <input
                  type="date"
                  value={formData.date}
                  onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                  className="input-field"
                  required
                />
                {errors.date && <p className="text-red-500 text-sm mt-1">{errors.date}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  نوع البيعة
                </label>
                <div className="flex space-x-4 space-x-reverse">
                  <label className="flex items-center">
                    <input
                      type="radio"
                      checked={formData.is_cash_sale}
                      onChange={() => setFormData({ ...formData, is_cash_sale: true, customer_id: '', customer_name: '' })}
                      className="ml-2"
                    />
                    بيعة نقدية
                  </label>
                  <label className="flex items-center">
                    <input
                      type="radio"
                      checked={!formData.is_cash_sale}
                      onChange={() => setFormData({ ...formData, is_cash_sale: false })}
                      className="ml-2"
                    />
                    بيعة آجلة
                  </label>
                </div>
              </div>
            </div>

            {/* Customer Selection */}
            {!formData.is_cash_sale && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  العميل *
                </label>
                <select
                  value={formData.customer_id}
                  onChange={(e) => handleCustomerChange(e.target.value)}
                  className="input-field"
                  required={!formData.is_cash_sale}
                >
                  <option value="">اختر العميل</option>
                  {customers.map(customer => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name} - الرصيد: {formatCurrency(customer.balance)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Items */}
            <div>
              <div className="flex justify-between items-center mb-4">
                <h4 className="text-lg font-medium text-gray-900">المنتجات</h4>
                <button
                  type="button"
                  onClick={addItem}
                  className="btn-primary"
                >
                  <svg className="w-5 h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  إضافة منتج
                </button>
              </div>

              {errors.items && <p className="text-red-500 text-sm mb-4">{errors.items}</p>}

              <div className="space-y-4">
                {items.map((item, index) => (
                  <div key={index} className="border border-gray-200 rounded-lg p-4">
                    <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                      <div className="md:col-span-2">
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          المنتج *
                        </label>
                        <select
                          value={item.product_id}
                          onChange={(e) => updateItem(index, 'product_id', e.target.value)}
                          className="input-field"
                        >
                          <option value="">اختر المنتج</option>
                          {products.map(product => (
                            <option key={product.id} value={product.id}>
                              {product.name} - {formatCurrency(product.price_per_unit)}/{product.unit}
                            </option>
                          ))}
                        </select>
                        {errors[`item_${index}_product`] && (
                          <p className="text-red-500 text-sm mt-1">{errors[`item_${index}_product`]}</p>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          الكمية *
                        </label>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={item.qty}
                          onChange={(e) => updateItem(index, 'qty', parseFloat(e.target.value) || 0)}
                          className="input-field"
                        />
                        {item.available_stock > 0 && (
                          <p className="text-xs text-gray-500 mt-1">
                            متاح: {item.available_stock}
                          </p>
                        )}
                        {errors[`item_${index}_qty`] && (
                          <p className="text-red-500 text-sm mt-1">{errors[`item_${index}_qty`]}</p>
                        )}
                        {errors[`item_${index}_stock`] && (
                          <p className="text-red-500 text-sm mt-1">{errors[`item_${index}_stock`]}</p>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          سعر الوحدة *
                        </label>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={item.unit_price}
                          onChange={(e) => updateItem(index, 'unit_price', parseFloat(e.target.value) || 0)}
                          className="input-field"
                        />
                        {errors[`item_${index}_price`] && (
                          <p className="text-red-500 text-sm mt-1">{errors[`item_${index}_price`]}</p>
                        )}
                      </div>

                      <div className="flex items-end">
                        <button
                          type="button"
                          onClick={() => removeItem(index)}
                          className="btn-danger w-full"
                        >
                          حذف
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 text-left">
                      <span className="text-lg font-semibold">
                        الإجمالي: {formatCurrency(item.qty * item.unit_price)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Total */}
            {items.length > 0 && (
              <div className="bg-gray-50 rounded-lg p-4">
                <div className="flex justify-between items-center">
                  <span className="text-lg font-medium">إجمالي البيعة:</span>
                  <span className="text-2xl font-bold text-green-600">
                    {formatCurrency(calculateTotal())}
                  </span>
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="flex justify-end space-x-4 space-x-reverse pt-6 border-t">
              <button
                type="button"
                onClick={onCancel}
                className="btn-secondary"
                disabled={submitting}
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="btn-primary"
                disabled={submitting || items.length === 0}
              >
                {submitting ? (
                  <>
                    <div className="loading-spinner w-4 h-4 ml-2"></div>
                    جاري الحفظ...
                  </>
                ) : (
                  'حفظ البيعة'
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}