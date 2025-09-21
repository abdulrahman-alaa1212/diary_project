'use client'

import { useState } from 'react'
import { Sale } from '@/types'

interface PaymentFormProps {
  sale: Sale
  onSubmit: (amount: number) => Promise<void>
  onCancel: () => void
  loading?: boolean
}

export default function PaymentForm({
  sale,
  onSubmit,
  onCancel,
  loading = false
}: PaymentFormProps) {
  const [amount, setAmount] = useState<number>(sale.total - sale.paid)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const outstandingAmount = sale.total - sale.paid

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (amount <= 0) {
      setError('مبلغ الدفعة يجب أن يكون أكبر من صفر')
      return
    }

    if (amount > outstandingAmount) {
      setError('مبلغ الدفعة لا يمكن أن يكون أكبر من المبلغ المتبقي')
      return
    }

    setSubmitting(true)
    
    try {
      await onSubmit(amount)
    } catch (error) {
      console.error('Error recording payment:', error)
      setError('حدث خطأ أثناء تسجيل الدفعة')
    } finally {
      setSubmitting(false)
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-EG', {
      style: 'currency',
      currency: 'EGP'
    }).format(amount)
  }

  const getQuickAmountButtons = () => {
    const amounts = []
    
    // Full amount
    if (outstandingAmount > 0) {
      amounts.push(outstandingAmount)
    }
    
    // Half amount
    if (outstandingAmount > 1) {
      amounts.push(Math.round(outstandingAmount / 2))
    }
    
    // Quarter amount
    if (outstandingAmount > 3) {
      amounts.push(Math.round(outstandingAmount / 4))
    }

    return amounts.slice(0, 3)
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg w-full max-w-md mx-4">
        <div className="p-6">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-xl font-semibold text-gray-900">تسجيل دفعة</h3>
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

          {/* Sale Info */}
          <div className="bg-gray-50 rounded-lg p-4 mb-6">
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">رقم البيعة:</span>
                <span className="text-sm font-medium">#{sale.id.substring(0, 8)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">العميل:</span>
                <span className="text-sm font-medium">{sale.customer_name || 'عميل نقدي'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">إجمالي البيعة:</span>
                <span className="text-sm font-medium">{formatCurrency(sale.total)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">المدفوع:</span>
                <span className="text-sm font-medium">{formatCurrency(sale.paid)}</span>
              </div>
              <div className="flex justify-between border-t pt-2">
                <span className="text-sm font-semibold text-gray-900">المتبقي:</span>
                <span className="text-sm font-semibold text-red-600">
                  {formatCurrency(outstandingAmount)}
                </span>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                مبلغ الدفعة *
              </label>
              <input
                type="number"
                min="0.01"
                max={outstandingAmount}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(parseFloat(e.target.value) || 0)}
                className="input-field"
                placeholder="أدخل مبلغ الدفعة"
                required
              />
              {error && <p className="text-red-500 text-sm mt-1">{error}</p>}
            </div>

            {/* Quick Amount Buttons */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                مبالغ سريعة:
              </label>
              <div className="flex space-x-2 space-x-reverse">
                {getQuickAmountButtons().map((quickAmount, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => setAmount(quickAmount)}
                    className="btn-secondary text-sm flex-1"
                  >
                    {formatCurrency(quickAmount)}
                  </button>
                ))}
              </div>
            </div>

            {/* Payment Preview */}
            {amount > 0 && (
              <div className="bg-blue-50 rounded-lg p-4">
                <h4 className="text-sm font-medium text-blue-900 mb-2">معاينة الدفعة:</h4>
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-blue-700">مبلغ الدفعة:</span>
                    <span className="font-medium text-blue-900">{formatCurrency(amount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-blue-700">المتبقي بعد الدفعة:</span>
                    <span className="font-medium text-blue-900">
                      {formatCurrency(outstandingAmount - amount)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-blue-200 pt-1">
                    <span className="text-blue-700">الحالة الجديدة:</span>
                    <span className="font-medium text-blue-900">
                      {outstandingAmount - amount === 0 ? 'مدفوع بالكامل' : 'مدفوع جزئياً'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="flex justify-end space-x-4 space-x-reverse pt-4 border-t">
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
                disabled={submitting || amount <= 0 || amount > outstandingAmount}
              >
                {submitting ? (
                  <>
                    <div className="loading-spinner w-4 h-4 ml-2"></div>
                    جاري التسجيل...
                  </>
                ) : (
                  'تسجيل الدفعة'
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}