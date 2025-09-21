'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

export default function NewInstitutionPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [formData, setFormData] = useState({
    name: '',
    type: 'factory' as 'factory' | 'lab' | 'shop' | 'other',
    location: '',
    capacity: '',
    description: ''
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      const response = await fetch('/api/institutions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: formData.name,
          type: formData.type,
          metadata: {
            location: formData.location,
            capacity: formData.capacity,
            description: formData.description
          }
        }),
      })

      const data = await response.json()

      if (data.success) {
        router.push('/')
      } else {
        setError(data.error?.message || 'حدث خطأ في إنشاء المؤسسة')
      }
    } catch (err) {
      setError('حدث خطأ في الاتصال')
    } finally {
      setLoading(false)
    }
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    })
  }

  const getTypeLabel = (type: string) => {
    const labels = {
      factory: 'مصنع',
      lab: 'معمل فرز',
      shop: 'محل',
      other: 'أخرى'
    }
    return labels[type as keyof typeof labels] || type
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-6">
            <div className="flex items-center space-x-3 space-x-reverse">
              <Link href="/" className="text-gray-500 hover:text-gray-700">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
              </Link>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  إضافة مؤسسة جديدة
                </h1>
                <p className="text-gray-600">
                  أضف مصنع أو معمل فرز أو محل جديد للنظام
                </p>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900">
              بيانات المؤسسة
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-6">
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <p className="text-red-800">{error}</p>
              </div>
            )}

            {/* Institution Name */}
            <div>
              <label className="form-label">
                اسم المؤسسة *
              </label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                className="form-input"
                placeholder="مثال: مصنع اللؤلؤة للجبن"
                required
              />
            </div>

            {/* Institution Type */}
            <div>
              <label className="form-label">
                نوع المؤسسة *
              </label>
              <select
                name="type"
                value={formData.type}
                onChange={handleChange}
                className="form-input"
                required
              >
                <option value="factory">مصنع</option>
                <option value="lab">معمل فرز</option>
                <option value="shop">محل</option>
                <option value="other">أخرى</option>
              </select>
            </div>

            {/* Location */}
            <div>
              <label className="form-label">
                الموقع
              </label>
              <input
                type="text"
                name="location"
                value={formData.location}
                onChange={handleChange}
                className="form-input"
                placeholder="مثال: القاهرة - المعادي"
              />
            </div>

            {/* Capacity */}
            <div>
              <label className="form-label">
                الطاقة الإنتاجية
              </label>
              <input
                type="text"
                name="capacity"
                value={formData.capacity}
                onChange={handleChange}
                className="form-input"
                placeholder="مثال: 30 صفيحة جبن يومياً"
              />
            </div>

            {/* Description */}
            <div>
              <label className="form-label">
                وصف المؤسسة
              </label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleChange}
                className="form-input"
                rows={3}
                placeholder="وصف مختصر عن المؤسسة وأنشطتها"
              />
            </div>

            {/* Submit Buttons */}
            <div className="flex space-x-4 space-x-reverse pt-6">
              <button
                type="submit"
                disabled={loading}
                className="btn-primary flex-1"
              >
                {loading ? (
                  <div className="flex items-center justify-center">
                    <div className="loading-spinner ml-2"></div>
                    جاري الحفظ...
                  </div>
                ) : (
                  'حفظ المؤسسة'
                )}
              </button>
              <Link
                href="/"
                className="btn-secondary flex-1 text-center"
              >
                إلغاء
              </Link>
            </div>
          </form>
        </div>

        {/* Help Section */}
        <div className="mt-8 bg-blue-50 border border-blue-200 rounded-lg p-6">
          <h3 className="text-lg font-semibold text-blue-900 mb-4">
            أنواع المؤسسات
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h4 className="font-medium text-blue-800 mb-2">🏭 المصانع</h4>
              <p className="text-blue-700 text-sm">
                مصانع إنتاج الجبن والألبان المختلفة
              </p>
            </div>
            <div>
              <h4 className="font-medium text-blue-800 mb-2">🥛 معامل الفرز</h4>
              <p className="text-blue-700 text-sm">
                معامل فرز اللبن وإنتاج القشطة والزبدة
              </p>
            </div>
            <div>
              <h4 className="font-medium text-blue-800 mb-2">🏪 المحلات</h4>
              <p className="text-blue-700 text-sm">
                محلات بيع المنتجات للعملاء
              </p>
            </div>
            <div>
              <h4 className="font-medium text-blue-800 mb-2">📦 أخرى</h4>
              <p className="text-blue-700 text-sm">
                مخازن أو وحدات أخرى في العمل
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}