import ProductService from '../product'
import InstitutionService from '../institution'
import { createTables } from '@/lib/database'
import { CreateProductRequest } from '@/types'
import db from '@/lib/database'

// Setup test database
beforeAll(() => {
  createTables()
})

// Clean up database after each test
afterEach(() => {
  // Clean up test data in correct order (children first)
  db.exec('PRAGMA foreign_keys = OFF')
  db.exec('DELETE FROM products')
  db.exec('DELETE FROM institutions')
  db.exec('PRAGMA foreign_keys = ON')
})

describe('ProductService', () => {
  let testInstitutionId: string

  beforeEach(async () => {
    // Create a test institution with unique name
    const uniqueName = `Test Dairy Factory ${Date.now()}-${Math.random()}`
    const institution = await InstitutionService.create({
      name: uniqueName,
      type: 'factory',
      metadata: {}
    })
    testInstitutionId = institution.id
  })

  describe('create', () => {
    it('should create a product successfully', async () => {
      const productData: CreateProductRequest = {
        institution_id: testInstitutionId,
        sku: 'MILK001',
        name: 'Fresh Milk',
        category: 'raw_milk',
        unit: 'liters',
        price_per_unit: 2.50
      }

      const product = await ProductService.create(productData)

      expect(product).toBeDefined()
      expect(product.id).toBeDefined()
      expect(product.name).toBe('Fresh Milk')
      expect(product.category).toBe('raw_milk')
      expect(product.unit).toBe('liters')
      expect(product.price_per_unit).toBe(2.50)
      expect(product.institution_id).toBe(testInstitutionId)
    })

    it('should create a product without SKU', async () => {
      const productData: CreateProductRequest = {
        institution_id: testInstitutionId,
        name: 'Cream',
        category: 'cream',
        unit: 'kg',
        price_per_unit: 15.00
      }

      const product = await ProductService.create(productData)

      expect(product).toBeDefined()
      expect(product.sku).toBeNull()
      expect(product.name).toBe('Cream')
    })

    it('should trim whitespace from inputs', async () => {
      const productData: CreateProductRequest = {
        institution_id: testInstitutionId,
        sku: '  BUTTER001  ',
        name: '  Fresh Butter  ',
        category: 'butter',
        unit: '  kg  ',
        price_per_unit: 25.00
      }

      const product = await ProductService.create(productData)

      expect(product.sku).toBe('BUTTER001')
      expect(product.name).toBe('Fresh Butter')
      expect(product.unit).toBe('kg')
    })
  })

  describe('validation', () => {
    it('should validate required fields', () => {
      const invalidData = {
        institution_id: '',
        name: '',
        category: '',
        unit: '',
        price_per_unit: -1
      } as CreateProductRequest

      const errors = ProductService.validate(invalidData)

      expect(errors).toContain('Product name is required')
      expect(errors).toContain('Product category is required')
      expect(errors).toContain('Product unit is required')
      expect(errors).toContain('Price per unit cannot be negative')
      expect(errors).toContain('Institution ID is required')
    })

    it('should validate category values', () => {
      const invalidData: CreateProductRequest = {
        institution_id: testInstitutionId,
        name: 'Test Product',
        category: 'invalid_category' as any,
        unit: 'kg',
        price_per_unit: 10.00
      }

      const errors = ProductService.validate(invalidData)

      expect(errors).toContain('Product category must be one of: raw_milk, cream, butter, cheese, byproduct, input, sorted')
    })

    it('should validate field lengths', () => {
      const invalidData: CreateProductRequest = {
        institution_id: testInstitutionId,
        sku: 'A'.repeat(51), // Too long
        name: 'A'.repeat(201), // Too long
        category: 'raw_milk',
        unit: 'A'.repeat(21), // Too long
        price_per_unit: 10.00
      }

      const errors = ProductService.validate(invalidData)

      expect(errors).toContain('SKU cannot be longer than 50 characters')
      expect(errors).toContain('Product name cannot be longer than 200 characters')
      expect(errors).toContain('Unit cannot be longer than 20 characters')
    })

    it('should validate SKU uniqueness', async () => {
      // Create first product
      await ProductService.create({
        institution_id: testInstitutionId,
        sku: 'UNIQUE001',
        name: 'First Product',
        category: 'raw_milk',
        unit: 'liters',
        price_per_unit: 2.50
      })

      // Try to create second product with same SKU
      const duplicateData: CreateProductRequest = {
        institution_id: testInstitutionId,
        sku: 'UNIQUE001',
        name: 'Second Product',
        category: 'cream',
        unit: 'kg',
        price_per_unit: 15.00
      }

      const errors = ProductService.validate(duplicateData)

      expect(errors).toContain('SKU must be unique within the institution')
    })

    it('should allow same SKU in different institutions', async () => {
      // Create second institution
      const uniqueName2 = `Second Factory ${Date.now()}-${Math.random()}`
      const institution2 = await InstitutionService.create({
        name: uniqueName2,
        type: 'factory',
        metadata: {}
      })

      // Create product in first institution
      await ProductService.create({
        institution_id: testInstitutionId,
        sku: 'SHARED001',
        name: 'Product 1',
        category: 'raw_milk',
        unit: 'liters',
        price_per_unit: 2.50
      })

      // Create product with same SKU in second institution
      const productData: CreateProductRequest = {
        institution_id: institution2.id,
        sku: 'SHARED001',
        name: 'Product 2',
        category: 'cream',
        unit: 'kg',
        price_per_unit: 15.00
      }

      const errors = ProductService.validate(productData)

      expect(errors).not.toContain('SKU must be unique within the institution')
    })
  })

  describe('getByInstitution', () => {
    it('should return products for specific institution only', async () => {
      // Create second institution
      const uniqueName2 = `Second Factory ${Date.now()}-${Math.random()}`
      const institution2 = await InstitutionService.create({
        name: uniqueName2,
        type: 'factory',
        metadata: {}
      })

      // Create products in both institutions
      await ProductService.create({
        institution_id: testInstitutionId,
        name: 'Product 1',
        category: 'raw_milk',
        unit: 'liters',
        price_per_unit: 2.50
      })

      await ProductService.create({
        institution_id: institution2.id,
        name: 'Product 2',
        category: 'cream',
        unit: 'kg',
        price_per_unit: 15.00
      })

      const products1 = ProductService.getByInstitution(testInstitutionId)
      const products2 = ProductService.getByInstitution(institution2.id)

      expect(products1).toHaveLength(1)
      expect(products2).toHaveLength(1)
      expect(products1[0].name).toBe('Product 1')
      expect(products2[0].name).toBe('Product 2')
    })

    it('should return products sorted by category and name', async () => {
      await ProductService.create({
        institution_id: testInstitutionId,
        name: 'Z Product',
        category: 'butter',
        unit: 'kg',
        price_per_unit: 25.00
      })

      await ProductService.create({
        institution_id: testInstitutionId,
        name: 'A Product',
        category: 'raw_milk',
        unit: 'liters',
        price_per_unit: 2.50
      })

      await ProductService.create({
        institution_id: testInstitutionId,
        name: 'B Product',
        category: 'butter',
        unit: 'kg',
        price_per_unit: 20.00
      })

      const products = ProductService.getByInstitution(testInstitutionId)

      expect(products).toHaveLength(3)
      expect(products[0].name).toBe('B Product') // butter comes before raw_milk
      expect(products[1].name).toBe('Z Product') // butter category, Z after B
      expect(products[2].name).toBe('A Product') // raw_milk category
    })
  })

  describe('getByCategory', () => {
    it('should return products filtered by category', async () => {
      await ProductService.create({
        institution_id: testInstitutionId,
        name: 'Milk Product',
        category: 'raw_milk',
        unit: 'liters',
        price_per_unit: 2.50
      })

      await ProductService.create({
        institution_id: testInstitutionId,
        name: 'Butter Product',
        category: 'butter',
        unit: 'kg',
        price_per_unit: 25.00
      })

      const milkProducts = ProductService.getByCategory(testInstitutionId, 'raw_milk')
      const butterProducts = ProductService.getByCategory(testInstitutionId, 'butter')

      expect(milkProducts).toHaveLength(1)
      expect(butterProducts).toHaveLength(1)
      expect(milkProducts[0].category).toBe('raw_milk')
      expect(butterProducts[0].category).toBe('butter')
    })
  })

  describe('search', () => {
    beforeEach(async () => {
      await ProductService.create({
        institution_id: testInstitutionId,
        sku: 'MILK001',
        name: 'Fresh Milk',
        category: 'raw_milk',
        unit: 'liters',
        price_per_unit: 2.50
      })

      await ProductService.create({
        institution_id: testInstitutionId,
        sku: 'BUTTER001',
        name: 'Organic Butter',
        category: 'butter',
        unit: 'kg',
        price_per_unit: 25.00
      })
    })

    it('should search by name', () => {
      const results = ProductService.search(testInstitutionId, 'Fresh')
      expect(results).toHaveLength(1)
      expect(results[0].name).toBe('Fresh Milk')
    })

    it('should search by SKU', () => {
      const results = ProductService.search(testInstitutionId, 'BUTTER')
      expect(results).toHaveLength(1)
      expect(results[0].sku).toBe('BUTTER001')
    })

    it('should search by category', () => {
      const results = ProductService.search(testInstitutionId, 'raw_milk')
      expect(results).toHaveLength(1)
      expect(results[0].category).toBe('raw_milk')
    })

    it('should be case insensitive', () => {
      const results = ProductService.search(testInstitutionId, 'fresh')
      expect(results).toHaveLength(1)
      expect(results[0].name).toBe('Fresh Milk')
    })
  })

  describe('update', () => {
    let productId: string

    beforeEach(async () => {
      const product = await ProductService.create({
        institution_id: testInstitutionId,
        sku: 'UPDATE001',
        name: 'Original Name',
        category: 'raw_milk',
        unit: 'liters',
        price_per_unit: 2.50
      })
      productId = product.id
    })

    it('should update product successfully', async () => {
      const updatedProduct = await ProductService.update(productId, {
        name: 'Updated Name',
        price_per_unit: 3.00
      })

      expect(updatedProduct.name).toBe('Updated Name')
      expect(updatedProduct.price_per_unit).toBe(3.00)
      expect(updatedProduct.category).toBe('raw_milk') // Unchanged
    })

    it('should validate updates', async () => {
      await expect(
        ProductService.update(productId, {
          name: '', // Invalid
          category: 'invalid' as any // Invalid
        })
      ).rejects.toThrow('Validation failed')
    })

    it('should check SKU uniqueness on update', async () => {
      // Create another product
      await ProductService.create({
        institution_id: testInstitutionId,
        sku: 'EXISTING001',
        name: 'Existing Product',
        category: 'cream',
        unit: 'kg',
        price_per_unit: 15.00
      })

      // Try to update first product to use existing SKU
      await expect(
        ProductService.update(productId, {
          sku: 'EXISTING001'
        })
      ).rejects.toThrow('SKU must be unique within the institution')
    })

    it('should allow updating to same SKU', async () => {
      const updatedProduct = await ProductService.update(productId, {
        sku: 'UPDATE001', // Same SKU
        name: 'Updated Name'
      })

      expect(updatedProduct.sku).toBe('UPDATE001')
      expect(updatedProduct.name).toBe('Updated Name')
    })

    it('should throw error for non-existent product', async () => {
      await expect(
        ProductService.update('non-existent-id', { name: 'New Name' })
      ).rejects.toThrow('Product not found')
    })
  })

  describe('delete', () => {
    let productId: string

    beforeEach(async () => {
      const product = await ProductService.create({
        institution_id: testInstitutionId,
        name: 'Delete Me',
        category: 'raw_milk',
        unit: 'liters',
        price_per_unit: 2.50
      })
      productId = product.id
    })

    it('should delete product successfully', async () => {
      await ProductService.delete(productId)

      const deletedProduct = ProductService.getById(productId)
      expect(deletedProduct).toBeNull()
    })

    it('should throw error for non-existent product', async () => {
      await expect(
        ProductService.delete('non-existent-id')
      ).rejects.toThrow('Product not found')
    })

    // Note: Testing prevention of deletion when product is used in transactions
    // would require setting up purchase/sale/inventory data, which is beyond
    // the scope of this product-focused test
  })

  describe('getFiltered', () => {
    beforeEach(async () => {
      await ProductService.create({
        institution_id: testInstitutionId,
        name: 'Expensive Milk',
        category: 'raw_milk',
        unit: 'liters',
        price_per_unit: 5.00
      })

      await ProductService.create({
        institution_id: testInstitutionId,
        name: 'Cheap Butter',
        category: 'butter',
        unit: 'kg',
        price_per_unit: 10.00
      })

      await ProductService.create({
        institution_id: testInstitutionId,
        name: 'Premium Cheese',
        category: 'cheese',
        unit: 'kg',
        price_per_unit: 30.00
      })
    })

    it('should filter by price range', () => {
      const results = ProductService.getFiltered(testInstitutionId, {
        minPrice: 5.00,
        maxPrice: 25.00
      })

      expect(results).toHaveLength(2)
      expect(results.some(p => p.name === 'Expensive Milk')).toBe(true)
      expect(results.some(p => p.name === 'Cheap Butter')).toBe(true)
    })

    it('should sort by price', () => {
      const results = ProductService.getFiltered(testInstitutionId, {
        sortBy: 'price',
        sortOrder: 'desc'
      })

      expect(results).toHaveLength(3)
      expect(results[0].name).toBe('Premium Cheese') // Highest price (30.00)
      expect(results[1].name).toBe('Cheap Butter') // Middle price (10.00)
      expect(results[2].name).toBe('Expensive Milk') // Lowest price (5.00)
    })

    it('should combine multiple filters', () => {
      const results = ProductService.getFiltered(testInstitutionId, {
        category: 'butter',
        maxPrice: 15.00,
        search: 'Cheap'
      })

      expect(results).toHaveLength(1)
      expect(results[0].name).toBe('Cheap Butter')
    })
  })

  describe('getCategories and getUnits', () => {
    beforeEach(async () => {
      await ProductService.create({
        institution_id: testInstitutionId,
        name: 'Product 1',
        category: 'raw_milk',
        unit: 'liters',
        price_per_unit: 2.50
      })

      await ProductService.create({
        institution_id: testInstitutionId,
        name: 'Product 2',
        category: 'butter',
        unit: 'kg',
        price_per_unit: 25.00
      })

      await ProductService.create({
        institution_id: testInstitutionId,
        name: 'Product 3',
        category: 'butter', // Duplicate category
        unit: 'liters', // Duplicate unit
        price_per_unit: 20.00
      })
    })

    it('should return unique categories', () => {
      const categories = ProductService.getCategories(testInstitutionId)
      expect(categories).toEqual(['butter', 'raw_milk']) // Sorted
    })

    it('should return unique units', () => {
      const units = ProductService.getUnits(testInstitutionId)
      expect(units).toEqual(['kg', 'liters']) // Sorted
    })
  })

  describe('isSkuUnique', () => {
    beforeEach(async () => {
      await ProductService.create({
        institution_id: testInstitutionId,
        sku: 'EXISTING001',
        name: 'Existing Product',
        category: 'raw_milk',
        unit: 'liters',
        price_per_unit: 2.50
      })
    })

    it('should return false for existing SKU', () => {
      const isUnique = ProductService.isSkuUnique(testInstitutionId, 'EXISTING001')
      expect(isUnique).toBe(false)
    })

    it('should return true for new SKU', () => {
      const isUnique = ProductService.isSkuUnique(testInstitutionId, 'NEW001')
      expect(isUnique).toBe(true)
    })

    it('should return true for empty SKU', () => {
      const isUnique = ProductService.isSkuUnique(testInstitutionId, '')
      expect(isUnique).toBe(true)
    })

    it('should exclude specific ID when checking', () => {
      const product = ProductService.search(testInstitutionId, 'EXISTING001')[0]
      const isUnique = ProductService.isSkuUnique(testInstitutionId, 'EXISTING001', product.id)
      expect(isUnique).toBe(true)
    })
  })
})