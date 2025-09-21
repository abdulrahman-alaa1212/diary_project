import { GET } from '../[institutionId]/route'
import { NextRequest } from 'next/server'
import { dbService } from '@/lib/database'

// Mock the database service
jest.mock('@/lib/database', () => ({
  dbService: {
    findById: jest.fn(),
    count: jest.fn(),
    executeQuery: jest.fn()
  }
}))

// Mock the reports service
jest.mock('@/services/reports', () => {
  return {
    __esModule: true,
    default: {
      getAllKPIs: jest.fn()
    }
  }
})

const mockDbService = dbService as jest.Mocked<typeof dbService>

describe('/api/dashboard/[institutionId] API', () => {
  const mockInstitution = {
    id: 'inst-1',
    name: 'Test Institution',
    type: 'factory',
    created_at: new Date()
  }

  const mockKPIs = {
    weekly_expenses: 5000,
    raw_milk_in: 1000,
    production_out: 500,
    total_debt: 2000,
    collections: 3000,
    sorting_qty: 800,
    milk_liters: 1000,
    milk_price: 4000,
    cream_out: 200,
    other_products_out: [],
    supplier_balances: [
      { id: 'sup-1', name: 'Supplier 1', balance: 1000 }
    ],
    total_wages: 1500,
    total_all_expenses: 6500,
    weekly_totals_by_type: []
  }

  beforeEach(() => {
    jest.clearAllMocks()
    
    // Mock institution exists
    mockDbService.findById.mockReturnValue(mockInstitution)
    
    // Mock quick stats
    mockDbService.count
      .mockReturnValueOnce(10) // totalProducts
      .mockReturnValueOnce(5)  // totalSuppliers
      .mockReturnValueOnce(8)  // totalCustomers
      .mockReturnValueOnce(3)  // pendingPurchases
      .mockReturnValueOnce(2)  // pendingProductions

    // Mock active batches
    mockDbService.executeQuery
      .mockReturnValueOnce([{ count: 15 }]) // activeBatches
      .mockReturnValueOnce([]) // recentPurchases
      .mockReturnValueOnce([]) // recentSales
      .mockReturnValueOnce([]) // recentProductions
      .mockReturnValueOnce([]) // lowStockItems
      .mockReturnValueOnce([{ count: 0 }]) // overduePayments
      .mockReturnValueOnce([{ count: 0 }]) // unpaidSales

    // Mock reports service
    const ReportsService = require('@/services/reports').default
    ReportsService.getAllKPIs.mockReturnValue(mockKPIs)
  })

  it('should return dashboard data successfully', async () => {
    const request = new NextRequest('http://localhost/api/dashboard/inst-1')
    const response = await GET(request, { params: { institutionId: 'inst-1' } })
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.success).toBe(true)
    expect(data.data).toHaveProperty('institution')
    expect(data.data).toHaveProperty('kpis')
    expect(data.data).toHaveProperty('quickStats')
    expect(data.data).toHaveProperty('recentActivities')
    expect(data.data).toHaveProperty('lowStockAlerts')
    expect(data.data).toHaveProperty('pendingActions')
    expect(data.data).toHaveProperty('lastUpdated')
  })

  it('should return 404 for non-existent institution', async () => {
    mockDbService.findById.mockReturnValue(null)

    const request = new NextRequest('http://localhost/api/dashboard/non-existent')
    const response = await GET(request, { params: { institutionId: 'non-existent' } })
    const data = await response.json()

    expect(response.status).toBe(404)
    expect(data.success).toBe(false)
    expect(data.error.code).toBe('NOT_FOUND')
  })

  it('should return 400 for missing institution ID', async () => {
    const request = new NextRequest('http://localhost/api/dashboard/')
    const response = await GET(request, { params: { institutionId: '' } })
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.success).toBe(false)
    expect(data.error.code).toBe('VALIDATION_ERROR')
  })

  it('should include quick stats in response', async () => {
    const request = new NextRequest('http://localhost/api/dashboard/inst-1')
    const response = await GET(request, { params: { institutionId: 'inst-1' } })
    const data = await response.json()

    expect(data.data.quickStats).toEqual({
      totalProducts: 10,
      totalSuppliers: 5,
      totalCustomers: 8,
      activeBatches: 15,
      pendingPurchases: 3,
      pendingProductions: 2
    })
  })

  it('should handle database errors gracefully', async () => {
    mockDbService.findById.mockImplementation(() => {
      throw new Error('Database connection failed')
    })

    const request = new NextRequest('http://localhost/api/dashboard/inst-1')
    const response = await GET(request, { params: { institutionId: 'inst-1' } })
    const data = await response.json()

    expect(response.status).toBe(500)
    expect(data.success).toBe(false)
    expect(data.error.code).toBe('DASHBOARD_ERROR')
  })

  it('should return empty arrays for missing data', async () => {
    // Mock empty results for all queries
    mockDbService.count
      .mockReturnValueOnce(10) // totalProducts
      .mockReturnValueOnce(5)  // totalSuppliers
      .mockReturnValueOnce(8)  // totalCustomers
      .mockReturnValueOnce(0)  // pendingPurchases (no pending actions)
      .mockReturnValueOnce(0)  // pendingProductions (no pending actions)

    mockDbService.executeQuery
      .mockReturnValueOnce([{ count: 15 }]) // activeBatches
      .mockReturnValueOnce([]) // recentPurchases
      .mockReturnValueOnce([]) // recentSales
      .mockReturnValueOnce([]) // recentProductions
      .mockReturnValueOnce([]) // lowStockItems
      .mockReturnValueOnce([{ count: 0 }]) // overduePayments
      .mockReturnValueOnce([{ count: 0 }]) // unpaidSales

    const request = new NextRequest('http://localhost/api/dashboard/inst-1')
    const response = await GET(request, { params: { institutionId: 'inst-1' } })
    const data = await response.json()

    expect(data.data.recentActivities).toEqual([])
    expect(data.data.lowStockAlerts).toEqual([])
    expect(data.data.pendingActions).toEqual([])
  })

  it('should include pending actions when conditions are met', async () => {
    // Mock pending purchases
    mockDbService.count
      .mockReturnValueOnce(10) // totalProducts
      .mockReturnValueOnce(5)  // totalSuppliers
      .mockReturnValueOnce(8)  // totalCustomers
      .mockReturnValueOnce(3)  // pendingPurchases (this should create a pending action)
      .mockReturnValueOnce(2)  // pendingProductions (this should create a pending action)

    // Mock overdue payments
    mockDbService.executeQuery
      .mockReturnValueOnce([{ count: 15 }]) // activeBatches
      .mockReturnValueOnce([]) // recentPurchases
      .mockReturnValueOnce([]) // recentSales
      .mockReturnValueOnce([]) // recentProductions
      .mockReturnValueOnce([]) // lowStockItems
      .mockReturnValueOnce([{ count: 2 }]) // overduePayments (this should create a pending action)
      .mockReturnValueOnce([{ count: 1 }]) // unpaidSales (this should create a pending action)

    const request = new NextRequest('http://localhost/api/dashboard/inst-1')
    const response = await GET(request, { params: { institutionId: 'inst-1' } })
    const data = await response.json()

    expect(data.data.pendingActions.length).toBeGreaterThan(0)
    
    // Should have pending receipts action
    const pendingReceiptsAction = data.data.pendingActions.find(
      (action: any) => action.type === 'pending_receipts'
    )
    expect(pendingReceiptsAction).toBeDefined()
    expect(pendingReceiptsAction.count).toBe(3)
  })

  it('should include low stock alerts', async () => {
    const mockLowStockItems = [
      {
        id: 'prod-1',
        name: 'Low Stock Product',
        category: 'raw_milk',
        total_stock: 2,
        unit: 'liter'
      }
    ]

    mockDbService.executeQuery
      .mockReturnValueOnce([{ count: 15 }]) // activeBatches
      .mockReturnValueOnce([]) // recentPurchases
      .mockReturnValueOnce([]) // recentSales
      .mockReturnValueOnce([]) // recentProductions
      .mockReturnValueOnce(mockLowStockItems) // lowStockItems
      .mockReturnValueOnce([{ count: 0 }]) // overduePayments
      .mockReturnValueOnce([{ count: 0 }]) // unpaidSales

    const request = new NextRequest('http://localhost/api/dashboard/inst-1')
    const response = await GET(request, { params: { institutionId: 'inst-1' } })
    const data = await response.json()

    expect(data.data.lowStockAlerts).toHaveLength(1)
    expect(data.data.lowStockAlerts[0]).toEqual({
      id: 'prod-1',
      name: 'Low Stock Product',
      category: 'raw_milk',
      currentStock: 2,
      unit: 'liter',
      severity: 'high'
    })
  })
})