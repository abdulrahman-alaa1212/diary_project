'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Institution } from '@/types'
import { formatCurrency, formatDate } from '@/lib/utils'

interface Expense {
  id: string
  institution_id: string
  date: string
  category: string
  description: string
  amount: number
  paid: number
  created_at: string
}

export default function ExpensesPage() {
  const params = useParams()
  const institutionId = params.institutionId as string
  
  const [institution, setInstitution] = useState<Institution | null>(null)
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showAddForm, setShowAddForm] = useState(false)
  const [newExpense, setNewExpense] = useState({
    date: new Date().toISOString().split('T')[0],
    category: '',
    description: '',
    amount: 0,
    paid: 0
  })

  const expenseCategories = [
    'كهرباء',
    'مياه',
    'وقود',
    'صيانة',
    'مواد تنظيف',
    'رواتب',
    'إيجار',
    'تأمينات',
    'مواد خام',
    'نقل وشحن',
    'اتصالات',
    'أخرى'
  ]

  useEffect(() => {
    if (institutionId) {
      fetchData()
    }
  }, [institutionId])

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

      // Fetch expenses
      const expensesResponse = await fetch(`/api/expenses?institution_id=${institutionId}`)
      const expensesData = await expensesResponse.json()
      
      if (expensesData.success) {
        setExpenses(expensesData.data)
      } else {
        setError('فشل في تحميل المصروفات')
      }
    } catch (err) {
      setError('حدث خطأ في الاتصال')
    } finally {
      setLoading(false)
    }
  }

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault()
    
    try {
      const response = await fetch('/api/expenses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...newExpense,
          institution_id: institutionId
        }),
      })

      const data = await response.json()

      if (data.success) {
        setExpenses([data.data, ...expenses])
        setNewExpense({
          date: new Date().toISOString().split('T')[0],
          category: '',
          description: '',
          amount: 0,
          paid: 0
        })
        setShowAddForm(false)
      } else {
        setError(data.error?.message || 'فشل في إضافة المصروف')
      }
    } catch (err) {
      setError('حدث خطأ في الاتصال')
    }
  }

  const getExpensesByCategory = () => {
    const categoryTotals = expenses.reduce((acc, expense) => {
      acc[expense.category] = (acc[expense.category] || 0) + expense.amount
      return acc
    }, {} as Record<string, number>)

    return Object.entries(categoryTotals)
      .map(([category, total]) => ({ category, total }))
      .sort((a, b) => b.total - a.total)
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
                  إدارة المصروفات
                </h1>
                <p className="text-gray-600">
                  {institution.name} - تسجيل ومتابعة المصروفات
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-4 space-x-reverse">
              <button
                onClick={() => setShowAddForm(true)}
                className="btn-primary"
              >
                إضافة مصروف جديد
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

        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <div className="kpi-card text-center">
            <div className="kpi-value text-blue-600">
              {expenses.length}
            </div>
            <div className="kpi-label">إجمالي المصروفات</div>
          </div>
          
          <div className="kpi-card text-center">
            <div className="kpi-value text-red-600">
              {formatCurrency(expenses.reduce((sum, e) => sum + e.amount, 0))}
            </div>
            <div className="kpi-label">إجمالي القيمة</div>
          </div>
          
          <div className="kpi-card text-center">
            <div className="kpi-value text-green-600">
              {formatCurrency(expenses.reduce((sum, e) => sum + e.paid, 0))}
            </div>
            <div className="kpi-label">إجمالي المدفوع</div>
          </div>
          
          <div className="kpi-card text-center">
            <div className="kpi-value text-orange-600">
              {formatCurrency(expenses.reduce((sum, e) => sum + (e.amount - e.paid), 0))}
            </div>
            <div className="kpi-label">إجمالي المستحق</div>
          </div>
        </div>

        {/* Add Expense Form */}
        {showAddForm && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-8">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">
                إضافة مصروف جديد
              </h3>
            </div>
            <form onSubmit={handleAddExpense} className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="form-label">التاريخ</label>
                  <input
                    type="date"
                    value={newExpense.date}
                    onChange={(e) => setNewExpense({...newExpense, date: e.target.value})}
                    className="form-input"
                    required
                  />
                </div>
                <div>
                  <label className="form-label">الفئة</label>
                  <select
                    value={newExpense.category}
                    onChange={(e) => setNewExpense({...newExpense, category: e.target.value})}
                    className="form-input"
                    required
                  >
                    <option value="">اختر الفئة</option>
                    {expenseCategories.map(category => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label">المبلغ</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newExpense.amount}
                    onChange={(e) => setNewExpense({...newExpense, amount: parseFloat(e.target.value) || 0})}
                    className="form-input"
                    placeholder="0.00"
                    required
                  />
                </div>
                <div>
                  <label className="form-label">المدفوع</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newExpense.paid}
                    onChange={(e) => setNewExpense({...newExpense, paid: parseFloat(e.target.value) || 0})}
                    className="form-input"
                    placeholder="0.00"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="form-label">الوصف</label>
                  <input
                    type="text"
                    value={newExpense.description}
                    onChange={(e) => setNewExpense({...newExpense, description: e.target.value})}
                    className="form-input"
                    placeholder="وصف المصروف"
                  />
                </div>
              </div>
              <div className="flex space-x-4 space-x-reverse mt-6">
                <button type="submit" className="btn-primary">
                  حفظ المصروف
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

        {/* Expenses by Category */}
        {expenses.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
            <div className="lg:col-span-2">
              {/* Expenses List */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200">
                <div className="px-6 py-4 border-b border-gray-200">
                  <h3 className="text-lg font-semibold text-gray-900">
                    قائمة المصروفات ({expenses.length})
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="table">
                    <thead className="table-header">
                      <tr>
                        <th className="table-header-cell">التاريخ</th>
                        <th className="table-header-cell">الفئة</th>
                        <th className="table-header-cell">الوصف</th>
                        <th className="table-header-cell">المبلغ</th>
                        <th className="table-header-cell">المدفوع</th>
                        <th className="table-header-cell">المتبقي</th>
                      </tr>
                    </thead>
                    <tbody className="table-body">
                      {expenses.slice(0, 10).map((expense) => (
                        <tr key={expense.id} className="table-row">
                          <td className="table-cell">
                            {formatDate(expense.date)}
                          </td>
                          <td className="table-cell">
                            <span className="status-badge bg-blue-100 text-blue-800">
                              {expense.category}
                            </span>
                          </td>
                          <td className="table-cell">
                            {expense.description || '-'}
                          </td>
                          <td className="table-cell">
                            {formatCurrency(expense.amount)}
                          </td>
                          <td className="table-cell">
                            {formatCurrency(expense.paid)}
                          </td>
                          <td className="table-cell">
                            <span className={expense.amount - expense.paid > 0 ? 'text-red-600' : 'text-green-600'}>
                              {formatCurrency(expense.amount - expense.paid)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div>
              {/* Categories Summary */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200">
                <div className="px-6 py-4 border-b border-gray-200">
                  <h3 className="text-lg font-semibold text-gray-900">
                    المصروفات حسب الفئة
                  </h3>
                </div>
                <div className="p-6">
                  <div className="space-y-4">
                    {getExpensesByCategory().slice(0, 8).map(({ category, total }) => (
                      <div key={category} className="flex justify-between items-center">
                        <span className="text-gray-700">{category}</span>
                        <span className="font-semibold text-gray-900">
                          {formatCurrency(total)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Empty State */}
        {expenses.length === 0 && (
          <div className="text-center py-12">
            <div className="bg-white rounded-lg shadow-sm p-8 max-w-md mx-auto">
              <div className="text-gray-400 mb-4">
                <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
              </div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                لا توجد مصروفات مسجلة
              </h3>
              <p className="text-gray-600 mb-6">
                ابدأ بتسجيل المصروفات اليومية
              </p>
              <button
                onClick={() => setShowAddForm(true)}
                className="btn-primary"
              >
                إضافة مصروف جديد
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}