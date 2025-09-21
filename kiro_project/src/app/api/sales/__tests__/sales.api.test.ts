import { GET, POST } from '../route'
import { POST as PaymentPOST } from '../[id]/payment/route'
import { GET as StatisticsGET } from '../statistics/route'
import { salesService } from '@/services/sales'
import { NextRequest } from 'next/server'

// Mock the sales service
jest.mock('@/services/sales')
const mockSalesService = salesService as jest.Mocked<typeof salesService>

// Helper to create mock NextRequest
const createMockRequest = (url: string, options: RequestInit = {}) => {
  return new NextRequest(url, options)
}

describe('/api/sales', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('GET /api/sales', () => {
    it('should return sales for institution', async () => {
      const mockSales = [
        {
          id: 'sale-1',
          institution_id: 'inst-1',
          total: 100,
          date: '2024-01-15'
        }
      ]

      mockSalesService.getSales.mockResolvedValue(mockSales)

      const request = createMockRequest('http://localhost/api/sales?institution_id=inst-1')
      const response = await GET(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toEqual(mockSales)
      expect(mockSalesService.getSales).toHaveBeenCalledWith('inst-1', undefined)
    })

    it('should filter by customer when provided', async () => {
      mockSalesService.getSales.mockResolvedValue([])

      const request = createMockRequest('http://localhost/api/sales?institution_id=inst-1&customer_id=cust-1')
      await GET(request)

      expect(mockSalesService.getSales).toHaveBeenCalledWith('inst-1', 'cust-1')
    })

    it('should return error when institution_id is missing', async () => {
      const request = createMockRequest('http://localhost/api/sales')
      const response = await GET(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('MISSING_INSTITUTION_ID')
    })

    it('should handle service errors', async () => {
      mockSalesService.getSales.mockRejectedValue(new Error('Database error'))

      const request = createMockRequest('http://localhost/api/sales?institution_id=inst-1')
      const response = await GET(request)

      expect(response.status).toBe(500)
    })
  })

  describe('POST /api/sales', () => {
    it('should create sale successfully', async () => {
      const saleData = {
        institution_id: 'inst-1',
        customer_id: 'cust-1',
        date: '2024-01-15',
        items: [
          { product_id: 'prod-1', qty: 10, unit_price: 5.00 }
        ]
      }

      const mockSale = {
        id: 'sale-1',
        ...saleData,
        total: 50,
        paid: 0,
        status: 'pending'
      }

      mockSalesService.createSale.mockResolvedValue(mockSale)

      const request = createMockRequest('http://localhost/api/sales', {
        method: 'POST',
        body: JSON.stringify(saleData)
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(201)
      expect(data.success).toBe(true)
      expect(data.data).toEqual(mockSale)
      expect(mockSalesService.createSale).toHaveBeenCalledWith(saleData)
    })

    it('should validate required fields', async () => {
      const invalidData = {
        institution_id: 'inst-1'
        // Missing date and items
      }

      const request = createMockRequest('http://localhost/api/sales', {
        method: 'POST',
        body: JSON.stringify(invalidData)
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })

    it('should validate items', async () => {
      const invalidData = {
        institution_id: 'inst-1',
        date: '2024-01-15',
        items: [
          { product_id: 'prod-1', qty: 0, unit_price: 5.00 } // Invalid qty
        ]
      }

      const request = createMockRequest('http://localhost/api/sales', {
        method: 'POST',
        body: JSON.stringify(invalidData)
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })

    it('should handle insufficient inventory error', async () => {
      const saleData = {
        institution_id: 'inst-1',
        date: '2024-01-15',
        items: [
          { product_id: 'prod-1', qty: 10, unit_price: 5.00 }
        ]
      }

      mockSalesService.createSale.mockRejectedValue(
        new Error('Insufficient stock for product prod-1')
      )

      const request = createMockRequest('http://localhost/api/sales', {
        method: 'POST',
        body: JSON.stringify(saleData)
      })

      const response = await POST(request)

      expect(response.status).toBe(500)
    })
  })

  describe('POST /api/sales/[id]/payment', () => {
    it('should record payment successfully', async () => {
      const mockUpdatedSale = {
        id: 'sale-1',
        total: 100,
        paid: 50,
        status: 'partially_paid'
      }

      mockSalesService.recordPayment.mockResolvedValue(mockUpdatedSale)

      const request = createMockRequest('http://localhost/api/sales/sale-1/payment', {
        method: 'POST',
        body: JSON.stringify({ amount: 50 })
      })

      const response = await PaymentPOST(request, { params: { id: 'sale-1' } })
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toEqual(mockUpdatedSale)
      expect(mockSalesService.recordPayment).toHaveBeenCalledWith('sale-1', 50)
    })

    it('should validate payment amount', async () => {
      const request = createMockRequest('http://localhost/api/sales/sale-1/payment', {
        method: 'POST',
        body: JSON.stringify({ amount: 0 })
      })

      const response = await PaymentPOST(request, { params: { id: 'sale-1' } })
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })

    it('should handle overpayment error', async () => {
      mockSalesService.recordPayment.mockRejectedValue(
        new Error('Payment amount exceeds outstanding balance')
      )

      const request = createMockRequest('http://localhost/api/sales/sale-1/payment', {
        method: 'POST',
        body: JSON.stringify({ amount: 150 })
      })

      const response = await PaymentPOST(request, { params: { id: 'sale-1' } })

      expect(response.status).toBe(500)
    })
  })

  describe('GET /api/sales/statistics', () => {
    it('should return sales statistics', async () => {
      const mockStats = {
        total_sales: 10,
        total_revenue: 1000,
        total_collected: 800,
        outstanding_amount: 200,
        average_sale_amount: 100
      }

      mockSalesService.getSalesStatistics.mockResolvedValue(mockStats)

      const request = createMockRequest('http://localhost/api/sales/statistics?institution_id=inst-1')
      const response = await StatisticsGET(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toEqual(mockStats)
      expect(mockSalesService.getSalesStatistics).toHaveBeenCalledWith('inst-1', undefined, undefined)
    })

    it('should include date filters', async () => {
      mockSalesService.getSalesStatistics.mockResolvedValue({})

      const request = createMockRequest(
        'http://localhost/api/sales/statistics?institution_id=inst-1&date_from=2024-01-01&date_to=2024-01-31'
      )
      await StatisticsGET(request)

      expect(mockSalesService.getSalesStatistics).toHaveBeenCalledWith(
        'inst-1', '2024-01-01', '2024-01-31'
      )
    })

    it('should require institution_id', async () => {
      const request = createMockRequest('http://localhost/api/sales/statistics')
      const response = await StatisticsGET(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('MISSING_INSTITUTION_ID')
    })
  })
})

describe('/api/customers', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  // Import customer routes for testing
  const { GET: CustomersGET, POST: CustomersPOST } = require('../../customers/route')
  const { GET: CustomerGET, PUT: CustomerPUT, DELETE: CustomerDELETE } = require('../../customers/[id]/route')
  const { GET: StatementGET } = require('../../customers/[id]/statement/route')
  const { GET: BalanceGET, POST: BalancePOST } = require('../../customers/[id]/balance/route')

  describe('GET /api/customers', () => {
    it('should return customers for institution', async () => {
      const mockCustomers = [
        {
          id: 'cust-1',
          name: 'Customer 1',
          institution_id: 'inst-1'
        }
      ]

      mockSalesService.getCustomers.mockResolvedValue(mockCustomers)

      const request = createMockRequest('http://localhost/api/customers?institution_id=inst-1')
      const response = await CustomersGET(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toEqual(mockCustomers)
    })
  })

  describe('POST /api/customers', () => {
    it('should create customer successfully', async () => {
      const customerData = {
        institution_id: 'inst-1',
        name: 'New Customer',
        credit_limit: 1000
      }

      const mockCustomer = {
        id: 'cust-1',
        ...customerData,
        balance: 0
      }

      mockSalesService.createCustomer.mockResolvedValue(mockCustomer)

      const request = createMockRequest('http://localhost/api/customers', {
        method: 'POST',
        body: JSON.stringify(customerData)
      })

      const response = await CustomersPOST(request)
      const data = await response.json()

      expect(response.status).toBe(201)
      expect(data.success).toBe(true)
      expect(data.data).toEqual(mockCustomer)
    })
  })

  describe('GET /api/customers/[id]/statement', () => {
    it('should return customer statement', async () => {
      const mockStatement = {
        customer: { id: 'cust-1', name: 'Customer 1' },
        transactions: [],
        summary: { total_sales: 100, total_payments: 50, current_balance: 50 }
      }

      mockSalesService.generateCustomerStatement.mockResolvedValue(mockStatement)

      const request = createMockRequest('http://localhost/api/customers/cust-1/statement')
      const response = await StatementGET(request, { params: { id: 'cust-1' } })
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toEqual(mockStatement)
    })
  })

  describe('GET /api/customers/[id]/balance', () => {
    it('should return customer balance', async () => {
      mockSalesService.getCustomerBalance.mockResolvedValue(150)

      const request = createMockRequest('http://localhost/api/customers/cust-1/balance')
      const response = await BalanceGET(request, { params: { id: 'cust-1' } })
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.balance).toBe(150)
    })
  })

  describe('POST /api/customers/[id]/balance', () => {
    it('should update customer balance', async () => {
      mockSalesService.updateCustomerBalance.mockResolvedValue()

      const request = createMockRequest('http://localhost/api/customers/cust-1/balance', {
        method: 'POST',
        body: JSON.stringify({ amount: 100 })
      })

      const response = await BalancePOST(request, { params: { id: 'cust-1' } })
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(mockSalesService.updateCustomerBalance).toHaveBeenCalledWith('cust-1', 100)
    })

    it('should validate amount', async () => {
      const request = createMockRequest('http://localhost/api/customers/cust-1/balance', {
        method: 'POST',
        body: JSON.stringify({ amount: 'invalid' })
      })

      const response = await BalancePOST(request, { params: { id: 'cust-1' } })
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })
  })
})