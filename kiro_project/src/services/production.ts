import db, { withTransaction } from '@/lib/database'
import { generateId, roundToTwo } from '@/lib/utils'
import { Production, ProductionInput, CreateProductionRequest } from '@/types'
import InventoryService from './inventory'
import AuditService from './audit'

export class ProductionService {
  // Create a new production run
  static async createProduction(
    data: CreateProductionRequest,
    actorId?: string
  ): Promise<Production> {
    return withTransaction(() => {
      // Validate inputs first
      const validation = this.validateInputs(data.institution_id, data.inputs)
      if (!validation.valid) {
        throw new Error(`Insufficient inventory: ${validation.issues.map(i => `${i.product_name}: need ${i.required}, have ${i.available}`).join('; ')}`)
      }

      // Get output product details
      const productStmt = db.prepare('SELECT name, unit FROM products WHERE id = ? AND institution_id = ?')
      const outputProduct = productStmt.get(data.product_id, data.institution_id) as { name: string; unit: string } | undefined
      
      if (!outputProduct) {
        throw new Error(`Output product not found: ${data.product_id}`)
      }

      // Calculate total input cost
      let totalInputCost = 0
      const enrichedInputs: ProductionInput[] = []

      for (const input of data.inputs) {
        const stock = InventoryService.getAvailableStock(data.institution_id, input.product_id)
        if (stock.total_qty < input.qty) {
          throw new Error(`Insufficient inventory for product ${input.product_id}`)
        }

        const avgCostPerUnit = stock.total_qty > 0 ? stock.total_value / stock.total_qty : 0
        totalInputCost += input.qty * avgCostPerUnit

        enrichedInputs.push({
          product_id: input.product_id,
          qty: input.qty,
          cost_per_unit: avgCostPerUnit
        })
      }

      // Create production record
      const production: Omit<Production, 'created_at'> = {
        id: generateId(),
        institution_id: data.institution_id,
        date: data.date,
        product_id: data.product_id,
        input_summary: enrichedInputs,
        output_qty: data.output_qty,
        unit: data.unit || outputProduct.unit,
        cost_total: roundToTwo(totalInputCost),
        status: 'planned'
      }

      const stmt = db.prepare(`
        INSERT INTO productions (
          id, institution_id, date, product_id, input_summary,
          output_qty, unit, cost_total, status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)

      stmt.run(
        production.id,
        production.institution_id,
        production.date,
        production.product_id,
        JSON.stringify(production.input_summary),
        production.output_qty,
        production.unit,
        production.cost_total,
        production.status
      )

      // Log the creation
      AuditService.logAction(
        'PRODUCTION_CREATED',
        'production',
        production.id,
        {
          product_id: production.product_id,
          output_qty: production.output_qty,
          input_count: enrichedInputs.length,
          total_cost: production.cost_total
        },
        data.institution_id,
        actorId
      )

      return this.getProductionById(production.id)!
    })
  }

  // Execute production (consume inputs and create output)
  static async executeProduction(
    productionId: string,
    actorId?: string
  ): Promise<Production> {
    return withTransaction(() => {
      const production = this.getProductionById(productionId)
      if (!production) {
        throw new Error(`Production not found: ${productionId}`)
      }

      if (production.status !== 'planned') {
        throw new Error(`Production cannot be executed. Current status: ${production.status}`)
      }

      // Update status to in_progress
      this.updateProductionStatus(productionId, 'in_progress', actorId)

      try {
        // Consume input materials
        let totalConsumedCost = 0
        const consumptionDetails: Array<{
          product_id: string
          qty: number
          cost: number
          batches: Array<{ batch_id: string; qty: number; cost_per_unit: number }>
        }> = []

        for (const input of production.input_summary) {
          const consumption = InventoryService.consumeInventory(
            production.institution_id,
            input.product_id,
            input.qty,
            'production',
            productionId,
            'FIFO',
            actorId
          )

          totalConsumedCost += consumption.total_cost
          consumptionDetails.push({
            product_id: input.product_id,
            qty: input.qty,
            cost: consumption.total_cost,
            batches: consumption.consumed
          })
        }

        // Calculate cost per unit for output
        const costPerUnit = production.output_qty > 0 ? totalConsumedCost / production.output_qty : 0

        // Create output inventory batch
        const outputBatch = InventoryService.createBatch(
          production.institution_id,
          production.product_id,
          production.output_qty,
          production.unit,
          production.date,
          'production',
          productionId,
          costPerUnit,
          undefined, // No expiry date for production output
          actorId
        )

        // Update production with actual costs and mark as completed
        const updateStmt = db.prepare(`
          UPDATE productions 
          SET cost_total = ?, status = ?
          WHERE id = ?
        `)
        updateStmt.run(roundToTwo(totalConsumedCost), 'completed', productionId)

        // Log the execution
        AuditService.logAction(
          'PRODUCTION_EXECUTED',
          'production',
          productionId,
          {
            consumed_inputs: consumptionDetails,
            output_batch_id: outputBatch.id,
            actual_cost: totalConsumedCost,
            cost_per_unit: costPerUnit
          },
          production.institution_id,
          actorId
        )

        return this.getProductionById(productionId)!

      } catch (error) {
        // If execution fails, revert status to planned
        this.updateProductionStatus(productionId, 'planned', actorId)
        throw error
      }
    })
  }

  // Cancel production and reverse any consumed inventory
  static async cancelProduction(
    productionId: string,
    reason: string,
    actorId?: string
  ): Promise<Production> {
    return withTransaction(() => {
      const production = this.getProductionById(productionId)
      if (!production) {
        throw new Error(`Production not found: ${productionId}`)
      }

      if (production.status === 'cancelled') {
        throw new Error('Production is already cancelled')
      }

      // If production was completed, we need to reverse the inventory changes
      if (production.status === 'completed') {
        // Find and remove the output batch
        const outputBatchStmt = db.prepare(`
          SELECT id FROM inventory_batches 
          WHERE source_type = 'production' AND source_id = ?
        `)
        const outputBatch = outputBatchStmt.get(productionId) as { id: string } | undefined

        if (outputBatch) {
          // Check if output batch has been consumed
          const batchStock = InventoryService.getBatchById(outputBatch.id)
          if (batchStock && batchStock.qty_on_hand < production.output_qty) {
            throw new Error('Cannot cancel production: output has been partially or fully consumed')
          }

          // Remove the output batch and its movements
          const deleteBatchStmt = db.prepare('DELETE FROM inventory_batches WHERE id = ?')
          const deleteMovementsStmt = db.prepare('DELETE FROM inventory_movements WHERE batch_id = ?')
          
          deleteMovementsStmt.run(outputBatch.id)
          deleteBatchStmt.run(outputBatch.id)
        }

        // Restore consumed input materials by creating adjustment batches
        for (const input of production.input_summary) {
          const costPerUnit = input.cost_per_unit || 0
          
          // Create adjustment batch to restore the consumed quantity
          InventoryService.createBatch(
            production.institution_id,
            input.product_id,
            input.qty,
            production.unit, // Use production unit as fallback
            new Date().toISOString().split('T')[0],
            'adjustment',
            `cancel-${productionId}`,
            costPerUnit,
            undefined,
            actorId
          )
        }
      }

      // Update production status to cancelled
      const updateStmt = db.prepare(`
        UPDATE productions 
        SET status = ?
        WHERE id = ?
      `)
      updateStmt.run('cancelled', productionId)

      // Log the cancellation
      AuditService.logAction(
        'PRODUCTION_CANCELLED',
        'production',
        productionId,
        {
          reason,
          previous_status: production.status,
          reversed_inventory: production.status === 'completed'
        },
        production.institution_id,
        actorId
      )

      return this.getProductionById(productionId)!
    })
  }

  // Validate input availability
  static validateInputs(
    institutionId: string,
    inputs: ProductionInput[]
  ): {
    valid: boolean
    issues: Array<{
      product_id: string
      product_name: string
      required: number
      available: number
      shortage: number
    }>
  } {
    const requirements = inputs.map(input => ({
      product_id: input.product_id,
      qty: input.qty
    }))

    return InventoryService.validateInventoryAvailability(institutionId, requirements)
  }

  // Get production by ID
  static getProductionById(id: string): Production | null {
    const stmt = db.prepare(`
      SELECT p.*, pr.name as product_name
      FROM productions p
      JOIN products pr ON p.product_id = pr.id
      WHERE p.id = ?
    `)
    const row = stmt.get(id) as any
    
    if (!row) return null
    
    return {
      id: row.id,
      institution_id: row.institution_id,
      date: row.date,
      product_id: row.product_id,
      input_summary: JSON.parse(row.input_summary || '[]'),
      output_qty: row.output_qty,
      unit: row.unit,
      cost_total: row.cost_total,
      status: row.status,
      created_at: new Date(row.created_at)
    }
  }

  // Get productions for an institution
  static getProductions(
    institutionId: string,
    filters: {
      status?: string
      product_id?: string
      date_from?: string
      date_to?: string
      limit?: number
      offset?: number
    } = {}
  ): {
    productions: Array<Production & { product_name: string; input_products: string[] }>
    total: number
  } {
    let whereConditions = ['p.institution_id = ?']
    const params: any[] = [institutionId]

    if (filters.status) {
      whereConditions.push('p.status = ?')
      params.push(filters.status)
    }

    if (filters.product_id) {
      whereConditions.push('p.product_id = ?')
      params.push(filters.product_id)
    }

    if (filters.date_from) {
      whereConditions.push('p.date >= ?')
      params.push(filters.date_from)
    }

    if (filters.date_to) {
      whereConditions.push('p.date <= ?')
      params.push(filters.date_to)
    }

    const whereClause = whereConditions.join(' AND ')

    // Get total count
    const countStmt = db.prepare(`
      SELECT COUNT(*) as total
      FROM productions p
      WHERE ${whereClause}
    `)
    const { total } = countStmt.get(...params) as { total: number }

    // Get productions with pagination
    const limit = filters.limit || 100
    const offset = filters.offset || 0

    const stmt = db.prepare(`
      SELECT 
        p.*,
        pr.name as product_name
      FROM productions p
      JOIN products pr ON p.product_id = pr.id
      WHERE ${whereClause}
      ORDER BY p.date DESC, p.created_at DESC
      LIMIT ? OFFSET ?
    `)

    const rows = stmt.all(...params, limit, offset) as any[]
    
    const productions = rows.map(row => {
      const inputSummary = JSON.parse(row.input_summary || '[]')
      
      // Get input product names
      const inputProductIds = inputSummary.map((input: ProductionInput) => input.product_id)
      const inputProducts: string[] = []
      
      if (inputProductIds.length > 0) {
        const placeholders = inputProductIds.map(() => '?').join(',')
        const inputStmt = db.prepare(`SELECT name FROM products WHERE id IN (${placeholders})`)
        const inputRows = inputStmt.all(...inputProductIds) as { name: string }[]
        inputProducts.push(...inputRows.map(r => r.name))
      }

      return {
        id: row.id,
        institution_id: row.institution_id,
        date: row.date,
        product_id: row.product_id,
        input_summary: inputSummary,
        output_qty: row.output_qty,
        unit: row.unit,
        cost_total: row.cost_total,
        status: row.status,
        created_at: new Date(row.created_at),
        product_name: row.product_name,
        input_products: inputProducts
      }
    })

    return { productions, total }
  }

  // Get production statistics
  static getProductionStatistics(
    institutionId: string,
    dateFrom?: string,
    dateTo?: string
  ): {
    total_productions: number
    completed_productions: number
    cancelled_productions: number
    total_output_qty: number
    total_cost: number
    avg_cost_per_unit: number
    by_product: Array<{
      product_id: string
      product_name: string
      production_count: number
      total_output: number
      total_cost: number
      avg_cost_per_unit: number
    }>
    by_status: Array<{
      status: string
      count: number
      percentage: number
    }>
  } {
    let whereClause = 'WHERE p.institution_id = ?'
    const params: any[] = [institutionId]

    if (dateFrom) {
      whereClause += ' AND p.date >= ?'
      params.push(dateFrom)
    }

    if (dateTo) {
      whereClause += ' AND p.date <= ?'
      params.push(dateTo)
    }

    // Overall statistics
    const overallStmt = db.prepare(`
      SELECT 
        COUNT(*) as total_productions,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_productions,
        SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled_productions,
        SUM(CASE WHEN status = 'completed' THEN output_qty ELSE 0 END) as total_output_qty,
        SUM(CASE WHEN status = 'completed' THEN cost_total ELSE 0 END) as total_cost
      FROM productions p
      ${whereClause}
    `)

    const overall = overallStmt.get(...params) as any
    const avgCostPerUnit = overall.total_output_qty > 0 ? overall.total_cost / overall.total_output_qty : 0

    // By product statistics
    const byProductStmt = db.prepare(`
      SELECT 
        p.product_id,
        pr.name as product_name,
        COUNT(*) as production_count,
        SUM(CASE WHEN p.status = 'completed' THEN p.output_qty ELSE 0 END) as total_output,
        SUM(CASE WHEN p.status = 'completed' THEN p.cost_total ELSE 0 END) as total_cost
      FROM productions p
      JOIN products pr ON p.product_id = pr.id
      ${whereClause}
      GROUP BY p.product_id, pr.name
      ORDER BY total_output DESC
    `)

    const byProduct = byProductStmt.all(...params) as any[]
    const enrichedByProduct = byProduct.map(row => ({
      ...row,
      total_output: roundToTwo(row.total_output || 0),
      total_cost: roundToTwo(row.total_cost || 0),
      avg_cost_per_unit: row.total_output > 0 ? roundToTwo(row.total_cost / row.total_output) : 0
    }))

    // By status statistics
    const byStatusStmt = db.prepare(`
      SELECT 
        status,
        COUNT(*) as count
      FROM productions p
      ${whereClause}
      GROUP BY status
      ORDER BY count DESC
    `)

    const byStatus = byStatusStmt.all(...params) as any[]
    const enrichedByStatus = byStatus.map(row => ({
      status: row.status,
      count: row.count,
      percentage: overall.total_productions > 0 ? roundToTwo((row.count / overall.total_productions) * 100) : 0
    }))

    return {
      total_productions: overall.total_productions || 0,
      completed_productions: overall.completed_productions || 0,
      cancelled_productions: overall.cancelled_productions || 0,
      total_output_qty: roundToTwo(overall.total_output_qty || 0),
      total_cost: roundToTwo(overall.total_cost || 0),
      avg_cost_per_unit: roundToTwo(avgCostPerUnit),
      by_product: enrichedByProduct,
      by_status: enrichedByStatus
    }
  }

  // Get production cost analysis
  static getProductionCostAnalysis(
    institutionId: string,
    productionId?: string
  ): Array<{
    production_id: string
    date: string
    product_name: string
    output_qty: number
    total_cost: number
    cost_per_unit: number
    input_breakdown: Array<{
      product_name: string
      qty: number
      cost_per_unit: number
      total_cost: number
      percentage: number
    }>
  }> {
    let whereClause = 'WHERE p.institution_id = ? AND p.status = ?'
    const params: any[] = [institutionId, 'completed']

    if (productionId) {
      whereClause += ' AND p.id = ?'
      params.push(productionId)
    }

    const stmt = db.prepare(`
      SELECT 
        p.*,
        pr.name as product_name
      FROM productions p
      JOIN products pr ON p.product_id = pr.id
      ${whereClause}
      ORDER BY p.date DESC
    `)

    const productions = stmt.all(...params) as any[]
    
    return productions.map(production => {
      const inputSummary = JSON.parse(production.input_summary || '[]')
      const totalCost = production.cost_total || 0
      
      // Get input product details and calculate breakdown
      const inputBreakdown = inputSummary.map((input: ProductionInput) => {
        const productStmt = db.prepare('SELECT name FROM products WHERE id = ?')
        const product = productStmt.get(input.product_id) as { name: string } | undefined
        
        const inputTotalCost = input.qty * (input.cost_per_unit || 0)
        const percentage = totalCost > 0 ? (inputTotalCost / totalCost) * 100 : 0
        
        return {
          product_name: product?.name || 'Unknown Product',
          qty: input.qty,
          cost_per_unit: roundToTwo(input.cost_per_unit || 0),
          total_cost: roundToTwo(inputTotalCost),
          percentage: roundToTwo(percentage)
        }
      })

      return {
        production_id: production.id,
        date: production.date,
        product_name: production.product_name,
        output_qty: production.output_qty,
        total_cost: roundToTwo(totalCost),
        cost_per_unit: production.output_qty > 0 ? roundToTwo(totalCost / production.output_qty) : 0,
        input_breakdown: inputBreakdown
      }
    })
  }

  // Update production status
  private static updateProductionStatus(
    productionId: string,
    status: 'planned' | 'in_progress' | 'completed' | 'cancelled',
    actorId?: string
  ): void {
    const stmt = db.prepare('UPDATE productions SET status = ? WHERE id = ?')
    stmt.run(status, productionId)

    // Log status change
    AuditService.logAction(
      'PRODUCTION_STATUS_CHANGED',
      'production',
      productionId,
      { new_status: status },
      undefined,
      actorId
    )
  }

  // Get production efficiency metrics
  static getProductionEfficiency(
    institutionId: string,
    dateFrom?: string,
    dateTo?: string
  ): {
    total_input_cost: number
    total_output_value: number
    efficiency_ratio: number
    waste_percentage: number
    top_efficient_products: Array<{
      product_name: string
      efficiency_ratio: number
      production_count: number
    }>
  } {
    let whereClause = 'WHERE p.institution_id = ? AND p.status = ?'
    const params: any[] = [institutionId, 'completed']

    if (dateFrom) {
      whereClause += ' AND p.date >= ?'
      params.push(dateFrom)
    }

    if (dateTo) {
      whereClause += ' AND p.date <= ?'
      params.push(dateTo)
    }

    // Calculate overall efficiency
    const efficiencyStmt = db.prepare(`
      SELECT 
        SUM(p.cost_total) as total_input_cost,
        SUM(p.output_qty * pr.price_per_unit) as total_output_value
      FROM productions p
      JOIN products pr ON p.product_id = pr.id
      ${whereClause}
    `)

    const efficiency = efficiencyStmt.get(...params) as any
    const totalInputCost = efficiency.total_input_cost || 0
    const totalOutputValue = efficiency.total_output_value || 0
    const efficiencyRatio = totalInputCost > 0 ? totalOutputValue / totalInputCost : 0
    const wastePercentage = efficiencyRatio > 0 ? Math.max(0, (1 - efficiencyRatio) * 100) : 0

    // Get top efficient products
    const topProductsStmt = db.prepare(`
      SELECT 
        pr.name as product_name,
        COUNT(*) as production_count,
        AVG(p.output_qty * pr.price_per_unit / p.cost_total) as efficiency_ratio
      FROM productions p
      JOIN products pr ON p.product_id = pr.id
      ${whereClause} AND p.cost_total > 0
      GROUP BY p.product_id, pr.name
      HAVING production_count >= 2
      ORDER BY efficiency_ratio DESC
      LIMIT 5
    `)

    const topProducts = topProductsStmt.all(...params) as any[]
    const enrichedTopProducts = topProducts.map(row => ({
      product_name: row.product_name,
      efficiency_ratio: roundToTwo(row.efficiency_ratio || 0),
      production_count: row.production_count
    }))

    return {
      total_input_cost: roundToTwo(totalInputCost),
      total_output_value: roundToTwo(totalOutputValue),
      efficiency_ratio: roundToTwo(efficiencyRatio),
      waste_percentage: roundToTwo(wastePercentage),
      top_efficient_products: enrichedTopProducts
    }
  }
}

export default ProductionService