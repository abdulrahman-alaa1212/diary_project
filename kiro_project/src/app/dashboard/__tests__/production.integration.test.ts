import { createTables } from '@/lib/database'
import db from '@/lib/database'
import InstitutionService from '@/services/institution'
import ProductService from '@/services/product'
import InventoryService from '@/services/inventory'
import ProductionService from '@/services/production'

describe('Production Management Integration', () => {
  let institutionId: string
  let rawMilkId: string
  let cheeseId: string

  beforeAll(() => {
    createTables()
  })

  beforeEach(async () => {
    // Clean database
    db.exec('PRAGMA foreign_keys = OFF')
    db.exec('DELETE FROM audit_logs')
    db.exec('DELETE FROM productions')
    db.exec('DELETE FROM inventory_movements')
    db.exec('DELETE FROM inventory_batches')
    db.exec('DELETE FROM products')
    db.exec('DELETE FROM institutions')
    db.exec('PRAGMA foreign_keys = ON')

    // Create test data
    const institution = await InstitutionService.create({
      name: 'Test Dairy Factory',
      type: 'factory'
    })
    institutionId = institution.id

    const rawMilk = await ProductService.create({
      institution_id: institutionId,
      sku: 'RAW-MILK-001',
      name: 'حليب خام',
      category: 'raw_milk',
      unit: 'لتر',
      price_per_unit: 5.0
    })
    rawMilkId = rawMilk.id

    const cheese = await ProductService.create({
      institution_id: institutionId,
      sku: 'CHEESE-001',
      name: 'جبن أبيض',
      category: 'cheese',
      unit: 'كيلو',
      price_per_unit: 25.0
    })
    cheeseId = cheese.id

    // Create inventory
    await InventoryService.createBatch(
      institutionId,
      rawMilkId,
      1000,
      'لتر',
      '2024-01-15',
      'purchase',
      'test-purchase',
      5.0,
      undefined,
      'test-user'
    )
  })

  afterEach(() => {
    db.exec('PRAGMA foreign_keys = OFF')
    db.exec('DELETE FROM audit_logs')
    db.exec('DELETE FROM productions')
    db.exec('DELETE FROM inventory_movements')
    db.exec('DELETE FROM inventory_batches')
    db.exec('DELETE FROM products')
    db.exec('DELETE FROM institutions')
    db.exec('PRAGMA foreign_keys = ON')
  })

  it('should create and execute a complete production workflow', async () => {
    // 1. Create production
    const production = await ProductionService.createProduction({
      institution_id: institutionId,
      date: '2024-01-15',
      product_id: cheeseId,
      inputs: [
        { product_id: rawMilkId, qty: 100 }
      ],
      output_qty: 10,
      unit: 'كيلو'
    }, 'test-user')

    expect(production).toBeDefined()
    expect(production.status).toBe('planned')
    expect(production.output_qty).toBe(10)

    // 2. Execute production
    const executedProduction = await ProductionService.executeProduction(
      production.id,
      'test-user'
    )

    expect(executedProduction.status).toBe('completed')

    // 3. Verify inventory was consumed and created
    const rawMilkStock = InventoryService.getAvailableStock(institutionId, rawMilkId)
    expect(rawMilkStock.total_qty).toBe(900) // 1000 - 100

    const cheeseStock = InventoryService.getAvailableStock(institutionId, cheeseId)
    expect(cheeseStock.total_qty).toBe(10) // New production output

    // 4. Test production statistics
    const stats = ProductionService.getProductionStatistics(institutionId)
    expect(stats.total_productions).toBe(1)
    expect(stats.completed_productions).toBe(1)
    expect(stats.total_output_qty).toBe(10)

    // 5. Test cost analysis
    const costAnalysis = ProductionService.getProductionCostAnalysis(institutionId)
    expect(costAnalysis).toHaveLength(1)
    expect(costAnalysis[0].production_id).toBe(production.id)
    expect(costAnalysis[0].input_breakdown).toHaveLength(1)

    // 6. Test efficiency metrics
    const efficiency = ProductionService.getProductionEfficiency(institutionId)
    expect(efficiency.total_input_cost).toBeGreaterThan(0)
    expect(efficiency.total_output_value).toBeGreaterThan(0)
    expect(efficiency.efficiency_ratio).toBeGreaterThan(0)
  })

  it('should validate input availability correctly', () => {
    const validation = ProductionService.validateInputs(institutionId, [
      { product_id: rawMilkId, qty: 500 } // Available
    ])
    expect(validation.valid).toBe(true)

    const invalidValidation = ProductionService.validateInputs(institutionId, [
      { product_id: rawMilkId, qty: 2000 } // Not available
    ])
    expect(invalidValidation.valid).toBe(false)
    expect(invalidValidation.issues).toHaveLength(1)
  })

  it('should handle production cancellation correctly', async () => {
    // Create and execute production
    const production = await ProductionService.createProduction({
      institution_id: institutionId,
      date: '2024-01-15',
      product_id: cheeseId,
      inputs: [{ product_id: rawMilkId, qty: 100 }],
      output_qty: 10,
      unit: 'كيلو'
    }, 'test-user')

    await ProductionService.executeProduction(production.id, 'test-user')

    // Cancel production
    const cancelledProduction = await ProductionService.cancelProduction(
      production.id,
      'Test cancellation',
      'test-user'
    )

    expect(cancelledProduction.status).toBe('cancelled')

    // Verify inventory was restored
    const rawMilkStock = InventoryService.getAvailableStock(institutionId, rawMilkId)
    expect(rawMilkStock.total_qty).toBe(1000) // Restored to original

    const cheeseStock = InventoryService.getAvailableStock(institutionId, cheeseId)
    expect(cheeseStock.total_qty).toBe(0) // Output removed
  })

  it('should filter productions correctly', async () => {
    // Create multiple productions
    const production1 = await ProductionService.createProduction({
      institution_id: institutionId,
      date: '2024-01-15',
      product_id: cheeseId,
      inputs: [{ product_id: rawMilkId, qty: 50 }],
      output_qty: 5,
      unit: 'كيلو'
    }, 'test-user')

    const production2 = await ProductionService.createProduction({
      institution_id: institutionId,
      date: '2024-01-16',
      product_id: cheeseId,
      inputs: [{ product_id: rawMilkId, qty: 100 }],
      output_qty: 10,
      unit: 'كيلو'
    }, 'test-user')

    await ProductionService.executeProduction(production1.id, 'test-user')

    // Test filtering by status
    const plannedProductions = ProductionService.getProductions(institutionId, {
      status: 'planned'
    })
    expect(plannedProductions.productions).toHaveLength(1)
    expect(plannedProductions.productions[0].id).toBe(production2.id)

    const completedProductions = ProductionService.getProductions(institutionId, {
      status: 'completed'
    })
    expect(completedProductions.productions).toHaveLength(1)
    expect(completedProductions.productions[0].id).toBe(production1.id)

    // Test filtering by date
    const dateFilteredProductions = ProductionService.getProductions(institutionId, {
      date_from: '2024-01-16',
      date_to: '2024-01-16'
    })
    expect(dateFilteredProductions.productions).toHaveLength(1)
    expect(dateFilteredProductions.productions[0].id).toBe(production2.id)
  })
})