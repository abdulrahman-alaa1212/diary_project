import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'نظام إدارة مزارع الألبان',
  description: 'نظام إدارة شامل لمزارع الألبان ومعامل الفرز ومصانع الجبن',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="ar" dir="rtl">
      <body className="font-arabic bg-gray-50 min-h-screen">
        {children}
      </body>
    </html>
  )
}