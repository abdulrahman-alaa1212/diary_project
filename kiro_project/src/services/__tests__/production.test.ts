import { describe, it, expect, beforeEach, afterEach } from '@jest/globals'
import ProductionService from '../production'
import InventoryService from '../inventory'
import InstitutionService from '../institution'
import ProductService from '../product'
import { createTables } from '@/lib/database'
import db from '@/lib/database'

describe('ProductionService', () => {
  let institutionId: string
  let rawMilkProductId: string
  let cheeseProductId: string
  let creamProductId: string

  beforeEach(async () => {
    // Ensure tables exist
    createTables()
    
    // Clean database in correct order to respect foreign key constraints
    db.exec('PRAGMA foreign_keys = OFF')
    db.exec('DELETE FROM audit_logs')
    db.exec('DELETE FROM productions')
    db.exec('DELETE FROM inventory_movements')
    db.exec('DELETE FROM inventory_batches')
    db.exec('DELETE FROM products')
    db.exec('DELETE FROM institutions')
    db.exec('PRAGMA foreign_keys = ON')

    // Create test institution
    const institution = await InstitutionService.create({
      name: 'Test Dairy Factory',
      type: 'factory'
    })
    institutionId = institution.id

    // Create test products
    const rawMilk = await ProductService.create({
      institution_id: institutionId,
      name: 'Raw Milk',
      category: 'raw_milk',
      unit: 'liters',
      price_per_unit: 1.50
    })
    rawMilkProductId = rawMilk.id

    const cheese = await ProductService.create({
      institution_id: institutionId,
      name: 'Cheese',
      category: 'cheese',
      unit: 'kg',
      price_per_unit: 15.00
    })
    cheeseProductId = cheese.id

    const cream = await ProductService.create({
      institution_id: institutionId,
      name: 'Cream',
      category: 'cream',
      unit: 'liters',
      price_per_unit: 8.00
    })
    creamProductId = cream.id

    // Create initial inventory
    await InventoryService.createBatch(
      institutionId,
      rawMilkProductId,
      1000, // 1000 liters
      'liters',
      '2024-01-15',
      'purchase',
      'test-purchase-1',
      1.20 // cost per liter
    )

    await InventoryService.createBatch(
      institutionId,
      creamProductId,
      50, // 50 liters
      'liters',
      '2024-01-15',
      'purchase',
      'test-purchase-2',
      7.50 // cost per liter
    )
  })

  afterEach(() => {
    // Clean up in correct order to respect foreign key constraints
    db.exec('PRAGMA foreign_keys = OFF')
    db.exec('DELETE FROM audit_logs')
    db.exec('DELETE FROM productions')
    db.exec('DELETE FROM inventory_movements')
    db.exec('DELETE FROM inventory_batches')
    db.exec('DELETE FROM products')
    db.exec('DELETE FROM institutions')
    db.exec('PRAGMA foreign_keys = ON')
  })

  describe('createProduction', () => {
    it('should create a production run with valid inputs', async () => {
      const productionData = {
        institution_id: institutionId,
        date: '2024-01-16',
        product_id: cheeseProductId,
        inputs: [
          { product_id: rawMilkProductId, qty: 100 },
          { product_id: creamProductId, qty: 10 }
        ],
        output_qty: 15,
        unit: 'kg'
      }

      const production = await ProductionService.createProduction(productionData, 'test-user')

      expect(production).toBeDefined()
      expect(production.id).toBeDefined()
      expect(production.institution_id).toBe(institutionId)
      expect(production.product_id).toBe(cheeseProductId)
      expect(production.output_qty).toBe(15)
      expect(production.status).toBe('planned')
      expect(production.input_summary).toHaveLength(2)
      expect(production.cost_total).toBeGreaterThan(0)

      // Check that input costs were calculated
      const rawMilkInput = production.input_summary.find(i => i.product_id === rawMilkProductId)
      const creamInput = production.input_summary.find(i => i.product_id === creamProductId)
      
      expect(rawMilkInput?.cost_per_unit).toBe(1.20)
      expect(creamInput?.cost_per_unit).toBe(7.50)
    })

    it('should fail when insufficient inventory', async () => {
      const productionData = {
        institution_id: institutionId,
        date: '2024-01-16',
        product_id: cheeseProductId,
        inputs: [
          { product_id: rawMilkProductId, qty: 2000 } // More than available
        ],
        output_qty: 200,
        unit: 'kg'
      }

      await expect(ProductionService.createProduction(productionData))
        .rejects.toThrow('Insufficient inventory')
    })

    it('should fail with invalid product ID', async () => {
      const productionData = {
        institution_id: institutionId,
        date: '2024-01-16',
        product_id: 'invalid-product-id',
        inputs: [
          { product_id: rawMilkProductId, qty: 100 }
        ],
        output_qty: 15,
        unit: 'kg'
      }

      await expect(ProductionService.createProduction(productionData))
        .rejects.toThrow('Output product not found')
    })
  })

  describe('executeProduction', () => {
    it('should execute production and consume inventory', async () => {
      // Create production
      const productionData = {
        institution_id: institutionId,
        date: '2024-01-16',
        product_id: cheeseProductId,
        inputs: [
          { product_id: rawMilkProductId, qty: 100 },
          { product_id: creamProductId, qty: 10 }
        ],
        output_qty: 15,
        unit: 'kg'
      }

      const production = await ProductionService.createProduction(productionData)
      
      // Check initial inventory
      const initialRawMilkStock = InventoryService.getAvailableStock(institutionId, rawMilkProductId)
      const initialCreamStock = InventoryService.getAvailableStock(institutionId, creamProductId)
      const initialCheeseStock = InventoryService.getAvailableStock(institutionId, cheeseProductId)

      expect(initialRawMilkStock.total_qty).toBe(1000)
      expect(initialCreamStock.total_qty).toBe(50)
      expect(initialCheeseStock.total_qty).toBe(0)

      // Execute production
      const executedProduction = await ProductionService.executeProduction(production.id, 'test-user')

      expect(executedProduction.status).toBe('completed')

      // Check inventory after execution
      const finalRawMilkStock = InventoryService.getAvailableStock(institutionId, rawMilkProductId)
      const finalCreamStock = InventoryService.getAvailableStock(institutionId, creamProductId)
      const finalCheeseStock = InventoryService.getAvailableStock(institutionId, cheeseProductId)

      expect(finalRawMilkStock.total_qty).toBe(900) // 1000 - 100
      expect(finalCreamStock.total_qty).toBe(40) // 50 - 10
      expect(finalCheeseStock.total_qty).toBe(15) // New output
    })

    it('should fail to execute non-planned production', async () => {
      const productionData = {
        institution_id: institutionId,
        date: '2024-01-16',
        product_id: cheeseProductId,
        inputs: [{ product_id: rawMilkProductId, qty: 100 }],
        output_qty: 15,
        unit: 'kg'
      }

      const production = await ProductionService.createProduction(productionData)
      
      // Execute once
      await ProductionService.executeProduction(production.id)
      
      // Try to execute again
      await expect(ProductionService.executeProduction(production.id))
        .rejects.toThrow('Production cannot be executed')
    })

    it('should revert status on execution failure', async () => {
      const productionData = {
        institution_id: institutionId,
        date: '2024-01-16',
        product_id: cheeseProductId,
        inputs: [{ product_id: rawMilkProductId, qty: 100 }],
        output_qty: 15,
        unit: 'kg'
      }

      const production = await ProductionService.createProduction(productionData)
      
      // Consume inventory to cause execution failure
      await InventoryService.consumeInventory(
        institutionId,
        rawMilkProductId,
        1000,
        'adjustment',
        'test-adjustment'
      )

      // Try to execute production
      await expect(ProductionService.executeProduction(production.id))
        .rejects.toThrow('No inventory batches available for consumption')

      // Check that status was reverted
      const revertedProduction = ProductionService.getProductionById(production.id)
      expect(revertedProduction?.status).toBe('planned')
    })
  })

  describe('cancelProduction', () => {
    it('should cancel planned production', async () => {
      const productionData = {
        institution_id: institutionId,
        date: '2024-01-16',
        product_id: cheeseProductId,
        inputs: [{ product_id: rawMilkProductId, qty: 100 }],
        output_qty: 15,
        unit: 'kg'
      }

      const production = await ProductionService.createProduction(productionData)
      
      const cancelledProduction = await ProductionService.cancelProduction(
        production.id,
        'Test cancellation',
        'test-user'
      )

      expect(cancelledProduction.status).toBe('cancelled')
    })

    it('should cancel completed production and reverse inventory', async () => {
      const productionData = {
        institution_id: institutionId,
        date: '2024-01-16',
        product_id: cheeseProductId,
        inputs: [{ product_id: rawMilkProductId, qty: 100 }],
        output_qty: 15,
        unit: 'kg'
      }

      const production = await ProductionService.createProduction(productionData)
      await ProductionService.executeProduction(production.id)

      // Check inventory before cancellation
      const beforeRawMilkStock = InventoryService.getAvailableStock(institutionId, rawMilkProductId)
      const beforeCheeseStock = InventoryService.getAvailableStock(institutionId, cheeseProductId)

      expect(beforeRawMilkStock.total_qty).toBe(900)
      expect(beforeCheeseStock.total_qty).toBe(15)

      // Cancel production
      const cancelledProduction = await ProductionService.cancelProduction(
        production.id,
        'Reverse completed production',
        'test-user'
      )

      expect(cancelledProduction.status).toBe('cancelled')

      // Check inventory after cancellation
      const afterRawMilkStock = InventoryService.getAvailableStock(institutionId, rawMilkProductId)
      const afterCheeseStock = InventoryService.getAvailableStock(institutionId, cheeseProductId)

      expect(afterRawMilkStock.total_qty).toBe(1000) // Restored
      expect(afterCheeseStock.total_qty).toBe(0) // Output removed
    })

    it('should fail to cancel if output has been consumed', async () => {
      const productionData = {
        institution_id: institutionId,
        date: '2024-01-16',
        product_id: cheeseProductId,
        inputs: [{ product_id: rawMilkProductId, qty: 100 }],
        output_qty: 15,
        unit: 'kg'
      }

      const production = await ProductionService.createProduction(productionData)
      await ProductionService.executeProduction(production.id)

      // Consume some of the output
      await InventoryService.consumeInventory(
        institutionId,
        cheeseProductId,
        5,
        'sale',
        'test-sale'
      )

      // Try to cancel
      await expect(ProductionService.cancelProduction(production.id, 'Test'))
        .rejects.toThrow('Cannot cancel production: output has been partially or fully consumed')
    })
  })

  describe('validateInputs', () => {
    it('should validate sufficient inventory', () => {
      const inputs = [
        { product_id: rawMilkProductId, qty: 100 },
        { product_id: creamProductId, qty: 10 }
      ]

      const validation = ProductionService.validateInputs(institutionId, inputs)

      expect(validation.valid).toBe(true)
      expect(validation.issues).toHaveLength(0)
    })

    it('should identify insufficient inventory', () => {
      const inputs = [
        { product_id: rawMilkProductId, qty: 2000 }, // More than available
        { product_id: creamProductId, qty: 100 } // More than available
      ]

      const validation = ProductionService.validateInputs(institutionId, inputs)

      expect(validation.valid).toBe(false)
      expect(validation.issues).toHaveLength(2)
      expect(validation.issues[0].shortage).toBe(1000) // 2000 - 1000
      expect(validation.issues[1].shortage).toBe(50) // 100 - 50
    })
  })

  describe('getProductions', () => {
    beforeEach(async () => {
      // Create multiple productions for testing
      const production1Data = {
        institution_id: institutionId,
        date: '2024-01-15',
        product_id: cheeseProductId,
        inputs: [{ product_id: rawMilkProductId, qty: 100 }],
        output_qty: 15,
        unit: 'kg'
      }

      const production2Data = {
        institution_id: institutionId,
        date: '2024-01-16',
        product_id: cheeseProductId,
        inputs: [{ product_id: rawMilkProductId, qty: 200 }],
        output_qty: 30,
        unit: 'kg'
      }

      await ProductionService.createProduction(production1Data)
      const production2 = await ProductionService.createProduction(production2Data)
      await ProductionService.executeProduction(production2.id)
    })

    it('should get all productions for institution', () => {
      const result = ProductionService.getProductions(institutionId)

      expect(result.productions).toHaveLength(2)
      expect(result.total).toBe(2)
      expect(result.productions[0].product_name).toBe('Cheese')
      expect(result.productions[0].input_products).toContain('Raw Milk')
    })

    it('should filter by status', () => {
      const result = ProductionService.getProductions(institutionId, { status: 'completed' })

      expect(result.productions).toHaveLength(1)
      expect(result.productions[0].status).toBe('completed')
    })

    it('should filter by date range', () => {
      const result = ProductionService.getProductions(institutionId, {
        date_from: '2024-01-16',
        date_to: '2024-01-16'
      })

      expect(result.productions).toHaveLength(1)
      expect(result.productions[0].date).toBe('2024-01-16')
    })

    it('should support pagination', () => {
      const result = ProductionService.getProductions(institutionId, { limit: 1, offset: 0 })

      expect(result.productions).toHaveLength(1)
      expect(result.total).toBe(2)
    })
  })

  describe('getProductionStatistics', () => {
    beforeEach(async () => {
      // Create test productions
      const production1Data = {
        institution_id: institutionId,
        date: '2024-01-15',
        product_id: cheeseProductId,
        inputs: [{ product_id: rawMilkProductId, qty: 100 }],
        output_qty: 15,
        unit: 'kg'
      }

      const production2Data = {
        institution_id: institutionId,
        date: '2024-01-16',
        product_id: cheeseProductId,
        inputs: [{ product_id: rawMilkProductId, qty: 200 }],
        output_qty: 30,
        unit: 'kg'
      }

      const production1 = await ProductionService.createProduction(production1Data)
      const production2 = await ProductionService.createProduction(production2Data)
      
      await ProductionService.executeProduction(production1.id)
      await ProductionService.executeProduction(production2.id)
      
      // Cancel one for testing
      await ProductionService.cancelProduction(production2.id, 'Test cancellation')
    })

    it('should calculate production statistics', () => {
      const stats = ProductionService.getProductionStatistics(institutionId)

      expect(stats.total_productions).toBe(2)
      expect(stats.completed_productions).toBe(1)
      expect(stats.cancelled_productions).toBe(1)
      expect(stats.total_output_qty).toBe(15) // Only completed production
      expect(stats.total_cost).toBeGreaterThan(0)
      expect(stats.by_product).toHaveLength(1)
      expect(stats.by_status).toHaveLength(2)
    })

    it('should filter statistics by date range', () => {
      const stats = ProductionService.getProductionStatistics(
        institutionId,
        '2024-01-15',
        '2024-01-15'
      )

      expect(stats.total_productions).toBe(1)
      expect(stats.completed_productions).toBe(1)
    })
  })

  describe('getProductionCostAnalysis', () => {
    it('should provide detailed cost breakdown', async () => {
      const productionData = {
        institution_id: institutionId,
        date: '2024-01-16',
        product_id: cheeseProductId,
        inputs: [
          { product_id: rawMilkProductId, qty: 100 },
          { product_id: creamProductId, qty: 10 }
        ],
        output_qty: 15,
        unit: 'kg'
      }

      const production = await ProductionService.createProduction(productionData)
      await ProductionService.executeProduction(production.id)

      const analysis = ProductionService.getProductionCostAnalysis(institutionId)

      expect(analysis).toHaveLength(1)
      expect(analysis[0].production_id).toBe(production.id)
      expect(analysis[0].input_breakdown).toHaveLength(2)
      expect(analysis[0].input_breakdown[0].product_name).toBe('Raw Milk')
      expect(analysis[0].input_breakdown[1].product_name).toBe('Cream')
      expect(analysis[0].cost_per_unit).toBeGreaterThan(0)
    })
  })

  describe('getProductionEfficiency', () => {
    it('should calculate efficiency metrics', async () => {
      const productionData = {
        institution_id: institutionId,
        date: '2024-01-16',
        product_id: cheeseProductId,
        inputs: [{ product_id: rawMilkProductId, qty: 100 }],
        output_qty: 15,
        unit: 'kg'
      }

      const production = await ProductionService.createProduction(productionData)
      await ProductionService.executeProduction(production.id)

      const efficiency = ProductionService.getProductionEfficiency(institutionId)

      expect(efficiency.total_input_cost).toBeGreaterThan(0)
      expect(efficiency.total_output_value).toBeGreaterThan(0)
      expect(efficiency.efficiency_ratio).toBeGreaterThan(0)
      expect(efficiency.waste_percentage).toBeGreaterThanOrEqual(0)
    })
  })
})