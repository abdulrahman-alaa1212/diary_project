import InventoryService from '../inventory'
import { createTables } from '@/lib/database'
import db from '@/lib/database'
import { generateId } from '@/lib/utils'

// Test data setup
const testInstitutionId = 'test-institution-1'
const testProductId = 'test-product-1'
const testSupplierId = 'test-supplier-1'

beforeAll(() => {
  // Create tables for testing
  createTables()
  
  // Clean up any existing test data first
  try {
    db.prepare('DELETE FROM inventory_movements WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM inventory_batches WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM products WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM suppliers WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM institutions WHERE id = ?').run(testInstitutionId)
  } catch (error) {
    // Ignore errors during cleanup
  }
  
  // Insert test data
  db.prepare(`
    INSERT OR REPLACE INTO institutions (id, name, type, metadata)
    VALUES (?, ?, ?, ?)
  `).run(testInstitutionId, 'Test Institution', 'factory', '{}')
  
  db.prepare(`
    INSERT OR REPLACE INTO products (id, institution_id, name, category, unit, price_per_unit)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(testProductId, testInstitutionId, 'Test Product', 'raw_milk', 'liter', 5.0)
  
  db.prepare(`
    INSERT OR REPLACE INTO suppliers (id, institution_id, name, contact, credit_limit, balance)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(testSupplierId, testInstitutionId, 'Test Supplier', '{}', 10000, 0)
})

afterAll(() => {
  // Clean up test data in correct order to avoid foreign key constraints
  try {
    db.prepare('DELETE FROM inventory_movements WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM inventory_batches WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM products WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM suppliers WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM institutions WHERE id = ?').run(testInstitutionId)
  } catch (error) {
    // Ignore cleanup errors
  }
})

beforeEach(() => {
  // Clean up inventory data before each test
  db.prepare('DELETE FROM inventory_movements WHERE institution_id = ?').run(testInstitutionId)
  db.prepare('DELETE FROM inventory_batches WHERE institution_id = ?').run(testInstitutionId)
})

describe('InventoryService', () => {
  describe('createBatch', () => {
    it('should create inventory batch successfully', async () => {
      const batch = await InventoryService.createBatch(
        testInstitutionId,
        testProductId,
        100,
        'liter',
        '2024-01-01',
        'purchase',
        'purchase-1',
        5.0,
        '2024-12-31'
      )

      expect(batch).toBeDefined()
      expect(batch.qty_on_hand).toBe(100)
      expect(batch.cost_per_unit).toBe(5.0)
      expect(batch.expiry_date).toBe('2024-12-31')
    })

    it('should create inventory movement when creating batch', async () => {
      await InventoryService.createBatch(
        testInstitutionId,
        testProductId,
        100,
        'liter',
        '2024-01-01',
        'purchase',
        'purchase-1',
        5.0
      )

      const movements = InventoryService.getMovements(testInstitutionId, testProductId)
      expect(movements).toHaveLength(1)
      expect(movements[0].movement_type).toBe('in')
      expect(movements[0].qty).toBe(100)
    })
  })

  describe('selectBatchesForConsumption', () => {
    beforeEach(async () => {
      // Create test batches with different dates
      await InventoryService.createBatch(
        testInstitutionId,
        testProductId,
        50,
        'liter',
        '2024-01-01',
        'purchase',
        'purchase-1',
        5.0,
        '2024-06-01'
      )
      
      await InventoryService.createBatch(
        testInstitutionId,
        testProductId,
        30,
        'liter',
        '2024-01-15',
        'purchase',
        'purchase-2',
        5.5,
        '2024-03-01'
      )
      
      await InventoryService.createBatch(
        testInstitutionId,
        testProductId,
        20,
        'liter',
        '2024-02-01',
        'purchase',
        'purchase-3',
        6.0,
        '2024-04-01'
      )
    })

    it('should select batches using FIFO method', () => {
      const consumption = InventoryService.selectBatchesForConsumption(
        testInstitutionId,
        testProductId,
        60,
        'FIFO'
      )

      expect(consumption).toHaveLength(2)
      expect(consumption[0].qty).toBe(50) // First batch (oldest)
      expect(consumption[1].qty).toBe(10) // Part of second batch
      expect(consumption[0].cost_per_unit).toBe(5.0)
      expect(consumption[1].cost_per_unit).toBe(5.5)
    })

    it('should select batches using FEFO method', () => {
      const consumption = InventoryService.selectBatchesForConsumption(
        testInstitutionId,
        testProductId,
        60,
        'FEFO'
      )

      expect(consumption).toHaveLength(3)
      // Should prioritize batch with earliest expiry (2024-03-01)
      expect(consumption[0].qty).toBe(30) // Batch with earliest expiry
      expect(consumption[1].qty).toBe(20) // Next earliest expiry
      expect(consumption[2].qty).toBe(10) // Remaining from latest expiry
      expect(consumption[0].cost_per_unit).toBe(5.5)
      expect(consumption[1].cost_per_unit).toBe(6.0)
      expect(consumption[2].cost_per_unit).toBe(5.0)
    })

    it('should return empty array when no batches available', () => {
      const consumption = InventoryService.selectBatchesForConsumption(
        testInstitutionId,
        'non-existent-product',
        10
      )

      expect(consumption).toHaveLength(0)
    })
  })

  describe('consumeInventory', () => {
    beforeEach(async () => {
      await InventoryService.createBatch(
        testInstitutionId,
        testProductId,
        100,
        'liter',
        '2024-01-01',
        'purchase',
        'purchase-1',
        5.0
      )
    })

    it('should consume inventory successfully', async () => {
      const result = await InventoryService.consumeInventory(
        testInstitutionId,
        testProductId,
        30,
        'production',
        'production-1',
        'FIFO'
      )

      expect(result.consumed).toHaveLength(1)
      expect(result.consumed[0].qty).toBe(30)
      expect(result.total_cost).toBe(150) // 30 * 5.0
      expect(result.weighted_avg_cost).toBe(5.0)
    })

    it('should throw error when insufficient inventory', async () => {
      await expect(
        InventoryService.consumeInventory(
          testInstitutionId,
          testProductId,
          150, // More than available
          'production',
          'production-1'
        )
      ).rejects.toThrow('Insufficient inventory')
    })

    it('should update batch quantities after consumption', async () => {
      await InventoryService.consumeInventory(
        testInstitutionId,
        testProductId,
        30,
        'production',
        'production-1'
      )

      const stock = InventoryService.getAvailableStock(testInstitutionId, testProductId)
      expect(stock.total_qty).toBe(70) // 100 - 30
    })

    it('should create inventory movements for consumption', async () => {
      await InventoryService.consumeInventory(
        testInstitutionId,
        testProductId,
        30,
        'production',
        'production-1'
      )

      const movements = InventoryService.getMovements(testInstitutionId, testProductId)
      const outMovements = movements.filter(m => m.movement_type === 'out')
      
      expect(outMovements).toHaveLength(1)
      expect(outMovements[0].qty).toBe(30)
      expect(outMovements[0].related_type).toBe('production')
    })
  })

  describe('getAvailableStock', () => {
    beforeEach(async () => {
      await InventoryService.createBatch(
        testInstitutionId,
        testProductId,
        50,
        'liter',
        '2024-01-01',
        'purchase',
        'purchase-1',
        5.0
      )
      
      await InventoryService.createBatch(
        testInstitutionId,
        testProductId,
        30,
        'liter',
        '2024-01-15',
        'purchase',
        'purchase-2',
        6.0
      )
    })

    it('should return correct stock totals', () => {
      const stock = InventoryService.getAvailableStock(testInstitutionId, testProductId)
      
      expect(stock.total_qty).toBe(80) // 50 + 30
      expect(stock.total_value).toBe(430) // (50 * 5.0) + (30 * 6.0)
      expect(stock.batches).toHaveLength(2)
    })

    it('should return zero for non-existent product', () => {
      const stock = InventoryService.getAvailableStock(testInstitutionId, 'non-existent')
      
      expect(stock.total_qty).toBe(0)
      expect(stock.total_value).toBe(0)
      expect(stock.batches).toHaveLength(0)
    })
  })

  describe('getStockLevels', () => {
    beforeEach(async () => {
      await InventoryService.createBatch(
        testInstitutionId,
        testProductId,
        100,
        'liter',
        '2024-01-01',
        'purchase',
        'purchase-1',
        5.0
      )
    })

    it('should return stock levels for all products', () => {
      const stockLevels = InventoryService.getStockLevels(testInstitutionId)
      
      expect(stockLevels).toHaveLength(1)
      expect(stockLevels[0].product_id).toBe(testProductId)
      expect(stockLevels[0].total_qty).toBe(100)
      expect(stockLevels[0].total_value).toBe(500)
      expect(stockLevels[0].batch_count).toBe(1)
    })
  })

  describe('adjustInventory', () => {
    beforeEach(async () => {
      await InventoryService.createBatch(
        testInstitutionId,
        testProductId,
        100,
        'liter',
        '2024-01-01',
        'purchase',
        'purchase-1',
        5.0
      )
    })

    it('should handle positive adjustment', async () => {
      await InventoryService.adjustInventory(
        testInstitutionId,
        testProductId,
        20,
        'Stock count correction'
      )

      const stock = InventoryService.getAvailableStock(testInstitutionId, testProductId)
      expect(stock.total_qty).toBe(120) // 100 + 20
    })

    it('should handle negative adjustment', async () => {
      await InventoryService.adjustInventory(
        testInstitutionId,
        testProductId,
        -20,
        'Damaged goods'
      )

      const stock = InventoryService.getAvailableStock(testInstitutionId, testProductId)
      expect(stock.total_qty).toBe(80) // 100 - 20
    })
  })

  describe('getStockAnalysis', () => {
    beforeEach(async () => {
      const today = new Date()
      const expiringSoon = new Date(today)
      expiringSoon.setDate(today.getDate() + 5)
      
      const expired = new Date(today)
      expired.setDate(today.getDate() - 5)

      await InventoryService.createBatch(
        testInstitutionId,
        testProductId,
        50,
        'liter',
        '2024-01-01',
        'purchase',
        'purchase-1',
        5.0,
        expiringSoon.toISOString().split('T')[0]
      )
      
      await InventoryService.createBatch(
        testInstitutionId,
        testProductId,
        30,
        'liter',
        '2024-01-15',
        'purchase',
        'purchase-2',
        6.0,
        expired.toISOString().split('T')[0]
      )
    })

    it('should provide comprehensive stock analysis', () => {
      const analysis = InventoryService.getStockAnalysis(testInstitutionId, testProductId)
      
      expect(analysis.current_stock).toBe(80)
      expect(analysis.total_value).toBe(430) // (50 * 5.0) + (30 * 6.0)
      expect(analysis.weighted_avg_cost).toBe(5.38) // 430 / 80 rounded
      expect(analysis.batch_count).toBe(2)
      expect(analysis.expiring_soon).toBe(50)
      expect(analysis.expired).toBe(30)
    })
  })

  describe('validateInventoryAvailability', () => {
    beforeEach(async () => {
      await InventoryService.createBatch(
        testInstitutionId,
        testProductId,
        100,
        'liter',
        '2024-01-01',
        'purchase',
        'purchase-1',
        5.0
      )
    })

    it('should validate sufficient inventory', () => {
      const validation = InventoryService.validateInventoryAvailability(
        testInstitutionId,
        [{ product_id: testProductId, qty: 50 }]
      )

      expect(validation.valid).toBe(true)
      expect(validation.issues).toHaveLength(0)
    })

    it('should identify insufficient inventory', () => {
      const validation = InventoryService.validateInventoryAvailability(
        testInstitutionId,
        [{ product_id: testProductId, qty: 150 }]
      )

      expect(validation.valid).toBe(false)
      expect(validation.issues).toHaveLength(1)
      expect(validation.issues[0].shortage).toBe(50) // 150 - 100
    })

    it('should handle multiple products', () => {
      const validation = InventoryService.validateInventoryAvailability(
        testInstitutionId,
        [
          { product_id: testProductId, qty: 50 },
          { product_id: 'non-existent', qty: 10 }
        ]
      )

      expect(validation.valid).toBe(false)
      expect(validation.issues).toHaveLength(1)
      expect(validation.issues[0].product_id).toBe('non-existent')
    })
  })

  describe('getInventoryTurnover', () => {
    beforeEach(async () => {
      // Create initial batch
      await InventoryService.createBatch(
        testInstitutionId,
        testProductId,
        200,
        'liter',
        '2024-01-01',
        'purchase',
        'purchase-1',
        5.0
      )

      // Simulate some consumption
      await InventoryService.consumeInventory(
        testInstitutionId,
        testProductId,
        50,
        'production',
        'production-1'
      )
    })

    it('should calculate inventory turnover', () => {
      const turnover = InventoryService.getInventoryTurnover(testInstitutionId, testProductId, 30)
      
      expect(turnover).toHaveLength(1)
      expect(turnover[0].product_id).toBe(testProductId)
      expect(turnover[0].current_stock).toBe(150) // 200 - 50
      expect(turnover[0].total_consumed).toBe(50)
      expect(turnover[0].turnover_ratio).toBe(0.33) // 50 / 150
    })
  })

  describe('getLowStockProducts', () => {
    beforeEach(async () => {
      await InventoryService.createBatch(
        testInstitutionId,
        testProductId,
        5, // Low stock
        'liter',
        '2024-01-01',
        'purchase',
        'purchase-1',
        5.0
      )
    })

    it('should identify low stock products', () => {
      const lowStock = InventoryService.getLowStockProducts(testInstitutionId, 10)
      
      expect(lowStock).toHaveLength(1)
      expect(lowStock[0].product_id).toBe(testProductId)
      expect(lowStock[0].current_qty).toBe(5)
      expect(lowStock[0].threshold).toBe(10)
    })

    it('should not return products above threshold', () => {
      const lowStock = InventoryService.getLowStockProducts(testInstitutionId, 3)
      
      expect(lowStock).toHaveLength(0)
    })
  })

  describe('getExpiringBatches', () => {
    beforeEach(async () => {
      const tomorrow = new Date()
      tomorrow.setDate(tomorrow.getDate() + 1)

      await InventoryService.createBatch(
        testInstitutionId,
        testProductId,
        50,
        'liter',
        '2024-01-01',
        'purchase',
        'purchase-1',
        5.0,
        tomorrow.toISOString().split('T')[0]
      )
    })

    it('should identify expiring batches', () => {
      const expiring = InventoryService.getExpiringBatches(testInstitutionId, 7)
      
      expect(expiring).toHaveLength(1)
      expect(expiring[0].product_id).toBe(testProductId)
      expect(expiring[0].days_to_expiry).toBeGreaterThanOrEqual(0)
      expect(expiring[0].days_to_expiry).toBeLessThanOrEqual(2)
    })
  })

  describe('getMovementsWithFilters', () => {
    beforeEach(async () => {
      await InventoryService.createBatch(
        testInstitutionId,
        testProductId,
        100,
        'liter',
        '2024-01-01',
        'purchase',
        'purchase-1',
        5.0
      )

      await InventoryService.consumeInventory(
        testInstitutionId,
        testProductId,
        30,
        'production',
        'production-1'
      )
    })

    it('should filter movements by type', () => {
      const result = InventoryService.getMovementsWithFilters(testInstitutionId, {
        movement_type: 'out'
      })
      
      expect(result.movements).toHaveLength(1)
      expect(result.movements[0].movement_type).toBe('out')
      expect(result.total).toBe(1)
    })

    it('should filter movements by product', () => {
      const result = InventoryService.getMovementsWithFilters(testInstitutionId, {
        product_id: testProductId
      })
      
      expect(result.movements).toHaveLength(2) // 1 in + 1 out
      expect(result.total).toBe(2)
    })

    it('should support pagination', () => {
      const result = InventoryService.getMovementsWithFilters(testInstitutionId, {
        limit: 1,
        offset: 0
      })
      
      expect(result.movements).toHaveLength(1)
      expect(result.total).toBe(2)
    })
  })
})