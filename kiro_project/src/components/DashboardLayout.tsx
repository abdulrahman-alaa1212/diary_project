'use client'

import { useState, useEffect } from 'react'
import { Institution } from '@/types'
import Sidebar from './Sidebar'

interface DashboardLayoutProps {
  children: React.ReactNode
  institutionId: string
  title: string
  subtitle?: string
  actions?: React.ReactNode
}

export default function DashboardLayout({ 
  children, 
  institutionId, 
  title, 
  subtitle,
  actions 
}: DashboardLayoutProps) {
  const [institution, setInstitution] = useState<Institution | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchInstitution()
  }, [institutionId])

  const fetchInstitution = async () => {
    try {
      const response = await fetch(`/api/institutions/${institutionId}`)
      const data = await response.json()
      
      if (data.success) {
        setInstitution(data.data)
      }
    } catch (error) {
      console.error('Error fetching institution:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading || !institution) {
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
    <div className="min-h-screen bg-gray-50 flex">
      {/* Sidebar */}
      <Sidebar
        institution={institution}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main Content */}
      <div className="flex-1 lg:mr-64">
        {/* Header */}
        <header className="bg-white shadow-sm">
          <div className="px-4 sm:px-6 lg:px-8">
            <div className="flex justify-between items-center py-6">
              <div className="flex items-center">
                <button
                  onClick={() => setSidebarOpen(true)}
                  className="lg:hidden text-gray-500 hover:text-gray-700 ml-4"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                  </svg>
                </button>
                <div>
                  <h1 className="text-2xl font-bold text-gray-900">
                    {title}
                  </h1>
                  {subtitle && (
                    <p className="text-gray-600">
                      {subtitle}
                    </p>
                  )}
                </div>
              </div>
              {actions && (
                <div className="flex items-center space-x-4 space-x-reverse">
                  {actions}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="px-4 sm:px-6 lg:px-8 py-8">
          {children}
        </main>
      </div>
    </div>
  )
}