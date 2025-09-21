'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Institution, Supplier } from '@/types'
import { formatCurrency } from '@/lib/utils'

export default function SuppliersPage() {
  const params = useParams()
  const institutionId = params.institutionId as string
  
  const [institution, setInstitution] = useState<Institution | null>(null)
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showAddForm, setShowAddForm] = useState(false)
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null)
  const [newSupplier, setNewSupplier] = useState({
    name: '',
    phone: '',
    address: '',
    credit_limit: 0
  })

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

      // Fetch suppliers with balances
      const suppliersResponse = await fetch(`/api/suppliers?institution_id=${institutionId}&with_balances=true`)
      const suppliersData = await suppliersResponse.json()
      
      if (suppliersData.success) {
        setSuppliers(suppliersData.data)
      } else {
        setError('فشل في تحميل الموردين')
      }
    } catch (err) {
      setError('حدث خطأ في الاتصال')
    } finally {
      setLoading(false)
    }
  }

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault()
    
    try {
      const response = await fetch('/api/suppliers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...newSupplier,
          institution_id: institutionId,
          contact: {
            phone: newSupplier.phone,
            address: newSupplier.address
          }
        }),
      })

      const data = await response.json()

      if (data.success) {
        setSuppliers([...suppliers, data.data])
        setNewSupplier({
          name: '',
          phone: '',
          address: '',
          credit_limit: 0
        })
        setShowAddForm(false)
      } else {
        setError(data.error?.message || 'فشل في إضافة المورد')
      }
    } catch (err) {
      setError('حدث خطأ في الاتصال')
    }
  }

  const handleEditSupplier = (supplier: Supplier) => {
    setEditingSupplier(supplier)
    setNewSupplier({
      name: supplier.name,
      phone: supplier.contact?.phone || '',
      address: supplier.contact?.address || '',
      credit_limit: supplier.credit_limit
    })
    setShowAddForm(true)
  }

  const handleUpdateSupplier = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!editingSupplier) return

    try {
      const response = await fetch(`/api/suppliers/${editingSupplier.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...newSupplier,
          institution_id: institutionId,
          contact: {
            phone: newSupplier.phone,
            address: newSupplier.address
          }
        }),
      })

      const data = await response.json()

      if (data.success) {
        setSuppliers(suppliers.map(s => s.id === editingSupplier.id ? data.data : s))
        setNewSupplier({
          name: '',
          phone: '',
          address: '',
          credit_limit: 0
        })
        setEditingSupplier(null)
        setShowAddForm(false)
      } else {
        setError(data.error?.message || 'فشل في تحديث المورد')
      }
    } catch (err) {
      setError('حدث خطأ في الاتصال')
    }
  }

  const handleDeleteSupplier = async (supplierId: string) => {
    if (!confirm('هل أنت متأكد من حذف هذا المورد؟')) return

    try {
      const response = await fetch(`/api/suppliers/${supplierId}`, {
        method: 'DELETE'
      })

      const data = await response.json()

      if (data.success) {
        setSuppliers(suppliers.filter(s => s.id !== supplierId))
      } else {
        setError(data.error?.message || 'فشل في حذف المورد')
      }
    } catch (err) {
      setError('حدث خطأ في الاتصال')
    }
  }

  const handleViewStatement = async (supplierId: string) => {
    try {
      const response = await fetch(`/api/suppliers/${supplierId}/statement`)
      const data = await response.json()

      if (data.success) {
        // For now, just log the statement data
        console.log('Supplier Statement:', data.data)
        alert('تم إنشاء كشف الحساب بنجاح - تحقق من وحدة التحكم')
      } else {
        setError(data.error?.message || 'فشل في إنشاء كشف الحساب')
      }
    } catch (err) {
      setError('حدث خطأ في الاتصال')
    }
  }

  const cancelEdit = () => {
    setEditingSupplier(null)
    setNewSupplier({
      name: '',
      phone: '',
      address: '',
      credit_limit: 0
    })
    setShowAddForm(false)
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
                  إدارة الموردين
                </h1>
                <p className="text-gray-600">
                  {institution.name} - إدارة الموردين وحساباتهم
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-4 space-x-reverse">
              <button
                onClick={() => setShowAddForm(true)}
                className="btn-primary"
              >
                إضافة مورد جديد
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

        {/* Add/Edit Supplier Form */}
        {showAddForm && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-8">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">
                {editingSupplier ? 'تعديل المورد' : 'إضافة مورد جديد'}
              </h3>
            </div>
            <form onSubmit={editingSupplier ? handleUpdateSupplier : handleAddSupplier} className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="form-label">اسم المورد</label>
                  <input
                    type="text"
                    value={newSupplier.name}
                    onChange={(e) => setNewSupplier({...newSupplier, name: e.target.value})}
                    className="form-input"
                    placeholder="مثال: مزرعة أبو أحمد"
                    required
                  />
                </div>
                <div>
                  <label className="form-label">رقم الهاتف</label>
                  <input
                    type="tel"
                    value={newSupplier.phone}
                    onChange={(e) => setNewSupplier({...newSupplier, phone: e.target.value})}
                    className="form-input"
                    placeholder="01012345678"
                  />
                </div>
                <div>
                  <label className="form-label">العنوان</label>
                  <input
                    type="text"
                    value={newSupplier.address}
                    onChange={(e) => setNewSupplier({...newSupplier, address: e.target.value})}
                    className="form-input"
                    placeholder="قرية الخصوص، القليوبية"
                  />
                </div>
                <div>
                  <label className="form-label">حد الائتمان</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newSupplier.credit_limit}
                    onChange={(e) => setNewSupplier({...newSupplier, credit_limit: parseFloat(e.target.value) || 0})}
                    className="form-input"
                    placeholder="0.00"
                  />
                </div>
              </div>
              <div className="flex space-x-4 space-x-reverse mt-6">
                <button type="submit" className="btn-primary">
                  {editingSupplier ? 'تحديث المورد' : 'حفظ المورد'}
                </button>
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="btn-secondary"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Suppliers List */}
        {suppliers.length === 0 ? (
          <div className="text-center py-12">
            <div className="bg-white rounded-lg shadow-sm p-8 max-w-md mx-auto">
              <div className="text-gray-400 mb-4">
                <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
              </div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                لا يوجد موردين مسجلين
              </h3>
              <p className="text-gray-600 mb-6">
                ابدأ بإضافة الموردين للمؤسسة
              </p>
              <button
                onClick={() => setShowAddForm(true)}
                className="btn-primary"
              >
                إضافة مورد جديد
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">
                قائمة الموردين ({suppliers.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="table">
                <thead className="table-header">
                  <tr>
                    <th className="table-header-cell">اسم المورد</th>
                    <th className="table-header-cell">رقم الهاتف</th>
                    <th className="table-header-cell">العنوان</th>
                    <th className="table-header-cell">حد الائتمان</th>
                    <th className="table-header-cell">الرصيد الحالي</th>
                    <th className="table-header-cell">تاريخ الإضافة</th>
                    <th className="table-header-cell">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="table-body">
                  {suppliers.map((supplier: any) => (
                    <tr key={supplier.id} className="table-row">
                      <td className="table-cell">
                        <div className="font-medium text-gray-900">
                          {supplier.name}
                        </div>
                      </td>
                      <td className="table-cell">
                        {supplier.contact?.phone || '-'}
                      </td>
                      <td className="table-cell">
                        {supplier.contact?.address || '-'}
                      </td>
                      <td className="table-cell">
                        {formatCurrency(supplier.credit_limit)}
                      </td>
                      <td className="table-cell">
                        <span className={supplier.current_balance > 0 ? 'text-red-600' : 'text-green-600'}>
                          {formatCurrency(supplier.current_balance || supplier.balance)}
                        </span>
                      </td>
                      <td className="table-cell">
                        {new Date(supplier.created_at).toLocaleDateString('ar-EG')}
                      </td>
                      <td className="table-cell">
                        <div className="flex space-x-2 space-x-reverse">
                          <button 
                            onClick={() => handleEditSupplier(supplier)}
                            className="text-blue-600 hover:text-blue-800 text-sm"
                          >
                            تعديل
                          </button>
                          <button 
                            onClick={() => handleViewStatement(supplier.id)}
                            className="text-green-600 hover:text-green-800 text-sm"
                          >
                            كشف حساب
                          </button>
                          <button 
                            onClick={() => handleDeleteSupplier(supplier.id)}
                            className="text-red-600 hover:text-red-800 text-sm"
                          >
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
        {suppliers.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mt-8">
            <div className="kpi-card text-center">
              <div className="kpi-value text-blue-600">
                {suppliers.length}
              </div>
              <div className="kpi-label">إجمالي الموردين</div>
            </div>
            
            <div className="kpi-card text-center">
              <div className="kpi-value text-green-600">
                {formatCurrency(suppliers.reduce((sum, s) => sum + s.credit_limit, 0))}
              </div>
              <div className="kpi-label">إجمالي حدود الائتمان</div>
            </div>
            
            <div className="kpi-card text-center">
              <div className="kpi-value text-red-600">
                {formatCurrency(suppliers.reduce((sum: number, s: any) => sum + Math.max(0, s.current_balance || s.balance), 0))}
              </div>
              <div className="kpi-label">إجمالي المستحقات</div>
            </div>
            
            <div className="kpi-card text-center">
              <div className="kpi-value text-orange-600">
                {suppliers.filter((s: any) => (s.current_balance || s.balance) > 0).length}
              </div>
              <div className="kpi-label">موردين لهم مستحقات</div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}