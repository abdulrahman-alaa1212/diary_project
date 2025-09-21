/**
 * Integration tests for inventory management functionality
 */

import { NextRequest } from 'next/server'
import { GET as getInventory, POST as postInventory } from '@/app/api/inventory/route'
import { GET as getMovements, POST as postMovements } from '@/app/api/inventory/movements/route'
import { GET as getBatches } from '@/app/api/inventory/batches/route'
import { GET as getAnalysis } from '@/app/api/inventory/analysis/route'
import { GET as getReports } from '@/app/api/inventory/reports/route'
import { GET as getAlerts } from '@/app/api/inventory/alerts/route'
import InventoryService from '@/services/inventory'
import ProductService from '@/services/product'
import InstitutionService from '@/services/institution'
import db from '@/lib/database'

// Mock database
jest.mock('@/lib/database')

describe('Inventory Management Integration Tests', () => {
  const mockInstitutionId = 'test-institution-1'
  const mockProductId = 'test-product-1'
  const mockBatchId = 'test-batch-1'

  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('Inventory API Integration', () => {
    it('should get stock levels for institution', async () => {
      const mockStockLevels = [
        {
          product_id: mockProductId,
          product_name: 'Test Product',
          category: 'raw_milk',
          unit: 'لتر',
          total_qty: 100,
          total_value: 500,
          batch_count: 2
        }
      ]

      jest.spyOn(InventoryService, 'getStockLevels').mockReturnValue(mockStockLevels)

      const request = new NextRequest(`http://localhost/api/inventory?institution_id=${mockInstitutionId}`)
      const response = await getInventory(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toEqual(mockStockLevels)
      expect(InventoryService.getStockLevels).toHaveBeenCalledWith(mockInstitutionId)
    })

    it('should get detailed stock analysis for specific product', async () => {
      const mockAnalysis = {
        current_stock: 100,
        total_value: 500,
        weighted_avg_cost: 5,
        oldest_batch_date: '2024-01-01',
        newest_batch_date: '2024-01-10',
        expiring_soon: 0,
        expired: 0,
        batch_count: 2,
        batches: []
      }

      jest.spyOn(InventoryService, 'getStockAnalysis').mockReturnValue(mockAnalysis)

      const request = new NextRequest(`http://localhost/api/inventory?institution_id=${mockInstitutionId}&product_id=${mockProductId}`)
      const response = await getInventory(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toEqual(mockAnalysis)
      expect(InventoryService.getStockAnalysis).toHaveBeenCalledWith(mockInstitutionId, mockProductId)
    })

    it('should create inventory adjustment', async () => {
      jest.spyOn(InventoryService, 'adjustInventory').mockResolvedValue(undefined)

      const requestBody = {
        type: 'adjustment',
        institution_id: mockInstitutionId,
        product_id: mockProductId,
        qty: 10,
        adjustment_reason: 'Stock correction'
      }

      const request = new NextRequest('http://localhost/api/inventory', {
        method: 'POST',
        body: JSON.stringify(requestBody)
      })

      const response = await postInventory(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.message).toBe('Inventory adjusted successfully')
      expect(InventoryService.adjustInventory).toHaveBeenCalledWith(
        mockInstitutionId,
        mockProductId,
        10,
        'Stock correction',
        undefined
      )
    })

    it('should create inventory batch', async () => {
      const mockBatch = {
        id: mockBatchId,
        institution_id: mockInstitutionId,
        product_id: mockProductId,
        qty_on_hand: 50,
        unit: 'لتر',
        received_date: '2024-01-10',
        source_type: 'purchase' as const,
        source_id: 'purchase-1',
        cost_per_unit: 5,
        created_at: new Date()
      }

      jest.spyOn(InventoryService, 'createBatch').mockResolvedValue(mockBatch)

      const requestBody = {
        institution_id: mockInstitutionId,
        product_id: mockProductId,
        qty: 50,
        unit: 'لتر',
        received_date: '2024-01-10',
        source_type: 'purchase',
        source_id: 'purchase-1',
        cost_per_unit: 5
      }

      const request = new NextRequest('http://localhost/api/inventory', {
        method: 'POST',
        body: JSON.stringify(requestBody)
      })

      const response = await postInventory(request)
      const data = await response.json()

      expect(response.status).toBe(201)
      expect(data.success).toBe(true)
      expect(data.data).toMatchObject({
        id: mockBatch.id,
        institution_id: mockBatch.institution_id,
        product_id: mockBatch.product_id,
        qty_on_hand: mockBatch.qty_on_hand,
        unit: mockBatch.unit
      })
    })
  })

  describe('Inventory Movements Integration', () => {
    it('should get filtered inventory movements', async () => {
      const mockMovements = {
        movements: [
          {
            id: 'mov-1',
            product_name: 'Test Product',
            movement_type: 'in' as const,
            qty: 50,
            unit: 'لتر',
            related_type: 'purchase',
            created_at: new Date()
          }
        ],
        total: 1
      }

      jest.spyOn(InventoryService, 'getMovementsWithFilters').mockReturnValue(mockMovements)

      const request = new NextRequest(`http://localhost/api/inventory/movements?institution_id=${mockInstitutionId}&movement_type=in`)
      const response = await getMovements(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.movements).toHaveLength(1)
      expect(data.data.movements[0]).toMatchObject({
        id: 'mov-1',
        product_name: 'Test Product',
        movement_type: 'in',
        qty: 50
      })
      expect(data.data.pagination.total).toBe(1)
    })

    it('should record inventory movement', async () => {
      const mockMovement = {
        id: 'mov-1',
        institution_id: mockInstitutionId,
        batch_id: mockBatchId,
        product_id: mockProductId,
        movement_type: 'out' as const,
        qty: 10,
        unit: 'لتر',
        related_type: 'sale' as const,
        related_id: 'sale-1',
        metadata: {},
        created_at: new Date()
      }

      jest.spyOn(InventoryService, 'recordMovement').mockReturnValue(mockMovement)

      const requestBody = {
        institution_id: mockInstitutionId,
        batch_id: mockBatchId,
        product_id: mockProductId,
        movement_type: 'out',
        qty: 10,
        unit: 'لتر',
        related_type: 'sale',
        related_id: 'sale-1'
      }

      const request = new NextRequest('http://localhost/api/inventory/movements', {
        method: 'POST',
        body: JSON.stringify(requestBody)
      })

      const response = await postMovements(request)
      const data = await response.json()

      expect(response.status).toBe(201)
      expect(data.success).toBe(true)
      expect(data.data).toMatchObject({
        id: mockMovement.id,
        institution_id: mockMovement.institution_id,
        product_id: mockMovement.product_id,
        movement_type: mockMovement.movement_type,
        qty: mockMovement.qty
      })
    })
  })

  describe('Inventory Batches Integration', () => {
    it('should get inventory batches for product', async () => {
      const mockStock = {
        total_qty: 100,
        total_value: 500,
        batches: [
          {
            id: mockBatchId,
            qty_on_hand: 100,
            cost_per_unit: 5,
            received_date: '2024-01-10',
            source_type: 'purchase',
            product_name: 'Test Product',
            created_at: new Date()
          }
        ]
      }

      jest.spyOn(InventoryService, 'getAvailableStock').mockReturnValue(mockStock)

      const request = new NextRequest(`http://localhost/api/inventory/batches?institution_id=${mockInstitutionId}&product_id=${mockProductId}`)
      const response = await getBatches(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toMatchObject({
        total_qty: mockStock.total_qty,
        total_value: mockStock.total_value
      })
      expect(data.data.batches).toHaveLength(1)
      expect(InventoryService.getAvailableStock).toHaveBeenCalledWith(mockInstitutionId, mockProductId)
    })
  })

  describe('Inventory Analysis Integration', () => {
    it('should get turnover analysis', async () => {
      const mockTurnover = [
        {
          product_id: mockProductId,
          product_name: 'Test Product',
          current_stock: 100,
          total_consumed: 50,
          total_received: 150,
          turnover_ratio: 0.5,
          days_of_supply: 60
        }
      ]

      jest.spyOn(InventoryService, 'getInventoryTurnover').mockReturnValue(mockTurnover)

      const request = new NextRequest(`http://localhost/api/inventory/analysis?institution_id=${mockInstitutionId}&type=turnover`)
      const response = await getAnalysis(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toEqual(mockTurnover)
    })

    it('should get low stock products', async () => {
      const mockLowStock = [
        {
          product_id: mockProductId,
          product_name: 'Test Product',
          category: 'raw_milk',
          current_qty: 5,
          threshold: 10
        }
      ]

      jest.spyOn(InventoryService, 'getLowStockProducts').mockReturnValue(mockLowStock)

      const request = new NextRequest(`http://localhost/api/inventory/analysis?institution_id=${mockInstitutionId}&type=low_stock&threshold=10`)
      const response = await getAnalysis(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toEqual(mockLowStock)
    })

    it('should get expiring batches', async () => {
      const mockExpiring = [
        {
          id: mockBatchId,
          product_name: 'Test Product',
          qty_on_hand: 20,
          expiry_date: '2024-01-15',
          days_to_expiry: 2,
          created_at: new Date()
        }
      ]

      jest.spyOn(InventoryService, 'getExpiringBatches').mockReturnValue(mockExpiring)

      const request = new NextRequest(`http://localhost/api/inventory/analysis?institution_id=${mockInstitutionId}&type=expiring&days_ahead=7`)
      const response = await getAnalysis(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toHaveLength(1)
      expect(data.data[0]).toMatchObject({
        id: mockExpiring[0].id,
        product_name: mockExpiring[0].product_name,
        qty_on_hand: mockExpiring[0].qty_on_hand,
        days_to_expiry: mockExpiring[0].days_to_expiry
      })
    })

    it('should get comprehensive analysis', async () => {
      const mockLowStock = []
      const mockExpiring = []
      const mockTurnover = []

      jest.spyOn(InventoryService, 'getLowStockProducts').mockReturnValue(mockLowStock)
      jest.spyOn(InventoryService, 'getExpiringBatches').mockReturnValue(mockExpiring)
      jest.spyOn(InventoryService, 'getInventoryTurnover').mockReturnValue(mockTurnover)

      const request = new NextRequest(`http://localhost/api/inventory/analysis?institution_id=${mockInstitutionId}`)
      const response = await getAnalysis(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toHaveProperty('low_stock')
      expect(data.data).toHaveProperty('expiring_batches')
      expect(data.data).toHaveProperty('turnover_analysis')
    })
  })

  describe('Inventory Reports Integration', () => {
    it('should generate stock summary report', async () => {
      const mockStockLevels = [
        {
          product_id: mockProductId,
          product_name: 'Test Product',
          category: 'raw_milk',
          unit: 'لتر',
          total_qty: 100,
          total_value: 500,
          batch_count: 2
        }
      ]

      jest.spyOn(InventoryService, 'getStockLevels').mockReturnValue(mockStockLevels)

      const request = new NextRequest(`http://localhost/api/inventory/reports?institution_id=${mockInstitutionId}&type=stock_summary`)
      const response = await getReports(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.title).toBe('تقرير ملخص المخزون')
      expect(data.data.data).toEqual(mockStockLevels)
      expect(data.data).toHaveProperty('generated_at')
    })

    it('should generate comprehensive inventory report', async () => {
      const mockStockLevels = []
      const mockLowStock = []
      const mockExpiring = []
      const mockTurnover = []

      jest.spyOn(InventoryService, 'getStockLevels').mockReturnValue(mockStockLevels)
      jest.spyOn(InventoryService, 'getLowStockProducts').mockReturnValue(mockLowStock)
      jest.spyOn(InventoryService, 'getExpiringBatches').mockReturnValue(mockExpiring)
      jest.spyOn(InventoryService, 'getInventoryTurnover').mockReturnValue(mockTurnover)

      const request = new NextRequest(`http://localhost/api/inventory/reports?institution_id=${mockInstitutionId}&type=comprehensive`)
      const response = await getReports(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.title).toBe('التقرير الشامل للمخزون')
      expect(data.data.summary).toHaveProperty('stock_levels')
      expect(data.data.summary).toHaveProperty('low_stock')
      expect(data.data.summary).toHaveProperty('expiring_batches')
      expect(data.data.summary).toHaveProperty('turnover_analysis')
    })

    it('should generate CSV report', async () => {
      const mockStockLevels = [
        {
          product_id: mockProductId,
          product_name: 'Test Product',
          total_qty: 100,
          total_value: 500
        }
      ]

      jest.spyOn(InventoryService, 'getStockLevels').mockReturnValue(mockStockLevels)

      const request = new NextRequest(`http://localhost/api/inventory/reports?institution_id=${mockInstitutionId}&type=stock_summary&format=csv`)
      const response = await getReports(request)

      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toBe('text/csv')
      expect(response.headers.get('content-disposition')).toContain('attachment')
      expect(response.headers.get('content-disposition')).toContain('inventory_report_stock_summary')
    })
  })

  describe('Inventory Alerts Integration', () => {
    it('should get all inventory alerts', async () => {
      const mockStockLevels = []
      const mockLowStock = []
      const mockExpiring = []

      jest.spyOn(InventoryService, 'getStockLevels').mockReturnValue(mockStockLevels)
      jest.spyOn(InventoryService, 'getLowStockProducts').mockReturnValue(mockLowStock)
      jest.spyOn(InventoryService, 'getExpiringBatches').mockReturnValue(mockExpiring)

      const request = new NextRequest(`http://localhost/api/inventory/alerts?institution_id=${mockInstitutionId}&type=all`)
      const response = await getAlerts(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toHaveProperty('summary')
      expect(data.data).toHaveProperty('alerts')
      expect(data.data).toHaveProperty('generated_at')
    })

    it('should get specific alert type', async () => {
      const mockLowStock = [
        {
          product_id: mockProductId,
          product_name: 'Test Product',
          category: 'raw_milk',
          current_qty: 5,
          threshold: 10
        }
      ]

      jest.spyOn(InventoryService, 'getLowStockProducts').mockReturnValue(mockLowStock)

      const request = new NextRequest(`http://localhost/api/inventory/alerts?institution_id=${mockInstitutionId}&type=low_stock&threshold=10`)
      const response = await getAlerts(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.type).toBe('low_stock')
      expect(data.data.count).toBe(1)
      expect(data.data.products).toEqual(mockLowStock)
    })
  })

  describe('Error Handling', () => {
    it('should handle missing institution ID', async () => {
      const request = new NextRequest('http://localhost/api/inventory')
      const response = await getInventory(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('MISSING_INSTITUTION_ID')
    })

    it('should handle service errors', async () => {
      jest.spyOn(InventoryService, 'getStockLevels').mockImplementation(() => {
        throw new Error('Database error')
      })

      const request = new NextRequest(`http://localhost/api/inventory?institution_id=${mockInstitutionId}`)
      const response = await getInventory(request)
      const data = await response.json()

      expect(response.status).toBe(500)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('INVENTORY_FETCH_FAILED')
    })

    it('should handle invalid adjustment data', async () => {
      const requestBody = {
        type: 'adjustment',
        institution_id: mockInstitutionId,
        product_id: mockProductId
        // Missing qty and reason
      }

      const request = new NextRequest('http://localhost/api/inventory', {
        method: 'POST',
        body: JSON.stringify(requestBody)
      })

      const response = await postInventory(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('MISSING_ADJUSTMENT_REASON')
    })
  })

  describe('Business Logic Integration', () => {
    it('should maintain data consistency during inventory operations', async () => {
      // This would test the actual business logic integration
      // For now, we'll test that the service methods are called correctly
      
      const mockBatch = {
        id: mockBatchId,
        institution_id: mockInstitutionId,
        product_id: mockProductId,
        qty_on_hand: 50,
        unit: 'لتر',
        received_date: '2024-01-10',
        source_type: 'purchase' as const,
        source_id: 'purchase-1',
        cost_per_unit: 5,
        created_at: new Date()
      }

      jest.spyOn(InventoryService, 'createBatch').mockResolvedValue(mockBatch)

      // Create batch should also create movement
      const requestBody = {
        institution_id: mockInstitutionId,
        product_id: mockProductId,
        qty: 50,
        unit: 'لتر',
        received_date: '2024-01-10',
        source_type: 'purchase',
        source_id: 'purchase-1',
        cost_per_unit: 5
      }

      const request = new NextRequest('http://localhost/api/inventory', {
        method: 'POST',
        body: JSON.stringify(requestBody)
      })

      const response = await postInventory(request)
      const data = await response.json()

      expect(response.status).toBe(201)
      expect(data.success).toBe(true)
      expect(InventoryService.createBatch).toHaveBeenCalledWith(
        mockInstitutionId,
        mockProductId,
        50,
        'لتر',
        '2024-01-10',
        'purchase',
        'purchase-1',
        5,
        undefined,
        undefined
      )
    })
  })
})