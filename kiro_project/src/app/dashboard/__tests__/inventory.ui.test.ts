/**
 * @jest-environment jsdom
 */

import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { useParams } from 'next/navigation'
import InventoryPage from '../[institutionId]/inventory/page'

// Mock Next.js navigation
jest.mock('next/navigation', () => ({
  useParams: jest.fn()
}))

// Mock fetch
global.fetch = jest.fn()

// Mock DashboardLayout
jest.mock('@/components/DashboardLayout', () => {
  return function MockDashboardLayout({ children, title }: any) {
    return React.createElement('div', { 'data-testid': 'dashboard-layout' }, 
      React.createElement('h1', null, title),
      children
    )
  }
})

// Mock InventoryDashboard
jest.mock('@/components/InventoryDashboard', () => {
  return function MockInventoryDashboard({ institutionId }: any) {
    return React.createElement('div', { 'data-testid': 'inventory-dashboard' }, `Dashboard for ${institutionId}`)
  }
})

// Import React for createElement
import React from 'react'

const mockStockLevels = [
  {
    product_id: 'prod1',
    product_name: 'لبن خام',
    category: 'raw_milk',
    unit: 'لتر',
    total_qty: 100,
    total_value: 500,
    batch_count: 3
  },
  {
    product_id: 'prod2',
    product_name: 'قشطة',
    category: 'cream',
    unit: 'كيلو',
    total_qty: 5,
    total_value: 150,
    batch_count: 1
  }
]

const mockLowStockProducts = [
  {
    product_id: 'prod2',
    product_name: 'قشطة',
    category: 'cream',
    current_qty: 5,
    threshold: 10
  }
]

const mockExpiringBatches = [
  {
    id: 'batch1',
    product_name: 'لبن خام',
    qty_on_hand: 20,
    expiry_date: '2024-01-15',
    days_to_expiry: 2
  }
]

const mockMovements = [
  {
    id: 'mov1',
    product_name: 'لبن خام',
    movement_type: 'in' as const,
    qty: 50,
    unit: 'لتر',
    related_type: 'purchase',
    created_at: '2024-01-10T10:00:00Z'
  }
]

describe('Inventory Page', () => {
  beforeEach(() => {
    (useParams as jest.Mock).mockReturnValue({ institutionId: 'inst1' })
    
    // Reset fetch mock
    ;(fetch as jest.Mock).mockClear()
  })

  it('renders inventory page with loading state', async () => {
    // Mock pending fetch requests
    ;(fetch as jest.Mock).mockImplementation(() => new Promise(() => {}))

    render(<InventoryPage />)

    expect(screen.getByText('جاري تحميل بيانات المخزون...')).toBeInTheDocument()
  })

  it('renders inventory overview with stock levels', async () => {
    // Mock successful API responses
    ;(fetch as jest.Mock)
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ success: true, data: mockStockLevels })
      })
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ 
          success: true, 
          data: { 
            low_stock: mockLowStockProducts, 
            expiring_batches: mockExpiringBatches 
          } 
        })
      })
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ 
          success: true, 
          data: { movements: mockMovements } 
        })
      })

    render(<InventoryPage />)

    await waitFor(() => {
      expect(screen.getByText('إدارة المخزون')).toBeInTheDocument()
    })

    // Check if stock levels are displayed
    await waitFor(() => {
      expect(screen.getByText('لبن خام')).toBeInTheDocument()
      expect(screen.getByText('قشطة')).toBeInTheDocument()
    })

    // Check if dashboard is rendered
    expect(screen.getByTestId('inventory-dashboard')).toBeInTheDocument()
  })

  it('displays low stock alerts', async () => {
    ;(fetch as jest.Mock)
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ success: true, data: mockStockLevels })
      })
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ 
          success: true, 
          data: { 
            low_stock: mockLowStockProducts, 
            expiring_batches: [] 
          } 
        })
      })
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ 
          success: true, 
          data: { movements: [] } 
        })
      })

    render(<InventoryPage />)

    await waitFor(() => {
      expect(screen.getByText(/تحذير: مخزون منخفض/)).toBeInTheDocument()
      expect(screen.getByText('قشطة')).toBeInTheDocument()
    })
  })

  it('displays expiring batches alerts', async () => {
    ;(fetch as jest.Mock)
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ success: true, data: mockStockLevels })
      })
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ 
          success: true, 
          data: { 
            low_stock: [], 
            expiring_batches: mockExpiringBatches 
          } 
        })
      })
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ 
          success: true, 
          data: { movements: [] } 
        })
      })

    render(<InventoryPage />)

    await waitFor(() => {
      expect(screen.getByText(/تحذير: منتجات قاربت على الانتهاء/)).toBeInTheDocument()
      expect(screen.getByText('لبن خام')).toBeInTheDocument()
    })
  })

  it('switches between tabs correctly', async () => {
    ;(fetch as jest.Mock)
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ success: true, data: mockStockLevels })
      })
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ 
          success: true, 
          data: { low_stock: [], expiring_batches: [] } 
        })
      })
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ 
          success: true, 
          data: { movements: mockMovements } 
        })
      })

    render(<InventoryPage />)

    await waitFor(() => {
      expect(screen.getByText('نظرة عامة')).toBeInTheDocument()
    })

    // Click on movements tab
    const movementsTab = screen.getByText('حركات المخزون')
    fireEvent.click(movementsTab)

    await waitFor(() => {
      expect(screen.getByText('حركات المخزون (1 حركة)')).toBeInTheDocument()
    })

    // Click on adjustments tab
    const adjustmentsTab = screen.getByText('تعديلات المخزون')
    fireEvent.click(adjustmentsTab)

    await waitFor(() => {
      expect(screen.getByText('تعديل المخزون')).toBeInTheDocument()
    })
  })

  it('filters stock levels by search term', async () => {
    ;(fetch as jest.Mock)
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ success: true, data: mockStockLevels })
      })
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ 
          success: true, 
          data: { low_stock: [], expiring_batches: [] } 
        })
      })
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ 
          success: true, 
          data: { movements: [] } 
        })
      })

    render(<InventoryPage />)

    await waitFor(() => {
      expect(screen.getByText('لبن خام')).toBeInTheDocument()
      expect(screen.getByText('قشطة')).toBeInTheDocument()
    })

    // Search for specific product
    const searchInput = screen.getByPlaceholderText('ابحث عن منتج...')
    fireEvent.change(searchInput, { target: { value: 'لبن' } })

    await waitFor(() => {
      expect(screen.getByText('لبن خام')).toBeInTheDocument()
      expect(screen.queryByText('قشطة')).not.toBeInTheDocument()
    })
  })

  it('filters stock levels by category', async () => {
    ;(fetch as jest.Mock)
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ success: true, data: mockStockLevels })
      })
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ 
          success: true, 
          data: { low_stock: [], expiring_batches: [] } 
        })
      })
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ 
          success: true, 
          data: { movements: [] } 
        })
      })

    render(<InventoryPage />)

    await waitFor(() => {
      expect(screen.getByText('لبن خام')).toBeInTheDocument()
      expect(screen.getByText('قشطة')).toBeInTheDocument()
    })

    // Filter by category
    const categorySelect = screen.getByDisplayValue('جميع الفئات')
    fireEvent.change(categorySelect, { target: { value: 'raw_milk' } })

    await waitFor(() => {
      expect(screen.getByText('لبن خام')).toBeInTheDocument()
      expect(screen.queryByText('قشطة')).not.toBeInTheDocument()
    })
  })

  it('submits inventory adjustment form', async () => {
    ;(fetch as jest.Mock)
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ success: true, data: mockStockLevels })
      })
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ 
          success: true, 
          data: { low_stock: [], expiring_batches: [] } 
        })
      })
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ 
          success: true, 
          data: { movements: [] } 
        })
      })

    render(<InventoryPage />)

    await waitFor(() => {
      expect(screen.getByText('تعديلات المخزون')).toBeInTheDocument()
    })

    // Switch to adjustments tab
    const adjustmentsTab = screen.getByText('تعديلات المخزون')
    fireEvent.click(adjustmentsTab)

    await waitFor(() => {
      expect(screen.getByText('تعديل المخزون')).toBeInTheDocument()
    })

    // Fill adjustment form
    const productSelect = screen.getByDisplayValue('اختر منتج...')
    fireEvent.change(productSelect, { target: { value: 'prod1' } })

    const qtyInput = screen.getByPlaceholderText('مثال: 10 أو -5')
    fireEvent.change(qtyInput, { target: { value: '10' } })

    const reasonTextarea = screen.getByPlaceholderText('اذكر سبب التعديل...')
    fireEvent.change(reasonTextarea, { target: { value: 'تعديل جرد' } })

    // Mock successful adjustment
    ;(fetch as jest.Mock).mockResolvedValueOnce({
      json: () => Promise.resolve({ success: true, data: { message: 'تم تعديل المخزون بنجاح' } })
    })

    // Submit form
    const submitButton = screen.getByText('تعديل المخزون')
    fireEvent.click(submitButton)

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith('/api/inventory', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          type: 'adjustment',
          institution_id: 'inst1',
          product_id: 'prod1',
          qty: 10,
          adjustment_reason: 'تعديل جرد'
        })
      })
    })
  })

  it('handles API errors gracefully', async () => {
    // Mock API error
    ;(fetch as jest.Mock).mockRejectedValue(new Error('Network error'))

    render(<InventoryPage />)

    // Should still render the page structure
    await waitFor(() => {
      expect(screen.getByText('إدارة المخزون')).toBeInTheDocument()
    })
  })

  it('refreshes data when refresh button is clicked', async () => {
    ;(fetch as jest.Mock)
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ success: true, data: mockStockLevels })
      })
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ 
          success: true, 
          data: { low_stock: [], expiring_batches: [] } 
        })
      })
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ 
          success: true, 
          data: { movements: [] } 
        })
      })

    render(<InventoryPage />)

    await waitFor(() => {
      expect(screen.getByText('تحديث البيانات')).toBeInTheDocument()
    })

    // Clear previous fetch calls
    ;(fetch as jest.Mock).mockClear()

    // Mock refresh API calls
    ;(fetch as jest.Mock)
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ success: true, data: mockStockLevels })
      })
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ 
          success: true, 
          data: { low_stock: [], expiring_batches: [] } 
        })
      })
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ 
          success: true, 
          data: { movements: [] } 
        })
      })

    // Click refresh button
    const refreshButton = screen.getByText('تحديث البيانات')
    fireEvent.click(refreshButton)

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(3)
    })
  })
})

describe('Inventory Dashboard Component', () => {
  beforeEach(() => {
    ;(fetch as jest.Mock).mockClear()
  })

  it('displays inventory statistics correctly', async () => {
    ;(fetch as jest.Mock)
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ success: true, data: mockStockLevels })
      })
      .mockResolvedValueOnce({
        json: () => Promise.resolve({ 
          success: true, 
          data: { 
            alerts: [
              {
                type: 'low_stock',
                count: 1,
                severity: 'medium',
                message: '1 منتج بمخزون منخفض'
              }
            ]
          } 
        })
      })

    const { default: InventoryDashboard } = await import('@/components/InventoryDashboard')
    render(<InventoryDashboard institutionId="inst1" />)

    await waitFor(() => {
      expect(screen.getByText('إجمالي المنتجات')).toBeInTheDocument()
      expect(screen.getByText('القيمة الإجمالية')).toBeInTheDocument()
      expect(screen.getByText('مخزون منخفض')).toBeInTheDocument()
      expect(screen.getByText('قارب على الانتهاء')).toBeInTheDocument()
    })
  })
})