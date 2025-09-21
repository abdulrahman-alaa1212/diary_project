'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Institution } from '@/types'

export default function HomePage() {
  const [institutions, setInstitutions] = useState<Institution[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchInstitutions()
  }, [])

  const fetchInstitutions = async () => {
    try {
      // Initialize sample data first
      await fetch('/api/init', { method: 'POST' })
      
      const response = await fetch('/api/institutions')
      const data = await response.json()
      
      if (data.success) {
        setInstitutions(data.data)
      } else {
        setError('فشل في تحميل المؤسسات')
      }
    } catch (err) {
      setError('حدث خطأ في الاتصال')
    } finally {
      setLoading(false)
    }
  }

  const getInstitutionTypeLabel = (type: string) => {
    const labels = {
      factory: 'مصنع',
      lab: 'معمل فرز',
      shop: 'محل',
      other: 'أخرى'
    }
    return labels[type as keyof typeof labels] || type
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
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-6">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">
                نظام إدارة مزارع الألبان
              </h1>
              <p className="text-gray-600 mt-1">
                نظام شامل لإدارة المصانع ومعامل الفرز والمحلات
              </p>
            </div>
            <div className="flex items-center space-x-4 space-x-reverse">
              <Link
                href="/institutions/new"
                className="btn-primary"
              >
                إضافة مؤسسة جديدة
              </Link>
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

        {institutions.length === 0 ? (
          <div className="text-center py-12">
            <div className="bg-white rounded-lg shadow-sm p-8 max-w-md mx-auto">
              <div className="text-gray-400 mb-4">
                <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-4m-5 0H3m2 0h3M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                </svg>
              </div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                لا توجد مؤسسات مسجلة
              </h3>
              <p className="text-gray-600 mb-6">
                ابدأ بإضافة مؤسستك الأولى لتتمكن من استخدام النظام
              </p>
              <Link
                href="/institutions/new"
                className="btn-primary"
              >
                إضافة مؤسسة جديدة
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {institutions.map((institution) => (
              <div key={institution.id} className="kpi-card">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">
                      {institution.name}
                    </h3>
                    <div className="flex items-center mb-4">
                      <span className="status-badge bg-blue-100 text-blue-800">
                        {getInstitutionTypeLabel(institution.type)}
                      </span>
                    </div>
                    <p className="text-sm text-gray-600 mb-4">
                      تم الإنشاء: {new Date(institution.created_at).toLocaleDateString('ar-EG')}
                    </p>
                  </div>
                </div>
                
                <div className="flex space-x-3 space-x-reverse">
                  <Link
                    href={`/dashboard/${institution.id}`}
                    className="flex-1 btn-primary text-center"
                  >
                    فتح لوحة التحكم
                  </Link>
                  <Link
                    href={`/institutions/${institution.id}/edit`}
                    className="btn-secondary"
                  >
                    تعديل
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Quick Stats */}
        {institutions.length > 0 && (
          <div className="mt-12">
            <h2 className="text-xl font-semibold text-gray-900 mb-6">إحصائيات سريعة</h2>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <div className="kpi-card text-center">
                <div className="kpi-value text-blue-600">
                  {institutions.length}
                </div>
                <div className="kpi-label">إجمالي المؤسسات</div>
              </div>
              
              <div className="kpi-card text-center">
                <div className="kpi-value text-green-600">
                  {institutions.filter(i => i.type === 'factory').length}
                </div>
                <div className="kpi-label">المصانع</div>
              </div>
              
              <div className="kpi-card text-center">
                <div className="kpi-value text-purple-600">
                  {institutions.filter(i => i.type === 'lab').length}
                </div>
                <div className="kpi-label">معامل الفرز</div>
              </div>
              
              <div className="kpi-card text-center">
                <div className="kpi-value text-orange-600">
                  {institutions.filter(i => i.type === 'shop').length}
                </div>
                <div className="kpi-label">المحلات</div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-gray-200 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="text-center text-gray-600">
            <p>نظام إدارة مزارع الألبان - نسخة 1.0.0</p>
            <p className="text-sm mt-1">
              نظام شامل لإدارة العمليات المحاسبية والمخزنية
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}