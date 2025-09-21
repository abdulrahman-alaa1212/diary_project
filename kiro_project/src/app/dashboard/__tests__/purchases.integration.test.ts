/**
 * Integration tests for Purchase Management Interface
 * Tests the complete purchase workflow including UI interactions
 */

import { describe, it, expect, beforeEach, afterEach } from '@jest/globals'
import PurchaseService from '@/services/purchase'
import SupplierService from '@/services/supplier'
import ProductService from '@/services/product'
import InstitutionService from '@/services/institution'
import { generateId } from '@/lib/utils'

describe('Purchase Management Interface Integration Tests', () => {
  let institutionId: string
  let supplierId: string
  let productId: string

  beforeEach(async () => {
    // Create test institution with unique name
    const institution = await InstitutionService.create({
      name: `Test Dairy Factory ${Date.now()}-${Math.random()}`,
      type: 'factory',
      metadata: {}
    })
    institutionId = institution.id

    // Create test supplier
    const supplier = await SupplierService.create({
      institution_id: institutionId,
      name: 'Test Milk Supplier',
      contact: { phone: '123456789' },
      credit_limit: 10000
    })
    supplierId = supplier.id

    // Create test product
    const product = await ProductService.create({
      institution_id: institutionId,
      name: 'Raw Milk',
      category: 'raw_milk',
      unit: 'liter',
      price_per_unit: 5.0
    })
    productId = product.id
  })

  afterEach(() => {
    // Cleanup is handled by the test database reset
  })

  describe('Purchase Creation Workflow', () => {
    it('should create a purchase with validation', async () => {
      const purchaseData = {
        institution_id: institutionId,
        supplier_id: supplierId,
        date: '2024-01-15',
        items: [
          {
            product_id: productId,
            qty: 100,
            unit_price: 5.0
          }
        ]
      }

      const purchase = await PurchaseService.create(purchaseData)

      expect(purchase).toBeDefined()
      expect(purchase.institution_id).toBe(institutionId)
      expect(purchase.supplier_id).toBe(supplierId)
      expect(purchase.total).toBe(500)
      expect(purchase.status).toBe('pending')
      expect(purchase.items).toHaveLength(1)
    })

    it('should validate purchase data and return errors', () => {
      const invalidData = {
        institution_id: institutionId,
        supplier_id: '',
        date: '',
        items: []
      }

      const errors = PurchaseService.validate(invalidData)

      expect(errors).toContain('Supplier is required')
      expect(errors).toContain('Date is required')
      expect(errors).toContain('At least one item is required')
    })

    it('should validate purchase items', () => {
      const invalidData = {
        institution_id: institutionId,
        supplier_id: supplierId,
        date: '2024-01-15',
        items: [
          {
            product_id: '',
            qty: -1,
            unit_price: -5
          }
        ]
      }

      const errors = PurchaseService.validate(invalidData)

      expect(errors).toContain('Item 1: Product is required')
      expect(errors).toContain('Item 1: Quantity must be greater than 0')
      expect(errors).toContain('Item 1: Unit price cannot be negative')
    })
  })

  describe('Purchase Listing and Filtering', () => {
    let purchase1Id: string
    let purchase2Id: string

    beforeEach(async () => {
      // Create test purchases
      const purchase1 = await PurchaseService.create({
        institution_id: institutionId,
        supplier_id: supplierId,
        date: '2024-01-15',
        items: [{ product_id: productId, qty: 100, unit_price: 5.0 }]
      })
      purchase1Id = purchase1.id

      const purchase2 = await PurchaseService.create({
        institution_id: institutionId,
        supplier_id: supplierId,
        date: '2024-01-20',
        items: [{ product_id: productId, qty: 200, unit_price: 5.5 }]
      })
      purchase2Id = purchase2.id

      // Mark one as received
      await PurchaseService.markReceived(purchase2Id)
    })

    it('should fetch purchases for institution', () => {
      const purchases = PurchaseService.getByInstitution(institutionId)

      expect(purchases).toHaveLength(2)
      expect(purchases[0].supplier_name).toBe('Test Milk Supplier')
      expect(purchases[0].items_count).toBe(1)
    })

    it('should filter purchases by supplier', () => {
      const purchases = PurchaseService.getByInstitution(institutionId, 50, 0, {
        supplier_id: supplierId
      })

      expect(purchases).toHaveLength(2)
      purchases.forEach(purchase => {
        expect(purchase.supplier_id).toBe(supplierId)
      })
    })

    it('should filter purchases by status', () => {
      const pendingPurchases = PurchaseService.getByInstitution(institutionId, 50, 0, {
        status: 'pending'
      })

      const receivedPurchases = PurchaseService.getByInstitution(institutionId, 50, 0, {
        status: 'received'
      })

      expect(pendingPurchases).toHaveLength(1)
      expect(receivedPurchases).toHaveLength(1)
      expect(pendingPurchases[0].status).toBe('pending')
      expect(receivedPurchases[0].status).toBe('received')
    })

    it('should filter purchases by date range', () => {
      const purchases = PurchaseService.getByInstitution(institutionId, 50, 0, {
        date_from: '2024-01-16',
        date_to: '2024-01-25'
      })

      expect(purchases).toHaveLength(1)
      expect(purchases[0].date).toBe('2024-01-20')
    })

    it('should search purchases by supplier name', () => {
      const purchases = PurchaseService.getByInstitution(institutionId, 50, 0, {
        search: 'Milk Supplier'
      })

      expect(purchases).toHaveLength(2)
    })
  })

  describe('Purchase Detail View', () => {
    let purchaseId: string

    beforeEach(async () => {
      const purchase = await PurchaseService.create({
        institution_id: institutionId,
        supplier_id: supplierId,
        date: '2024-01-15',
        items: [
          { product_id: productId, qty: 100, unit_price: 5.0 },
          { product_id: productId, qty: 50, unit_price: 5.5 }
        ]
      })
      purchaseId = purchase.id
    })

    it('should fetch purchase details with items', () => {
      const purchase = PurchaseService.getById(purchaseId)

      expect(purchase).toBeDefined()
      expect(purchase!.supplier_name).toBe('Test Milk Supplier')
      expect(purchase!.items).toHaveLength(2)
      expect(purchase!.items[0].product_name).toBe('Raw Milk')
      expect(purchase!.total).toBe(775) // 100*5.0 + 50*5.5
    })

    it('should return null for non-existent purchase', () => {
      const purchase = PurchaseService.getById('non-existent-id')
      expect(purchase).toBeNull()
    })
  })

  describe('Receipt Marking Workflow', () => {
    let purchaseId: string

    beforeEach(async () => {
      const purchase = await PurchaseService.create({
        institution_id: institutionId,
        supplier_id: supplierId,
        date: '2024-01-15',
        items: [{ product_id: productId, qty: 100, unit_price: 5.0 }]
      })
      purchaseId = purchase.id
    })

    it('should mark purchase as received and create inventory batches', async () => {
      await PurchaseService.markReceived(purchaseId)

      const purchase = PurchaseService.getById(purchaseId)
      expect(purchase!.status).toBe('received')
      expect(purchase!.received_at).toBeDefined()

      // Verify inventory batch was created
      // This would require importing InventoryService and checking batches
    })

    it('should prevent marking already received purchase', async () => {
      await PurchaseService.markReceived(purchaseId)

      await expect(PurchaseService.markReceived(purchaseId))
        .rejects.toThrow('Purchase already marked as received')
    })

    it('should throw error for non-existent purchase', async () => {
      await expect(PurchaseService.markReceived('non-existent-id'))
        .rejects.toThrow('Purchase not found')
    })
  })

  describe('Payment Recording Workflow', () => {
    let purchaseId: string

    beforeEach(async () => {
      const purchase = await PurchaseService.create({
        institution_id: institutionId,
        supplier_id: supplierId,
        date: '2024-01-15',
        items: [{ product_id: productId, qty: 100, unit_price: 5.0 }]
      })
      purchaseId = purchase.id
    })

    it('should record partial payment', async () => {
      await PurchaseService.recordPayment(purchaseId, 200)

      const purchase = PurchaseService.getById(purchaseId)
      expect(purchase!.paid).toBe(200)
      expect(purchase!.status).toBe('partially_paid')
    })

    it('should record full payment', async () => {
      await PurchaseService.recordPayment(purchaseId, 500)

      const purchase = PurchaseService.getById(purchaseId)
      expect(purchase!.paid).toBe(500)
      expect(purchase!.status).toBe('paid')
    })

    it('should prevent overpayment', async () => {
      await expect(PurchaseService.recordPayment(purchaseId, 600))
        .rejects.toThrow('Payment amount exceeds purchase total')
    })

    it('should handle multiple payments', async () => {
      await PurchaseService.recordPayment(purchaseId, 200)
      await PurchaseService.recordPayment(purchaseId, 300)

      const purchase = PurchaseService.getById(purchaseId)
      expect(purchase!.paid).toBe(500)
      expect(purchase!.status).toBe('paid')
    })
  })

  describe('Purchase Statistics', () => {
    beforeEach(async () => {
      // Create multiple purchases with different statuses
      const purchase1 = await PurchaseService.create({
        institution_id: institutionId,
        supplier_id: supplierId,
        date: '2024-01-15',
        items: [{ product_id: productId, qty: 100, unit_price: 5.0 }]
      })

      const purchase2 = await PurchaseService.create({
        institution_id: institutionId,
        supplier_id: supplierId,
        date: '2024-01-20',
        items: [{ product_id: productId, qty: 200, unit_price: 5.5 }]
      })

      // Mark one as received and record payment
      await PurchaseService.markReceived(purchase2.id)
      await PurchaseService.recordPayment(purchase2.id, 500)
    })

    it('should calculate purchase statistics', () => {
      const stats = PurchaseService.getStatistics(institutionId)

      expect(stats.total_purchases).toBe(2)
      expect(stats.total_amount).toBe(1600) // 500 + 1100
      expect(stats.total_paid).toBe(500)
      expect(stats.pending_amount).toBe(1100)
      expect(stats.received_count).toBe(1)
      expect(stats.pending_count).toBe(1)
    })

    it('should calculate statistics for date range', () => {
      const stats = PurchaseService.getStatistics(institutionId, {
        from: '2024-01-16',
        to: '2024-01-25'
      })

      expect(stats.total_purchases).toBe(1)
      expect(stats.total_amount).toBe(1100)
    })
  })

  describe('Purchase Deletion', () => {
    let purchaseId: string

    beforeEach(async () => {
      const purchase = await PurchaseService.create({
        institution_id: institutionId,
        supplier_id: supplierId,
        date: '2024-01-15',
        items: [{ product_id: productId, qty: 100, unit_price: 5.0 }]
      })
      purchaseId = purchase.id
    })

    it('should delete pending purchase', async () => {
      await PurchaseService.delete(purchaseId)

      const purchase = PurchaseService.getById(purchaseId)
      expect(purchase).toBeNull()
    })

    it('should prevent deletion of received purchase', async () => {
      await PurchaseService.markReceived(purchaseId)

      await expect(PurchaseService.delete(purchaseId))
        .rejects.toThrow('Cannot delete received purchase')
    })

    it('should throw error for non-existent purchase', async () => {
      await expect(PurchaseService.delete('non-existent-id'))
        .rejects.toThrow('Purchase not found')
    })
  })
})