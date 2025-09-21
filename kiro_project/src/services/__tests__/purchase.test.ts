import PurchaseService from '../purchase'
import InventoryService from '../inventory'
import { createTables } from '@/lib/database'
import db from '@/lib/database'
import { generateId } from '@/lib/utils'

// Test data setup
const testInstitutionId = 'test-institution-1'
const testSupplierId = 'test-supplier-1'
const testProductId1 = 'test-product-1'
const testProductId2 = 'test-product-2'

beforeAll(() => {
  // Create tables for testing
  createTables()
  
  // Clean up any existing test data first
  try {
    db.prepare('DELETE FROM purchase_items WHERE purchase_id IN (SELECT id FROM purchases WHERE institution_id = ?)').run(testInstitutionId)
    db.prepare('DELETE FROM purchases WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM accounts_payable WHERE institution_id = ?').run(testInstitutionId)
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
    INSERT OR REPLACE INTO suppliers (id, institution_id, name, contact, credit_limit, balance)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(testSupplierId, testInstitutionId, 'Test Supplier', '{}', 10000, 0)
  
  db.prepare(`
    INSERT OR REPLACE INTO products (id, institution_id, name, category, unit, price_per_unit)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(testProductId1, testInstitutionId, 'Raw Milk', 'raw_milk', 'liter', 5.0)
  
  db.prepare(`
    INSERT OR REPLACE INTO products (id, institution_id, name, category, unit, price_per_unit)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(testProductId2, testInstitutionId, 'Cream', 'cream', 'kg', 15.0)
})

afterAll(() => {
  // Clean up test data in correct order to avoid foreign key constraints
  try {
    db.prepare('DELETE FROM purchase_items WHERE purchase_id IN (SELECT id FROM purchases WHERE institution_id = ?)').run(testInstitutionId)
    db.prepare('DELETE FROM purchases WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM accounts_payable WHERE institution_id = ?').run(testInstitutionId)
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
  // Clean up purchase data before each test
  db.prepare('DELETE FROM purchase_items WHERE purchase_id IN (SELECT id FROM purchases WHERE institution_id = ?)').run(testInstitutionId)
  db.prepare('DELETE FROM purchases WHERE institution_id = ?').run(testInstitutionId)
  db.prepare('DELETE FROM accounts_payable WHERE institution_id = ?').run(testInstitutionId)
  db.prepare('DELETE FROM inventory_movements WHERE institution_id = ?').run(testInstitutionId)
  db.prepare('DELETE FROM inventory_batches WHERE institution_id = ?').run(testInstitutionId)
  
  // Reset supplier balance
  db.prepare('UPDATE suppliers SET balance = 0 WHERE id = ?').run(testSupplierId)
})

describe('PurchaseService', () => {
  describe('create', () => {
    it('should create purchase successfully', async () => {
      const purchaseData = {
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [
          { product_id: testProductId1, qty: 100, unit_price: 5.0 },
          { product_id: testProductId2, qty: 20, unit_price: 15.0 }
        ]
      }

      const purchase = await PurchaseService.create(purchaseData)

      expect(purchase).toBeDefined()
      expect(purchase.total).toBe(800) // (100 * 5.0) + (20 * 15.0)
      expect(purchase.status).toBe('pending')
      expect(purchase.items).toHaveLength(2)
    })

    it('should update supplier balance when creating purchase', async () => {
      const purchaseData = {
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [
          { product_id: testProductId1, qty: 100, unit_price: 5.0 }
        ]
      }

      await PurchaseService.create(purchaseData)

      const supplier = db.prepare('SELECT balance FROM suppliers WHERE id = ?').get(testSupplierId) as any
      expect(supplier.balance).toBe(500) // 100 * 5.0
    })

    it('should create accounts payable entry', async () => {
      const purchaseData = {
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [
          { product_id: testProductId1, qty: 100, unit_price: 5.0 }
        ]
      }

      const purchase = await PurchaseService.create(purchaseData)

      const accountsPayable = db.prepare(`
        SELECT * FROM accounts_payable WHERE ref_id = ?
      `).get(purchase.id) as any

      expect(accountsPayable).toBeDefined()
      expect(accountsPayable.amount).toBe(500)
      expect(accountsPayable.status).toBe('pending')
    })

    it('should calculate total correctly', async () => {
      const purchaseData = {
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [
          { product_id: testProductId1, qty: 50, unit_price: 4.5 },
          { product_id: testProductId2, qty: 10, unit_price: 12.75 }
        ]
      }

      const purchase = await PurchaseService.create(purchaseData)
      expect(purchase.total).toBe(352.5) // (50 * 4.5) + (10 * 12.75)
    })
  })

  describe('markReceived', () => {
    let purchaseId: string

    beforeEach(async () => {
      const purchaseData = {
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [
          { product_id: testProductId1, qty: 100, unit_price: 5.0 },
          { product_id: testProductId2, qty: 20, unit_price: 15.0 }
        ]
      }
      const purchase = await PurchaseService.create(purchaseData)
      purchaseId = purchase.id
    })

    it('should mark purchase as received', async () => {
      await PurchaseService.markReceived(purchaseId)

      const purchase = PurchaseService.getById(purchaseId)
      expect(purchase?.status).toBe('received')
      expect(purchase?.received_at).toBeDefined()
    })

    it('should create inventory batches when marking as received', async () => {
      await PurchaseService.markReceived(purchaseId)

      const batches = db.prepare(`
        SELECT * FROM inventory_batches 
        WHERE source_type = 'purchase' AND source_id = ?
      `).all(purchaseId) as any[]

      expect(batches).toHaveLength(2)
      expect(batches.find(b => b.product_id === testProductId1)?.qty_on_hand).toBe(100)
      expect(batches.find(b => b.product_id === testProductId2)?.qty_on_hand).toBe(20)
    })

    it('should create inventory movements when marking as received', async () => {
      await PurchaseService.markReceived(purchaseId)

      const movements = db.prepare(`
        SELECT * FROM inventory_movements 
        WHERE related_type = 'purchase' AND related_id = ?
      `).all(purchaseId) as any[]

      expect(movements).toHaveLength(2)
      expect(movements.every(m => m.movement_type === 'in')).toBe(true)
    })

    it('should throw error if purchase already received', async () => {
      await PurchaseService.markReceived(purchaseId)

      await expect(PurchaseService.markReceived(purchaseId))
        .rejects.toThrow('Purchase already marked as received')
    })

    it('should throw error if purchase not found', async () => {
      await expect(PurchaseService.markReceived('non-existent'))
        .rejects.toThrow('Purchase not found')
    })
  })

  describe('recordPayment', () => {
    let purchaseId: string

    beforeEach(async () => {
      const purchaseData = {
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [
          { product_id: testProductId1, qty: 100, unit_price: 5.0 }
        ]
      }
      const purchase = await PurchaseService.create(purchaseData)
      purchaseId = purchase.id
    })

    it('should record partial payment', async () => {
      await PurchaseService.recordPayment(purchaseId, 200)

      const purchase = PurchaseService.getById(purchaseId)
      expect(purchase?.paid).toBe(200)
      expect(purchase?.status).toBe('partially_paid')
    })

    it('should record full payment', async () => {
      await PurchaseService.recordPayment(purchaseId, 500)

      const purchase = PurchaseService.getById(purchaseId)
      expect(purchase?.paid).toBe(500)
      expect(purchase?.status).toBe('paid')
    })

    it('should update supplier balance when recording payment', async () => {
      await PurchaseService.recordPayment(purchaseId, 200)

      const supplier = db.prepare('SELECT balance FROM suppliers WHERE id = ?').get(testSupplierId) as any
      expect(supplier.balance).toBe(300) // 500 - 200
    })

    it('should update accounts payable when recording payment', async () => {
      await PurchaseService.recordPayment(purchaseId, 200)

      const accountsPayable = db.prepare(`
        SELECT * FROM accounts_payable WHERE ref_id = ?
      `).get(purchaseId) as any

      expect(accountsPayable.paid).toBe(200)
      expect(accountsPayable.status).toBe('pending')
    })

    it('should mark accounts payable as paid when fully paid', async () => {
      await PurchaseService.recordPayment(purchaseId, 500)

      const accountsPayable = db.prepare(`
        SELECT * FROM accounts_payable WHERE ref_id = ?
      `).get(purchaseId) as any

      expect(accountsPayable.paid).toBe(500)
      expect(accountsPayable.status).toBe('paid')
    })

    it('should throw error if payment exceeds total', async () => {
      await expect(PurchaseService.recordPayment(purchaseId, 600))
        .rejects.toThrow('Payment amount exceeds purchase total')
    })

    it('should handle multiple payments', async () => {
      await PurchaseService.recordPayment(purchaseId, 200)
      await PurchaseService.recordPayment(purchaseId, 300)

      const purchase = PurchaseService.getById(purchaseId)
      expect(purchase?.paid).toBe(500)
      expect(purchase?.status).toBe('paid')
    })
  })

  describe('getById', () => {
    let purchaseId: string

    beforeEach(async () => {
      const purchaseData = {
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [
          { product_id: testProductId1, qty: 100, unit_price: 5.0 }
        ]
      }
      const purchase = await PurchaseService.create(purchaseData)
      purchaseId = purchase.id
    })

    it('should return purchase with items and supplier name', () => {
      const purchase = PurchaseService.getById(purchaseId)

      expect(purchase).toBeDefined()
      expect(purchase?.items).toHaveLength(1)
      expect(purchase?.supplier_name).toBe('Test Supplier')
      expect(purchase?.items?.[0].product_name).toBe('Raw Milk')
    })

    it('should return null for non-existent purchase', () => {
      const purchase = PurchaseService.getById('non-existent')
      expect(purchase).toBeNull()
    })
  })

  describe('getByInstitution', () => {
    beforeEach(async () => {
      // Create multiple purchases
      for (let i = 1; i <= 3; i++) {
        const purchaseData = {
          institution_id: testInstitutionId,
          supplier_id: testSupplierId,
          date: `2024-01-0${i}`,
          items: [
            { product_id: testProductId1, qty: 100 * i, unit_price: 5.0 }
          ]
        }
        await PurchaseService.create(purchaseData)
      }
    })

    it('should return purchases for institution', () => {
      const purchases = PurchaseService.getByInstitution(testInstitutionId)

      expect(purchases).toHaveLength(3)
      expect(purchases.every(p => p.institution_id === testInstitutionId)).toBe(true)
      expect(purchases.every(p => p.supplier_name === 'Test Supplier')).toBe(true)
    })

    it('should return purchases ordered by date descending', () => {
      const purchases = PurchaseService.getByInstitution(testInstitutionId)

      expect(purchases[0].date).toBe('2024-01-03')
      expect(purchases[1].date).toBe('2024-01-02')
      expect(purchases[2].date).toBe('2024-01-01')
    })

    it('should support pagination', () => {
      const purchases = PurchaseService.getByInstitution(testInstitutionId, 2, 1)
      expect(purchases).toHaveLength(2)
    })
  })

  describe('getBySupplier', () => {
    beforeEach(async () => {
      // Create purchases for the supplier
      for (let i = 1; i <= 2; i++) {
        const purchaseData = {
          institution_id: testInstitutionId,
          supplier_id: testSupplierId,
          date: `2024-01-0${i}`,
          items: [
            { product_id: testProductId1, qty: 100, unit_price: 5.0 }
          ]
        }
        await PurchaseService.create(purchaseData)
      }
    })

    it('should return purchases for supplier', () => {
      const purchases = PurchaseService.getBySupplier(testSupplierId)

      expect(purchases).toHaveLength(2)
      expect(purchases.every(p => p.supplier_id === testSupplierId)).toBe(true)
    })
  })

  describe('getByDateRange', () => {
    beforeEach(async () => {
      // Create purchases with different dates
      const dates = ['2024-01-01', '2024-01-15', '2024-02-01']
      for (const date of dates) {
        const purchaseData = {
          institution_id: testInstitutionId,
          supplier_id: testSupplierId,
          date,
          items: [
            { product_id: testProductId1, qty: 100, unit_price: 5.0 }
          ]
        }
        await PurchaseService.create(purchaseData)
      }
    })

    it('should return purchases within date range', () => {
      const purchases = PurchaseService.getByDateRange(
        testInstitutionId,
        '2024-01-01',
        '2024-01-31'
      )

      expect(purchases).toHaveLength(2)
      expect(purchases.every(p => p.date <= '2024-01-31')).toBe(true)
    })
  })

  describe('getStatistics', () => {
    beforeEach(async () => {
      // Create purchases with different statuses
      const purchaseData1 = {
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [{ product_id: testProductId1, qty: 100, unit_price: 5.0 }]
      }
      const purchase1 = await PurchaseService.create(purchaseData1)
      await PurchaseService.markReceived(purchase1.id)
      await PurchaseService.recordPayment(purchase1.id, 300)

      const purchaseData2 = {
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-02',
        items: [{ product_id: testProductId2, qty: 20, unit_price: 15.0 }]
      }
      await PurchaseService.create(purchaseData2)
    })

    it('should return correct statistics', () => {
      const stats = PurchaseService.getStatistics(testInstitutionId)

      expect(stats.total_purchases).toBe(2)
      expect(stats.total_amount).toBe(800) // 500 + 300
      expect(stats.total_paid).toBe(300)
      expect(stats.pending_amount).toBe(500) // 800 - 300
      expect(stats.received_count).toBe(1)
      expect(stats.pending_count).toBe(1)
    })

    it('should filter by date range', () => {
      const stats = PurchaseService.getStatistics(testInstitutionId, {
        from: '2024-01-01',
        to: '2024-01-01'
      })

      expect(stats.total_purchases).toBe(1)
      expect(stats.total_amount).toBe(500)
    })
  })

  describe('validate', () => {
    it('should validate valid purchase data', () => {
      const purchaseData = {
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [
          { product_id: testProductId1, qty: 100, unit_price: 5.0 }
        ]
      }

      const errors = PurchaseService.validate(purchaseData)
      expect(errors).toHaveLength(0)
    })

    it('should return errors for missing required fields', () => {
      const purchaseData = {
        institution_id: '',
        supplier_id: '',
        date: '',
        items: []
      }

      const errors = PurchaseService.validate(purchaseData)
      expect(errors).toContain('Supplier is required')
      expect(errors).toContain('Date is required')
      expect(errors).toContain('At least one item is required')
    })

    it('should validate item data', () => {
      const purchaseData = {
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [
          { product_id: '', qty: 0, unit_price: -5 }
        ]
      }

      const errors = PurchaseService.validate(purchaseData)
      expect(errors).toContain('Item 1: Product is required')
      expect(errors).toContain('Item 1: Quantity must be greater than 0')
      expect(errors).toContain('Item 1: Unit price cannot be negative')
    })
  })

  describe('delete', () => {
    let purchaseId: string

    beforeEach(async () => {
      const purchaseData = {
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [
          { product_id: testProductId1, qty: 100, unit_price: 5.0 }
        ]
      }
      const purchase = await PurchaseService.create(purchaseData)
      purchaseId = purchase.id
    })

    it('should delete pending purchase', async () => {
      await PurchaseService.delete(purchaseId)

      const purchase = PurchaseService.getById(purchaseId)
      expect(purchase).toBeNull()
    })

    it('should restore supplier balance when deleting', async () => {
      await PurchaseService.delete(purchaseId)

      const supplier = db.prepare('SELECT balance FROM suppliers WHERE id = ?').get(testSupplierId) as any
      expect(supplier.balance).toBe(0)
    })

    it('should delete related accounts payable', async () => {
      await PurchaseService.delete(purchaseId)

      const accountsPayable = db.prepare(`
        SELECT * FROM accounts_payable WHERE ref_id = ?
      `).get(purchaseId)

      expect(accountsPayable).toBeUndefined()
    })

    it('should throw error when deleting received purchase', async () => {
      await PurchaseService.markReceived(purchaseId)

      await expect(PurchaseService.delete(purchaseId))
        .rejects.toThrow('Cannot delete received purchase')
    })

    it('should throw error when purchase not found', async () => {
      await expect(PurchaseService.delete('non-existent'))
        .rejects.toThrow('Purchase not found')
    })
  })

  describe('integration with inventory', () => {
    let purchaseId: string

    beforeEach(async () => {
      const purchaseData = {
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [
          { product_id: testProductId1, qty: 100, unit_price: 5.0 },
          { product_id: testProductId2, qty: 20, unit_price: 15.0 }
        ]
      }
      const purchase = await PurchaseService.create(purchaseData)
      purchaseId = purchase.id
    })

    it('should create correct inventory batches when received', async () => {
      await PurchaseService.markReceived(purchaseId)

      const stock1 = InventoryService.getAvailableStock(testInstitutionId, testProductId1)
      const stock2 = InventoryService.getAvailableStock(testInstitutionId, testProductId2)

      expect(stock1.total_qty).toBe(100)
      expect(stock1.total_value).toBe(500) // 100 * 5.0
      expect(stock2.total_qty).toBe(20)
      expect(stock2.total_value).toBe(300) // 20 * 15.0
    })

    it('should maintain correct cost per unit in inventory', async () => {
      await PurchaseService.markReceived(purchaseId)

      const batches = db.prepare(`
        SELECT * FROM inventory_batches 
        WHERE source_type = 'purchase' AND source_id = ?
      `).all(purchaseId) as any[]

      const batch1 = batches.find(b => b.product_id === testProductId1)
      const batch2 = batches.find(b => b.product_id === testProductId2)

      expect(batch1.cost_per_unit).toBe(5.0)
      expect(batch2.cost_per_unit).toBe(15.0)
    })
  })

  describe('workflow integration', () => {
    it('should handle complete purchase workflow', async () => {
      // 1. Create purchase
      const purchaseData = {
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [
          { product_id: testProductId1, qty: 100, unit_price: 5.0 }
        ]
      }
      const purchase = await PurchaseService.create(purchaseData)
      expect(purchase.status).toBe('pending')

      // 2. Mark as received
      await PurchaseService.markReceived(purchase.id)
      const receivedPurchase = PurchaseService.getById(purchase.id)
      expect(receivedPurchase?.status).toBe('received')

      // 3. Record partial payment
      await PurchaseService.recordPayment(purchase.id, 200)
      const partiallyPaidPurchase = PurchaseService.getById(purchase.id)
      expect(partiallyPaidPurchase?.status).toBe('partially_paid')

      // 4. Record final payment
      await PurchaseService.recordPayment(purchase.id, 300)
      const paidPurchase = PurchaseService.getById(purchase.id)
      expect(paidPurchase?.status).toBe('paid')

      // 5. Verify inventory was created
      const stock = InventoryService.getAvailableStock(testInstitutionId, testProductId1)
      expect(stock.total_qty).toBe(100)

      // 6. Verify supplier balance is correct
      const supplier = db.prepare('SELECT balance FROM suppliers WHERE id = ?').get(testSupplierId) as any
      expect(supplier.balance).toBe(0) // Fully paid
    })
  })
})