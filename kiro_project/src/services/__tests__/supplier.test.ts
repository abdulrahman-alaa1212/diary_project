import { describe, it, expect, beforeEach, afterEach } from '@jest/globals'
import SupplierService, { CreateSupplierRequest } from '../supplier'
import InstitutionService from '../institution'
import PurchaseService from '../purchase'
import ProductService from '../product'
import db from '@/lib/database'

describe('SupplierService', () => {
  let testInstitutionId: string
  let testSupplierId: string

  beforeEach(async () => {
    // Create test institution with unique name
    const institution = await InstitutionService.create({
      name: `Test Dairy Factory ${Date.now()}-${Math.random()}`,
      type: 'factory',
      metadata: {}
    })
    testInstitutionId = institution.id
  })

  afterEach(() => {
    // Clean up test data in correct order to respect foreign key constraints
    const deletePurchaseItems = db.prepare('DELETE FROM purchase_items WHERE purchase_id IN (SELECT id FROM purchases WHERE institution_id = ?)')
    const deletePurchases = db.prepare('DELETE FROM purchases WHERE institution_id = ?')
    const deleteSuppliers = db.prepare('DELETE FROM suppliers WHERE institution_id = ?')
    const deleteProducts = db.prepare('DELETE FROM products WHERE institution_id = ?')
    const deleteAuditLogs = db.prepare('DELETE FROM audit_logs WHERE institution_id = ?')
    const deleteAccountsPayable = db.prepare('DELETE FROM accounts_payable WHERE institution_id = ?')
    const deleteInstitutions = db.prepare('DELETE FROM institutions WHERE id = ?')
    
    deletePurchaseItems.run(testInstitutionId)
    deletePurchases.run(testInstitutionId)
    deleteAccountsPayable.run(testInstitutionId)
    deleteSuppliers.run(testInstitutionId)
    deleteProducts.run(testInstitutionId)
    deleteAuditLogs.run(testInstitutionId)
    deleteInstitutions.run(testInstitutionId)
  })

  describe('create', () => {
    it('should create a new supplier with valid data', async () => {
      const supplierData: CreateSupplierRequest = {
        institution_id: testInstitutionId,
        name: 'Test Supplier',
        contact: {
          phone: '01012345678',
          email: 'test@supplier.com',
          address: 'Test Address'
        },
        credit_limit: 10000
      }

      const supplier = await SupplierService.create(supplierData)

      expect(supplier).toBeDefined()
      expect(supplier.id).toBeDefined()
      expect(supplier.name).toBe('Test Supplier')
      expect(supplier.institution_id).toBe(testInstitutionId)
      expect(supplier.contact.phone).toBe('01012345678')
      expect(supplier.credit_limit).toBe(10000)
      expect(supplier.balance).toBe(0)
      expect(supplier.created_at).toBeInstanceOf(Date)

      testSupplierId = supplier.id
    })

    it('should create supplier with minimal data', async () => {
      const supplierData: CreateSupplierRequest = {
        institution_id: testInstitutionId,
        name: 'Minimal Supplier'
      }

      const supplier = await SupplierService.create(supplierData)

      expect(supplier.name).toBe('Minimal Supplier')
      expect(supplier.contact).toEqual({})
      expect(supplier.credit_limit).toBe(0)
      expect(supplier.balance).toBe(0)
    })

    it('should trim supplier name', async () => {
      const supplierData: CreateSupplierRequest = {
        institution_id: testInstitutionId,
        name: '  Trimmed Supplier  '
      }

      const supplier = await SupplierService.create(supplierData)
      expect(supplier.name).toBe('Trimmed Supplier')
    })
  })

  describe('validation', () => {
    it('should validate required fields', () => {
      const errors = SupplierService.validate({
        institution_id: testInstitutionId,
        name: ''
      })

      expect(errors).toContain('Supplier name is required')
    })

    it('should validate credit limit', () => {
      const errors = SupplierService.validate({
        institution_id: testInstitutionId,
        name: 'Test Supplier',
        credit_limit: -100
      })

      expect(errors).toContain('Credit limit cannot be negative')
    })

    it('should validate email format', () => {
      const errors = SupplierService.validate({
        institution_id: testInstitutionId,
        name: 'Test Supplier',
        contact: {
          email: 'invalid-email'
        }
      })

      expect(errors).toContain('Invalid email address')
    })

    it('should validate phone format', () => {
      const errors = SupplierService.validate({
        institution_id: testInstitutionId,
        name: 'Test Supplier',
        contact: {
          phone: '123'
        }
      })

      expect(errors).toContain('Invalid phone number')
    })

    it('should accept valid Egyptian phone numbers', () => {
      const validPhones = [
        '01012345678',
        '01112345678',
        '01212345678',
        '01512345678',
        '+201012345678'
      ]

      validPhones.forEach(phone => {
        const errors = SupplierService.validate({
          institution_id: testInstitutionId,
          name: 'Test Supplier',
          contact: { phone }
        })

        expect(errors).not.toContain('Invalid phone number')
      })
    })
  })

  describe('getByInstitution', () => {
    beforeEach(async () => {
      // Create test suppliers
      await SupplierService.create({
        institution_id: testInstitutionId,
        name: 'Supplier A'
      })
      await SupplierService.create({
        institution_id: testInstitutionId,
        name: 'Supplier B'
      })
    })

    it('should return suppliers for institution', () => {
      const suppliers = SupplierService.getByInstitution(testInstitutionId)

      expect(suppliers).toHaveLength(2)
      expect(suppliers[0].name).toBe('Supplier A')
      expect(suppliers[1].name).toBe('Supplier B')
    })

    it('should return empty array for institution with no suppliers', () => {
      const suppliers = SupplierService.getByInstitution('non-existent-id')
      expect(suppliers).toHaveLength(0)
    })
  })

  describe('search', () => {
    beforeEach(async () => {
      await SupplierService.create({
        institution_id: testInstitutionId,
        name: 'Ahmed Farm'
      })
      await SupplierService.create({
        institution_id: testInstitutionId,
        name: 'Mohamed Dairy'
      })
      await SupplierService.create({
        institution_id: testInstitutionId,
        name: 'Ali Milk Supply'
      })
    })

    it('should search suppliers by name', () => {
      const results = SupplierService.search(testInstitutionId, 'Ahmed')
      expect(results).toHaveLength(1)
      expect(results[0].name).toBe('Ahmed Farm')
    })

    it('should search case-insensitively', () => {
      const results = SupplierService.search(testInstitutionId, 'dairy')
      expect(results).toHaveLength(1)
      expect(results[0].name).toBe('Mohamed Dairy')
    })

    it('should return partial matches', () => {
      const results = SupplierService.search(testInstitutionId, 'milk')
      expect(results).toHaveLength(1)
      expect(results[0].name).toBe('Ali Milk Supply')
    })
  })

  describe('update', () => {
    beforeEach(async () => {
      const supplier = await SupplierService.create({
        institution_id: testInstitutionId,
        name: 'Original Supplier',
        credit_limit: 5000
      })
      testSupplierId = supplier.id
    })

    it('should update supplier data', async () => {
      const updated = await SupplierService.update(testSupplierId, {
        name: 'Updated Supplier',
        credit_limit: 15000,
        contact: {
          phone: '01012345678'
        }
      })

      expect(updated.name).toBe('Updated Supplier')
      expect(updated.credit_limit).toBe(15000)
      expect(updated.contact.phone).toBe('01012345678')
    })

    it('should handle partial updates', async () => {
      const updated = await SupplierService.update(testSupplierId, {
        credit_limit: 20000
      })

      expect(updated.name).toBe('Original Supplier')
      expect(updated.credit_limit).toBe(20000)
    })

    it('should throw error for non-existent supplier', async () => {
      await expect(
        SupplierService.update('non-existent-id', { name: 'Test' })
      ).rejects.toThrow('Supplier not found')
    })
  })

  describe('delete', () => {
    beforeEach(async () => {
      const supplier = await SupplierService.create({
        institution_id: testInstitutionId,
        name: 'Deletable Supplier'
      })
      testSupplierId = supplier.id
    })

    it('should delete supplier without purchases', async () => {
      await SupplierService.delete(testSupplierId)

      const supplier = SupplierService.getById(testSupplierId)
      expect(supplier).toBeNull()
    })

    it('should prevent deletion of supplier with purchases', async () => {
      // Create a product first
      const product = await ProductService.create({
        institution_id: testInstitutionId,
        name: 'Test Product',
        category: 'raw_milk',
        unit: 'liter',
        price_per_unit: 5.0
      })

      // Create a purchase
      await PurchaseService.create({
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [{
          product_id: product.id,
          qty: 100,
          unit_price: 5.0
        }]
      })

      await expect(
        SupplierService.delete(testSupplierId)
      ).rejects.toThrow('Cannot delete supplier with associated purchases')
    })

    it('should throw error for non-existent supplier', async () => {
      await expect(
        SupplierService.delete('non-existent-id')
      ).rejects.toThrow('Supplier not found')
    })
  })

  describe('balance calculations', () => {
    beforeEach(async () => {
      const supplier = await SupplierService.create({
        institution_id: testInstitutionId,
        name: 'Balance Test Supplier',
        credit_limit: 50000
      })
      testSupplierId = supplier.id
    })

    it('should calculate balance details correctly', async () => {
      // Create a product
      const product = await ProductService.create({
        institution_id: testInstitutionId,
        name: 'Test Milk',
        category: 'raw_milk',
        unit: 'liter',
        price_per_unit: 5.0
      })

      // Create purchases
      const purchase1 = await PurchaseService.create({
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [{
          product_id: product.id,
          qty: 100,
          unit_price: 5.0
        }]
      })

      const purchase2 = await PurchaseService.create({
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-02',
        items: [{
          product_id: product.id,
          qty: 200,
          unit_price: 5.0
        }]
      })

      // Make partial payment on first purchase
      await PurchaseService.recordPayment(purchase1.id, 300)

      const balanceDetails = SupplierService.getBalanceDetails(testSupplierId)

      expect(balanceDetails.total_purchases).toBe(1500) // 500 + 1000
      expect(balanceDetails.total_paid).toBe(300)
      expect(balanceDetails.current_balance).toBe(1200) // 1500 - 300
      expect(balanceDetails.credit_available).toBe(48800) // 50000 - 1200
      expect(balanceDetails.recent_purchases).toHaveLength(2)
    })

    it('should recalculate balance correctly', async () => {
      // Create a product
      const product = await ProductService.create({
        institution_id: testInstitutionId,
        name: 'Test Milk',
        category: 'raw_milk',
        unit: 'liter',
        price_per_unit: 5.0
      })

      // Create purchase
      await PurchaseService.create({
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [{
          product_id: product.id,
          qty: 100,
          unit_price: 5.0
        }]
      })

      const actualBalance = await SupplierService.recalculateBalance(testSupplierId)
      expect(actualBalance).toBe(500)

      // Verify balance was updated in database
      const supplier = SupplierService.getById(testSupplierId)
      expect(supplier?.balance).toBe(500)
    })

    it('should get suppliers with balances', async () => {
      // Create another supplier
      const supplier2 = await SupplierService.create({
        institution_id: testInstitutionId,
        name: 'Second Supplier'
      })

      // Create a product
      const product = await ProductService.create({
        institution_id: testInstitutionId,
        name: 'Test Milk',
        category: 'raw_milk',
        unit: 'liter',
        price_per_unit: 5.0
      })

      // Create purchase for first supplier
      await PurchaseService.create({
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [{
          product_id: product.id,
          qty: 100,
          unit_price: 5.0
        }]
      })

      const suppliersWithBalances = SupplierService.getSuppliersWithBalances(testInstitutionId)

      expect(suppliersWithBalances).toHaveLength(2)
      
      const supplier1Data = suppliersWithBalances.find(s => s.id === testSupplierId)
      expect(supplier1Data?.total_purchases).toBe(500)
      expect(supplier1Data?.current_balance).toBe(500)
      expect(supplier1Data?.last_purchase_date).toBe('2024-01-01')

      const supplier2Data = suppliersWithBalances.find(s => s.id === supplier2.id)
      expect(supplier2Data?.total_purchases).toBe(0)
      expect(supplier2Data?.current_balance).toBe(0)
      expect(supplier2Data?.last_purchase_date).toBeNull()
    })
  })

  describe('statement generation', () => {
    beforeEach(async () => {
      const supplier = await SupplierService.create({
        institution_id: testInstitutionId,
        name: 'Statement Test Supplier'
      })
      testSupplierId = supplier.id
    })

    it('should generate supplier statement', async () => {
      // Create a product
      const product = await ProductService.create({
        institution_id: testInstitutionId,
        name: 'Test Milk',
        category: 'raw_milk',
        unit: 'liter',
        price_per_unit: 5.0
      })

      // Create purchases
      const purchase1 = await PurchaseService.create({
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [{
          product_id: product.id,
          qty: 100,
          unit_price: 5.0
        }]
      })

      const purchase2 = await PurchaseService.create({
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-02',
        items: [{
          product_id: product.id,
          qty: 200,
          unit_price: 5.0
        }]
      })

      // Make payment
      await PurchaseService.recordPayment(purchase1.id, 300)

      const statement = SupplierService.getStatement(testSupplierId)

      expect(statement.supplier.id).toBe(testSupplierId)
      expect(statement.opening_balance).toBe(0)
      expect(statement.transactions.length).toBeGreaterThan(0)
      expect(statement.summary.total_purchases).toBe(1500)
      expect(statement.summary.total_payments).toBe(300)
      expect(statement.summary.net_balance).toBe(1200)
      expect(statement.closing_balance).toBe(1200)
    })

    it('should generate statement with date range', async () => {
      // Create a product
      const product = await ProductService.create({
        institution_id: testInstitutionId,
        name: 'Test Milk',
        category: 'raw_milk',
        unit: 'liter',
        price_per_unit: 5.0
      })

      // Create purchases on different dates
      await PurchaseService.create({
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2023-12-01',
        items: [{
          product_id: product.id,
          qty: 50,
          unit_price: 5.0
        }]
      })

      await PurchaseService.create({
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-15',
        items: [{
          product_id: product.id,
          qty: 100,
          unit_price: 5.0
        }]
      })

      const statement = SupplierService.getStatement(
        testSupplierId,
        { from: '2024-01-01', to: '2024-01-31' }
      )

      expect(statement.opening_balance).toBe(250) // Purchase from December
      expect(statement.summary.total_purchases).toBe(500) // Only January purchase
      expect(statement.closing_balance).toBe(750) // 250 + 500
    })

    it('should throw error for non-existent supplier', () => {
      expect(() => {
        SupplierService.getStatement('non-existent-id')
      }).toThrow('Supplier not found')
    })
  })

  describe('hasAssociatedPurchases', () => {
    beforeEach(async () => {
      const supplier = await SupplierService.create({
        institution_id: testInstitutionId,
        name: 'Purchase Test Supplier'
      })
      testSupplierId = supplier.id
    })

    it('should return false for supplier without purchases', () => {
      const hasPurchases = SupplierService.hasAssociatedPurchases(testSupplierId)
      expect(hasPurchases).toBe(false)
    })

    it('should return true for supplier with purchases', async () => {
      // Create a product
      const product = await ProductService.create({
        institution_id: testInstitutionId,
        name: 'Test Milk',
        category: 'raw_milk',
        unit: 'liter',
        price_per_unit: 5.0
      })

      // Create purchase
      await PurchaseService.create({
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [{
          product_id: product.id,
          qty: 100,
          unit_price: 5.0
        }]
      })

      const hasPurchases = SupplierService.hasAssociatedPurchases(testSupplierId)
      expect(hasPurchases).toBe(true)
    })
  })
})