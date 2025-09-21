import { salesService } from '../sales'
import { dbService } from '@/lib/database'
import InventoryService from '../inventory'
import { CreateCustomerRequest, CreateSaleRequest } from '@/types'

// Mock dependencies
jest.mock('@/lib/database')
jest.mock('../inventory')
jest.mock('../audit', () => ({
  __esModule: true,
  default: {
    logAction: jest.fn()
  }
}))

const mockDbService = dbService as jest.Mocked<typeof dbService>
const mockInventoryService = InventoryService as jest.Mocked<typeof InventoryService>

describe('SalesService', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    
    // Setup default mocks
    mockDbService.withTransaction.mockImplementation((callback) => callback())
    mockDbService.insert.mockReturnValue('mock-id')
    mockDbService.update.mockReturnValue(1)
    mockDbService.delete.mockReturnValue(1)
    mockDbService.count.mockReturnValue(0)
    mockDbService.executeQuery.mockReturnValue([])
  })

  describe('Customer Management', () => {
    describe('createCustomer', () => {
      it('should create a customer successfully', async () => {
        const customerData: CreateCustomerRequest = {
          institution_id: 'inst-1',
          name: 'Test Customer',
          contact: { phone: '123-456-7890' },
          credit_limit: 1000
        }

        const result = await salesService.createCustomer(customerData)

        expect(result).toMatchObject({
          institution_id: 'inst-1',
          name: 'Test Customer',
          contact: { phone: '123-456-7890' },
          credit_limit: 1000,
          balance: 0
        })

        expect(mockDbService.insert).toHaveBeenCalledWith('customers', expect.objectContaining({
          institution_id: 'inst-1',
          name: 'Test Customer',
          contact: JSON.stringify({ phone: '123-456-7890' }),
          credit_limit: 1000,
          balance: 0
        }))
      })

      it('should create customer with default values', async () => {
        const customerData: CreateCustomerRequest = {
          institution_id: 'inst-1',
          name: 'Test Customer'
        }

        const result = await salesService.createCustomer(customerData)

        expect(result.contact).toEqual({})
        expect(result.credit_limit).toBe(0)
        expect(result.balance).toBe(0)
      })
    })

    describe('updateCustomer', () => {
      it('should update customer successfully', async () => {
        const existingCustomer = {
          id: 'cust-1',
          institution_id: 'inst-1',
          name: 'Old Name',
          contact: {},
          credit_limit: 500,
          balance: 0,
          created_at: new Date()
        }

        mockDbService.findById.mockReturnValue(existingCustomer)

        const updates = {
          name: 'New Name',
          credit_limit: 1500
        }

        const result = await salesService.updateCustomer('cust-1', updates)

        expect(mockDbService.update).toHaveBeenCalledWith('customers', {
          name: 'New Name',
          credit_limit: 1500
        }, { id: 'cust-1' })

        expect(result.name).toBe('New Name')
        expect(result.credit_limit).toBe(1500)
      })

      it('should throw error if customer not found', async () => {
        mockDbService.findById.mockReturnValue(null)

        await expect(salesService.updateCustomer('nonexistent', {}))
          .rejects.toThrow('Customer not found')
      })
    })

    describe('deleteCustomer', () => {
      it('should delete customer successfully', async () => {
        const customer = {
          id: 'cust-1',
          institution_id: 'inst-1',
          name: 'Test Customer',
          contact: '{}',
          credit_limit: 0,
          balance: 0,
          created_at: new Date().toISOString()
        }

        mockDbService.findById.mockReturnValue(customer)
        mockDbService.count.mockReturnValue(0) // No sales

        await salesService.deleteCustomer('cust-1')

        expect(mockDbService.delete).toHaveBeenCalledWith('customers', { id: 'cust-1' })
      })

      it('should not delete customer with outstanding balance', async () => {
        const customer = {
          id: 'cust-1',
          institution_id: 'inst-1',
          name: 'Test Customer',
          contact: '{}',
          credit_limit: 0,
          balance: 100, // Outstanding balance
          created_at: new Date().toISOString()
        }

        mockDbService.findById.mockReturnValue(customer)

        await expect(salesService.deleteCustomer('cust-1'))
          .rejects.toThrow('Cannot delete customer with outstanding balance')
      })

      it('should not delete customer with existing sales', async () => {
        const customer = {
          id: 'cust-1',
          institution_id: 'inst-1',
          name: 'Test Customer',
          contact: '{}',
          credit_limit: 0,
          balance: 0,
          created_at: new Date().toISOString()
        }

        mockDbService.findById.mockReturnValue(customer)
        mockDbService.count.mockReturnValue(1) // Has sales

        await expect(salesService.deleteCustomer('cust-1'))
          .rejects.toThrow('Cannot delete customer with existing sales records')
      })
    })

    describe('getCustomers', () => {
      it('should return customers for institution', async () => {
        const mockCustomers = [
          {
            id: 'cust-1',
            institution_id: 'inst-1',
            name: 'Customer 1',
            contact: '{"phone":"123"}',
            credit_limit: 1000,
            balance: 0,
            created_at: new Date().toISOString()
          }
        ]

        mockDbService.findByField.mockReturnValue(mockCustomers)

        const result = await salesService.getCustomers('inst-1')

        expect(result).toHaveLength(1)
        expect(result[0].contact).toEqual({ phone: '123' })
        expect(mockDbService.findByField).toHaveBeenCalledWith('customers', 'institution_id', 'inst-1')
      })
    })
  })

  describe('Sales Management', () => {
    describe('createSale', () => {
      it('should create sale successfully', async () => {
        const saleData: CreateSaleRequest = {
          institution_id: 'inst-1',
          customer_id: 'cust-1',
          customer_name: 'Test Customer',
          date: '2024-01-15',
          items: [
            { product_id: 'prod-1', qty: 10, unit_price: 5.00 },
            { product_id: 'prod-2', qty: 5, unit_price: 10.00 }
          ]
        }

        // Mock inventory availability
        mockInventoryService.getAvailableStockSync
          .mockReturnValueOnce(20) // prod-1 has 20 available
          .mockReturnValueOnce(10) // prod-2 has 10 available

        const result = await salesService.createSale(saleData)

        expect(result.total).toBe(100) // (10 * 5) + (5 * 10)
        expect(result.items).toHaveLength(2)
        expect(result.status).toBe('pending')

        // Verify inventory consumption
        expect(mockInventoryService.consumeInventorySync).toHaveBeenCalledTimes(2)
        expect(mockInventoryService.consumeInventorySync).toHaveBeenCalledWith(
          'prod-1', 10, 'inst-1', 'sale', expect.any(String)
        )
      })

      it('should throw error for insufficient inventory', async () => {
        const saleData: CreateSaleRequest = {
          institution_id: 'inst-1',
          date: '2024-01-15',
          items: [
            { product_id: 'prod-1', qty: 10, unit_price: 5.00 }
          ]
        }

        // Mock insufficient inventory
        mockInventoryService.getAvailableStockSync.mockReturnValue(5) // Only 5 available

        await expect(salesService.createSale(saleData))
          .rejects.toThrow('Insufficient stock for product prod-1. Available: 5, Required: 10')
      })

      it('should create accounts receivable for unpaid sale', async () => {
        const saleData: CreateSaleRequest = {
          institution_id: 'inst-1',
          customer_id: 'cust-1',
          customer_name: 'Test Customer',
          date: '2024-01-15',
          items: [
            { product_id: 'prod-1', qty: 10, unit_price: 5.00 }
          ]
        }

        mockInventoryService.getAvailableStockSync.mockReturnValue(20)

        await salesService.createSale(saleData)

        // Verify accounts receivable creation
        expect(mockDbService.insert).toHaveBeenCalledWith('accounts_receivable', expect.objectContaining({
          institution_id: 'inst-1',
          debtor: 'Test Customer',
          amount: 50,
          paid: 0,
          status: 'pending'
        }))
      })
    })

    describe('recordPayment', () => {
      it('should record payment successfully', async () => {
        const mockSale = {
          id: 'sale-1',
          institution_id: 'inst-1',
          customer_id: 'cust-1',
          total: 100,
          paid: 0,
          status: 'pending'
        }

        const mockReceivable = {
          id: 'ar-1',
          amount: 100,
          paid: 0
        }

        mockDbService.findById.mockReturnValue(mockSale)
        mockDbService.executeQuery.mockReturnValue([mockReceivable])

        const result = await salesService.recordPayment('sale-1', 50)

        expect(result.paid).toBe(50)
        expect(result.status).toBe('partially_paid')

        expect(mockDbService.update).toHaveBeenCalledWith('sales', {
          paid: 50,
          status: 'partially_paid'
        }, { id: 'sale-1' })
      })

      it('should mark sale as paid when fully paid', async () => {
        const mockSale = {
          id: 'sale-1',
          institution_id: 'inst-1',
          customer_id: 'cust-1',
          total: 100,
          paid: 50,
          status: 'partially_paid'
        }

        mockDbService.findById.mockReturnValue(mockSale)
        mockDbService.executeQuery.mockReturnValue([{ id: 'ar-1', amount: 100, paid: 50 }])

        const result = await salesService.recordPayment('sale-1', 50)

        expect(result.paid).toBe(100)
        expect(result.status).toBe('paid')
      })

      it('should throw error for overpayment', async () => {
        const mockSale = {
          id: 'sale-1',
          total: 100,
          paid: 80
        }

        mockDbService.findById.mockReturnValue(mockSale)

        await expect(salesService.recordPayment('sale-1', 30))
          .rejects.toThrow('Payment amount exceeds outstanding balance')
      })

      it('should throw error for invalid payment amount', async () => {
        const mockSale = { id: 'sale-1', total: 100, paid: 0 }
        mockDbService.findById.mockReturnValue(mockSale)

        await expect(salesService.recordPayment('sale-1', 0))
          .rejects.toThrow('Payment amount must be positive')

        await expect(salesService.recordPayment('sale-1', -10))
          .rejects.toThrow('Payment amount must be positive')
      })
    })

    describe('getSales', () => {
      it('should return sales for institution', async () => {
        const mockSales = [
          {
            id: 'sale-1',
            institution_id: 'inst-1',
            total: 100,
            created_at: new Date().toISOString()
          }
        ]

        mockDbService.executeQuery.mockReturnValue(mockSales)

        const result = await salesService.getSales('inst-1')

        expect(result).toHaveLength(1)
        expect(mockDbService.executeQuery).toHaveBeenCalledWith(
          expect.stringContaining('SELECT * FROM sales WHERE institution_id = ?'),
          ['inst-1']
        )
      })

      it('should filter by customer when provided', async () => {
        mockDbService.executeQuery.mockReturnValue([])

        await salesService.getSales('inst-1', 'cust-1')

        expect(mockDbService.executeQuery).toHaveBeenCalledWith(
          expect.stringContaining('AND customer_id = ?'),
          ['inst-1', 'cust-1']
        )
      })
    })
  })

  describe('Customer Statement Generation', () => {
    it('should generate customer statement', async () => {
      const mockCustomer = {
        id: 'cust-1',
        institution_id: 'inst-1',
        name: 'Test Customer',
        contact: '{}',
        balance: 50,
        created_at: new Date().toISOString()
      }

      const mockSales = [
        {
          id: 'sale-1',
          date: '2024-01-15',
          total: 100,
          paid: 50
        }
      ]

      mockDbService.findById.mockReturnValue(mockCustomer)
      mockDbService.executeQuery
        .mockReturnValueOnce(mockSales) // getSales call
        .mockReturnValueOnce([]) // payments query

      const statement = await salesService.generateCustomerStatement('cust-1')

      expect(statement.customer.name).toBe('Test Customer')
      expect(statement.summary.total_sales).toBe(100)
      expect(statement.summary.total_payments).toBe(50)
      expect(statement.summary.current_balance).toBe(50)
      expect(statement.transactions).toHaveLength(2) // sale + payment
    })
  })

  describe('Sales Statistics', () => {
    it('should return sales statistics', async () => {
      const mockStats = {
        total_sales: 10,
        total_revenue: 1000,
        total_collected: 800,
        outstanding_amount: 200,
        average_sale_amount: 100
      }

      mockDbService.executeQuery.mockReturnValue([mockStats])

      const result = await salesService.getSalesStatistics('inst-1')

      expect(result).toEqual(mockStats)
      expect(mockDbService.executeQuery).toHaveBeenCalledWith(
        expect.stringContaining('SELECT'),
        ['inst-1']
      )
    })

    it('should include date filters when provided', async () => {
      mockDbService.executeQuery.mockReturnValue([{}])

      await salesService.getSalesStatistics('inst-1', '2024-01-01', '2024-01-31')

      expect(mockDbService.executeQuery).toHaveBeenCalledWith(
        expect.stringContaining('AND date >= ?'),
        ['inst-1', '2024-01-01', '2024-01-31']
      )
    })
  })

  describe('Top Customers', () => {
    it('should return top customers', async () => {
      const mockCustomers = [
        {
          id: 'cust-1',
          name: 'Customer 1',
          total_spent: 1000,
          total_sales: 5
        }
      ]

      mockDbService.executeQuery.mockReturnValue(mockCustomers)

      const result = await salesService.getTopCustomers('inst-1', 5)

      expect(result).toEqual(mockCustomers)
      expect(mockDbService.executeQuery).toHaveBeenCalledWith(
        expect.stringContaining('ORDER BY total_spent DESC'),
        ['inst-1', 5]
      )
    })
  })

  describe('Balance Management', () => {
    it('should get customer balance', async () => {
      const mockCustomer = {
        balance: 150
      }

      mockDbService.findById.mockReturnValue(mockCustomer)

      const balance = await salesService.getCustomerBalance('cust-1')

      expect(balance).toBe(150)
    })

    it('should return 0 for non-existent customer', async () => {
      mockDbService.findById.mockReturnValue(null)

      const balance = await salesService.getCustomerBalance('nonexistent')

      expect(balance).toBe(0)
    })

    it('should update customer balance', async () => {
      const mockCustomer = {
        id: 'cust-1',
        institution_id: 'inst-1',
        balance: 100
      }

      mockDbService.findById.mockReturnValue(mockCustomer)

      await salesService.updateCustomerBalance('cust-1', 50)

      expect(mockDbService.update).toHaveBeenCalledWith('customers', {
        balance: 150
      }, { id: 'cust-1' })
    })
  })
})