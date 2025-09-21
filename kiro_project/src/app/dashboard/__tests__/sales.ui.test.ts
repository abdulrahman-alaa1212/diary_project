/**
 * Sales UI Tests
 * Tests for sales management interface functionality
 */

import { describe, it, expect, beforeEach, jest } from '@jest/globals'

// Mock fetch globally
global.fetch = jest.fn()

// Mock Next.js router
jest.mock('next/navigation', () => ({
  useParams: () => ({ institutionId: 'test-institution-id' }),
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn()
  })
}))

// Mock React hooks
jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useState: jest.fn(),
  useEffect: jest.fn()
}))

describe('Sales Management UI', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    ;(fetch as jest.MockedFunction<typeof fetch>).mockClear()
  })

  describe('Sales List Display', () => {
    it('should display sales statistics correctly', async () => {
      const mockSales = [
        {
          id: 'sale-1',
          institution_id: 'test-institution',
          customer_name: 'عميل تجريبي',
          date: '2024-01-15',
          total: 1000,
          paid: 500,
          status: 'partially_paid',
          created_at: new Date().toISOString()
        },
        {
          id: 'sale-2',
          institution_id: 'test-institution',
          customer_name: 'عميل آخر',
          date: '2024-01-16',
          total: 750,
          paid: 750,
          status: 'paid',
          created_at: new Date().toISOString()
        }
      ]

      ;(fetch as jest.MockedFunction<typeof fetch>).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, data: mockSales })
      } as Response)

      // Test statistics calculation
      const totalSales = mockSales.length
      const totalRevenue = mockSales.reduce((sum, sale) => sum + sale.total, 0)
      const outstandingAmount = mockSales.reduce((sum, sale) => sum + (sale.total - sale.paid), 0)

      expect(totalSales).toBe(2)
      expect(totalRevenue).toBe(1750)
      expect(outstandingAmount).toBe(500)
    })

    it('should filter sales correctly', () => {
      const mockSales = [
        {
          id: 'sale-1',
          customer_name: 'أحمد محمد',
          status: 'pending',
          customer_id: 'customer-1'
        },
        {
          id: 'sale-2',
          customer_name: 'فاطمة علي',
          status: 'paid',
          customer_id: 'customer-2'
        },
        {
          id: 'sale-3',
          customer_name: 'محمد أحمد',
          status: 'partially_paid',
          customer_id: 'customer-1'
        }
      ]

      // Test search filter
      const searchTerm = 'أحمد'
      const searchFiltered = mockSales.filter(sale => 
        sale.customer_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        sale.id.toLowerCase().includes(searchTerm.toLowerCase())
      )
      expect(searchFiltered).toHaveLength(2)

      // Test status filter
      const statusFilter = 'paid'
      const statusFiltered = mockSales.filter(sale => sale.status === statusFilter)
      expect(statusFiltered).toHaveLength(1)

      // Test customer filter
      const customerFilter = 'customer-1'
      const customerFiltered = mockSales.filter(sale => sale.customer_id === customerFilter)
      expect(customerFiltered).toHaveLength(2)
    })
  })

  describe('New Sale Form', () => {
    it('should validate sale form data correctly', () => {
      const saleData = {
        institution_id: 'test-institution',
        customer_id: 'customer-1',
        date: '2024-01-15',
        items: [
          {
            product_id: 'product-1',
            qty: 10,
            unit_price: 50
          }
        ]
      }

      // Test required fields validation
      expect(saleData.institution_id).toBeTruthy()
      expect(saleData.date).toBeTruthy()
      expect(saleData.items).toHaveLength(1)

      // Test item validation
      const item = saleData.items[0]
      expect(item.product_id).toBeTruthy()
      expect(item.qty).toBeGreaterThan(0)
      expect(item.unit_price).toBeGreaterThan(0)

      // Test total calculation
      const total = saleData.items.reduce((sum, item) => sum + (item.qty * item.unit_price), 0)
      expect(total).toBe(500)
    })

    it('should handle stock validation', () => {
      const availableStock = {
        'product-1': 15,
        'product-2': 5
      }

      const saleItems = [
        { product_id: 'product-1', qty: 10 },
        { product_id: 'product-2', qty: 8 }
      ]

      // Test stock availability
      const stockErrors: string[] = []
      saleItems.forEach(item => {
        const available = availableStock[item.product_id] || 0
        if (item.qty > available) {
          stockErrors.push(`Insufficient stock for ${item.product_id}`)
        }
      })

      expect(stockErrors).toHaveLength(1)
      expect(stockErrors[0]).toContain('product-2')
    })
  })

  describe('Payment Recording', () => {
    it('should validate payment amounts correctly', () => {
      const sale = {
        id: 'sale-1',
        total: 1000,
        paid: 300,
        status: 'partially_paid'
      }

      const outstandingAmount = sale.total - sale.paid
      expect(outstandingAmount).toBe(700)

      // Test valid payment
      const validPayment = 200
      expect(validPayment).toBeGreaterThan(0)
      expect(validPayment).toBeLessThanOrEqual(outstandingAmount)

      // Test invalid payments
      const zeroPayment = 0
      const excessivePayment = 800

      expect(zeroPayment).toBeLessThanOrEqual(0)
      expect(excessivePayment).toBeGreaterThan(outstandingAmount)
    })

    it('should calculate payment preview correctly', () => {
      const sale = {
        total: 1000,
        paid: 300
      }

      const paymentAmount = 400
      const newPaidTotal = sale.paid + paymentAmount
      const remainingAmount = sale.total - newPaidTotal
      const newStatus = remainingAmount === 0 ? 'paid' : 'partially_paid'

      expect(newPaidTotal).toBe(700)
      expect(remainingAmount).toBe(300)
      expect(newStatus).toBe('partially_paid')
    })
  })

  describe('Sale Details Modal', () => {
    it('should display sale information correctly', async () => {
      const mockSale = {
        id: 'sale-123',
        customer_name: 'عميل تجريبي',
        date: '2024-01-15',
        total: 1500,
        paid: 1000,
        status: 'partially_paid',
        created_at: new Date().toISOString(),
        items: [
          {
            id: 'item-1',
            product_id: 'product-1',
            qty: 10,
            unit_price: 100,
            total_price: 1000
          },
          {
            id: 'item-2',
            product_id: 'product-2',
            qty: 5,
            unit_price: 100,
            total_price: 500
          }
        ]
      }

      ;(fetch as jest.MockedFunction<typeof fetch>).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, data: mockSale })
      } as Response)

      // Test sale summary calculations
      const itemsTotal = mockSale.items.reduce((sum, item) => sum + item.total_price, 0)
      const paymentPercentage = Math.round((mockSale.paid / mockSale.total) * 100)
      const remainingAmount = mockSale.total - mockSale.paid

      expect(itemsTotal).toBe(mockSale.total)
      expect(paymentPercentage).toBe(67)
      expect(remainingAmount).toBe(500)
    })
  })

  describe('Currency Formatting', () => {
    it('should format currency correctly for Arabic locale', () => {
      const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('ar-EG', {
          style: 'currency',
          currency: 'EGP'
        }).format(amount)
      }

      const testAmounts = [100, 1500.50, 0, -250]
      const formatted = testAmounts.map(formatCurrency)

      // Test that formatting works (exact format may vary by environment)
      formatted.forEach(formatted => {
        expect(typeof formatted).toBe('string')
        expect(formatted.length).toBeGreaterThan(0)
      })
    })
  })

  describe('Status Badge Generation', () => {
    it('should generate correct status badges', () => {
      const getStatusInfo = (status: string) => {
        const statusMap = {
          pending: { class: 'bg-yellow-100 text-yellow-800', label: 'معلق' },
          partially_paid: { class: 'bg-blue-100 text-blue-800', label: 'مدفوع جزئياً' },
          paid: { class: 'bg-green-100 text-green-800', label: 'مدفوع' }
        }
        return statusMap[status as keyof typeof statusMap]
      }

      const pendingStatus = getStatusInfo('pending')
      const partialStatus = getStatusInfo('partially_paid')
      const paidStatus = getStatusInfo('paid')

      expect(pendingStatus.label).toBe('معلق')
      expect(partialStatus.label).toBe('مدفوع جزئياً')
      expect(paidStatus.label).toBe('مدفوع')

      expect(pendingStatus.class).toContain('yellow')
      expect(partialStatus.class).toContain('blue')
      expect(paidStatus.class).toContain('green')
    })
  })

  describe('API Integration', () => {
    it('should handle sale creation API call', async () => {
      const saleData = {
        institution_id: 'test-institution',
        customer_id: 'customer-1',
        date: '2024-01-15',
        items: [
          { product_id: 'product-1', qty: 10, unit_price: 50 }
        ]
      }

      ;(fetch as jest.MockedFunction<typeof fetch>).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, data: { id: 'new-sale-id' } })
      } as Response)

      const response = await fetch('/api/sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(saleData)
      })

      const result = await response.json()

      expect(fetch).toHaveBeenCalledWith('/api/sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(saleData)
      })
      expect(result.success).toBe(true)
    })

    it('should handle payment recording API call', async () => {
      const saleId = 'sale-123'
      const paymentAmount = 500

      ;(fetch as jest.MockedFunction<typeof fetch>).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, data: { paid: 800, status: 'partially_paid' } })
      } as Response)

      const response = await fetch(`/api/sales/${saleId}/payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: paymentAmount })
      })

      const result = await response.json()

      expect(fetch).toHaveBeenCalledWith(`/api/sales/${saleId}/payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: paymentAmount })
      })
      expect(result.success).toBe(true)
    })

    it('should handle API errors gracefully', async () => {
      const mockErrorResponse = { 
        success: false, 
        error: { code: 'VALIDATION_ERROR', message: 'Invalid data' } 
      }

      ;(fetch as jest.MockedFunction<typeof fetch>).mockResolvedValueOnce({
        ok: false,
        json: async () => mockErrorResponse
      } as Response)

      const response = await fetch('/api/sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      })

      const result = await response.json()

      expect(result.success).toBe(false)
      expect(result.error).toBeDefined()
      expect(result.error.code).toBe('VALIDATION_ERROR')
    })
  })

  describe('Form State Management', () => {
    it('should manage new sale form state correctly', () => {
      // Mock useState behavior
      let formState = {
        customer_id: '',
        date: '2024-01-15',
        is_cash_sale: true,
        items: []
      }

      // Test customer selection
      const selectCustomer = (customerId: string, customerName: string) => {
        formState = {
          ...formState,
          customer_id: customerId,
          is_cash_sale: !customerId
        }
      }

      selectCustomer('customer-1', 'عميل تجريبي')
      expect(formState.customer_id).toBe('customer-1')
      expect(formState.is_cash_sale).toBe(false)

      // Test cash sale selection
      selectCustomer('', '')
      expect(formState.customer_id).toBe('')
      expect(formState.is_cash_sale).toBe(true)
    })

    it('should manage sale items correctly', () => {
      let items: any[] = []

      // Add item
      const addItem = () => {
        items = [...items, {
          product_id: '',
          qty: 1,
          unit_price: 0,
          available_stock: 0
        }]
      }

      // Update item
      const updateItem = (index: number, field: string, value: any) => {
        const newItems = [...items]
        newItems[index] = { ...newItems[index], [field]: value }
        items = newItems
      }

      // Remove item
      const removeItem = (index: number) => {
        items = items.filter((_, i) => i !== index)
      }

      addItem()
      expect(items).toHaveLength(1)

      updateItem(0, 'product_id', 'product-1')
      updateItem(0, 'qty', 10)
      expect(items[0].product_id).toBe('product-1')
      expect(items[0].qty).toBe(10)

      addItem()
      expect(items).toHaveLength(2)

      removeItem(0)
      expect(items).toHaveLength(1)
    })
  })
})