'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, useEffect } from 'react'
import { Institution } from '@/types'

interface SidebarProps {
  institution: Institution
  isOpen: boolean
  onClose: () => void
}

interface UserSession {
  userId: string
  username: string
  role: 'admin' | 'accountant' | 'operator' | 'auditor'
  institutionId?: string
}

export default function Sidebar({ institution, isOpen, onClose }: SidebarProps) {
  const pathname = usePathname()
  const institutionId = institution.id
  const [userSession, setUserSession] = useState<UserSession | null>(null)

  useEffect(() => {
    fetchUserSession()
  }, [])

  const fetchUserSession = async () => {
    try {
      const response = await fetch('/api/auth/me')
      const data = await response.json()
      
      if (data.success) {
        setUserSession(data.data)
      }
    } catch (error) {
      console.error('Error fetching user session:', error)
    }
  }

  const getMenuItemsForRole = (role: string) => {
    const baseItems = [
      {
        name: 'لوحة التحكم',
        href: `/dashboard/${institutionId}`,
        icon: '🏠',
        roles: ['admin', 'accountant', 'operator', 'auditor']
      }
    ]

    const allMenuItems = [
      ...baseItems,
      {
        name: 'إدارة المنتجات',
        href: `/dashboard/${institutionId}/products`,
        icon: '📦',
        roles: ['admin', 'accountant', 'operator']
      },
      {
        name: 'إدارة المشتريات',
        href: `/dashboard/${institutionId}/purchases`,
        icon: '🛒',
        roles: ['admin', 'accountant', 'operator']
      },
      {
        name: 'إدارة المخزون',
        href: `/dashboard/${institutionId}/inventory`,
        icon: '📊',
        roles: ['admin', 'accountant', 'operator']
      },
      {
        name: 'إدارة الإنتاج',
        href: `/dashboard/${institutionId}/production`,
        icon: '🏭',
        roles: ['admin', 'accountant', 'operator']
      },
      {
        name: 'إدارة المبيعات',
        href: `/dashboard/${institutionId}/sales`,
        icon: '💰',
        roles: ['admin', 'accountant', 'operator']
      },
      {
        name: 'إدارة الموردين',
        href: `/dashboard/${institutionId}/suppliers`,
        icon: '🚚',
        roles: ['admin', 'accountant', 'operator']
      },
      {
        name: 'إدارة العملاء',
        href: `/dashboard/${institutionId}/customers`,
        icon: '👥',
        roles: ['admin', 'accountant', 'operator']
      },
      {
        name: 'إدارة المصروفات',
        href: `/dashboard/${institutionId}/expenses`,
        icon: '💸',
        roles: ['admin', 'accountant']
      },
      {
        name: 'التقارير المالية',
        href: `/dashboard/${institutionId}/financial`,
        icon: '💼',
        roles: ['admin', 'accountant']
      },
      {
        name: 'التقارير',
        href: `/dashboard/${institutionId}/reports`,
        icon: '📈',
        roles: ['admin', 'accountant', 'operator', 'auditor']
      },
      {
        name: 'سجل المراجعة',
        href: `/dashboard/${institutionId}/audit`,
        icon: '🔍',
        roles: ['admin', 'auditor']
      },
      {
        name: 'إدارة المستخدمين',
        href: `/admin/users`,
        icon: '👤',
        roles: ['admin']
      },
      {
        name: 'الإعدادات',
        href: `/dashboard/${institutionId}/settings`,
        icon: '⚙️',
        roles: ['admin', 'accountant']
      }
    ]

    return allMenuItems.filter(item => item.roles.includes(role))
  }

  const menuItems = userSession ? getMenuItemsForRole(userSession.role) : []

  const getRoleLabel = (role: string) => {
    const labels = {
      admin: 'مدير النظام',
      accountant: 'محاسب',
      operator: 'مشغل',
      auditor: 'مراجع'
    }
    return labels[role as keyof typeof labels] || role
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

  return (
    <>
      {/* Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      {/* Sidebar */}
      <div className={`
        fixed top-0 right-0 h-full w-64 bg-white shadow-lg transform transition-transform duration-300 ease-in-out z-50
        ${isOpen ? 'translate-x-0' : 'translate-x-full'}
        lg:translate-x-0 lg:static lg:shadow-none lg:border-l lg:border-gray-200
      `}>
        {/* Header */}
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                {institution.name}
              </h2>
              <p className="text-sm text-gray-600">
                {getInstitutionTypeLabel(institution.type)}
              </p>
              {userSession && (
                <div className="mt-2">
                  <div className="text-xs text-gray-500">
                    {userSession.username} - {getRoleLabel(userSession.role)}
                  </div>
                </div>
              )}
            </div>
            <button
              onClick={onClose}
              className="lg:hidden text-gray-400 hover:text-gray-600 transition-colors"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Navigation */}
        <nav className="p-4">
          <ul className="space-y-2">
            {menuItems.map((item) => {
              const isActive = pathname === item.href
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onClose}
                    className={`
                      nav-link
                      ${isActive ? 'active' : ''}
                    `}
                  >
                    <span className="text-lg ml-3">{item.icon}</span>
                    {item.name}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>

        {/* Footer */}
        <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-gray-200 bg-gray-50">
          <div className="space-y-2">
            <Link
              href="/"
              className="flex items-center text-sm text-gray-600 hover:text-gray-900 transition-colors"
            >
              <svg className="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
              العودة للرئيسية
            </Link>
            {userSession && (
              <button
                onClick={async () => {
                  try {
                    await fetch('/api/auth/logout', { method: 'POST' })
                    window.location.href = '/login'
                  } catch (error) {
                    console.error('Logout error:', error)
                  }
                }}
                className="flex items-center text-sm text-red-600 hover:text-red-800 transition-colors"
              >
                <svg className="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                تسجيل الخروج
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  )
}