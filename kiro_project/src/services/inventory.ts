import db, { withTransaction } from '@/lib/database'
import { generateId, calculateFIFOConsumption, roundToTwo } from '@/lib/utils'
import { InventoryBatch, InventoryMovement, Product } from '@/types'
import AuditService from './audit'

export class InventoryService {
  // Create inventory batch
  static async createBatch(
    institutionId: string,
    productId: string,
    qty: number,
    unit: string,
    receivedDate: string,
    sourceType: 'purchase' | 'production' | 'adjustment',
    sourceId: string,
    costPerUnit: number,
    expiryDate?: string,
    actorId?: string
  ): Promise<InventoryBatch> {
    return withTransaction(() => {
    const batch: Omit<InventoryBatch, 'created_at'> = {
      id: generateId(),
      institution_id: institutionId,
      product_id: productId,
      qty_on_hand: qty,
      unit,
      received_date: receivedDate,
      source_type: sourceType,
      source_id: sourceId,
      cost_per_unit: costPerUnit,
      expiry_date: expiryDate
    }

    const stmt = db.prepare(`
      INSERT INTO inventory_batches (
        id, institution_id, product_id, qty_on_hand, unit, 
        received_date, source_type, source_id, cost_per_unit, expiry_date
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)

    stmt.run(
      batch.id,
      batch.institution_id,
      batch.product_id,
      batch.qty_on_hand,
      batch.unit,
      batch.received_date,
      batch.source_type,
      batch.source_id || null,
      isNaN(batch.cost_per_unit) ? 0 : batch.cost_per_unit,
      batch.expiry_date || null
    )

    // Create inventory movement
    this.recordMovement(
      institutionId,
      batch.id,
      productId,
      'in',
      qty,
      unit,
      sourceType,
      sourceId,
      actorId
    )

      return this.getBatchById(batch.id)!
    })
  }

  // Record inventory movement
  static recordMovement(
    institutionId: string,
    batchId: string | null,
    productId: string,
    movementType: 'in' | 'out',
    qty: number,
    unit: string,
    relatedType?: string,
    relatedId?: string,
    actorId?: string,
    metadata?: Record<string, any>
  ): InventoryMovement {
    const movement: Omit<InventoryMovement, 'created_at'> = {
      id: generateId(),
      institution_id: institutionId,
      batch_id: batchId || undefined,
      product_id: productId,
      movement_type: movementType,
      qty,
      unit,
      related_type: relatedType as 'sale' | 'production' | 'waste' | 'transfer' | 'adjustment' | 'purchase' | undefined,
      related_id: relatedId,
      metadata: metadata || {}
    }

    const stmt = db.prepare(`
      INSERT INTO inventory_movements (
        id, institution_id, batch_id, product_id, movement_type,
        qty, unit, related_type, related_id, metadata
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)

    stmt.run(
      movement.id,
      movement.institution_id,
      movement.batch_id,
      movement.product_id,
      movement.movement_type,
      movement.qty,
      movement.unit,
      movement.related_type,
      movement.related_id,
      JSON.stringify(movement.metadata)
    )

    // Update batch quantity if batch is specified
    if (batchId && movementType === 'out') {
      const updateStmt = db.prepare(`
        UPDATE inventory_batches 
        SET qty_on_hand = qty_on_hand - ?
        WHERE id = ?
      `)
      updateStmt.run(qty, batchId)
    }

    // Log the movement
    // TODO: Add audit logging back when we have sync version

    return this.getMovementById(movement.id)!
  }

  // Get available stock for a product
  static getAvailableStock(institutionId: string, productId: string): {
    total_qty: number
    total_value: number
    batches: Array<InventoryBatch & { product_name: string }>
  } {
    const stmt = db.prepare(`
      SELECT 
        ib.*,
        p.name as product_name
      FROM inventory_batches ib
      JOIN products p ON ib.product_id = p.id
      WHERE ib.institution_id = ? AND ib.product_id = ? AND ib.qty_on_hand > 0
      ORDER BY ib.received_date ASC
    `)

    const batches = stmt.all(institutionId, productId) as any[]
    const mappedBatches = batches.map(batch => ({
      ...batch,
      created_at: new Date(batch.created_at)
    }))

    const totalQty = batches.reduce((sum, batch) => sum + batch.qty_on_hand, 0)
    const totalValue = batches.reduce((sum, batch) => sum + (batch.qty_on_hand * batch.cost_per_unit), 0)

    return {
      total_qty: roundToTwo(totalQty),
      total_value: roundToTwo(totalValue),
      batches: mappedBatches
    }
  }

  // Get all stock levels for an institution
  static getStockLevels(institutionId: string): Array<{
    product_id: string
    product_name: string
    category: string
    unit: string
    total_qty: number
    total_value: number
    batch_count: number
  }> {
    const stmt = db.prepare(`
      SELECT 
        p.id as product_id,
        p.name as product_name,
        p.category,
        p.unit,
        COALESCE(SUM(ib.qty_on_hand), 0) as total_qty,
        COALESCE(SUM(ib.qty_on_hand * ib.cost_per_unit), 0) as total_value,
        COUNT(ib.id) as batch_count
      FROM products p
      LEFT JOIN inventory_batches ib ON p.id = ib.product_id AND ib.qty_on_hand > 0
      WHERE p.institution_id = ?
      GROUP BY p.id, p.name, p.category, p.unit
      ORDER BY p.category, p.name
    `)

    const rows = stmt.all(institutionId) as any[]
    return rows.map(row => ({
      ...row,
      total_qty: roundToTwo(row.total_qty || 0),
      total_value: roundToTwo(row.total_value || 0)
    }))
  }

  // Select batches for consumption using FIFO or FEFO
  static selectBatchesForConsumption(
    institutionId: string,
    productId: string,
    requiredQty: number,
    method: 'FIFO' | 'FEFO' = 'FIFO'
  ): Array<{ batch_id: string; qty: number; cost_per_unit: number; expiry_date?: string }> {
    let orderBy = 'received_date ASC'
    
    if (method === 'FEFO') {
      // First Expired, First Out - prioritize batches with earliest expiry dates
      orderBy = 'CASE WHEN expiry_date IS NULL THEN 1 ELSE 0 END, expiry_date ASC, received_date ASC'
    }

    const stmt = db.prepare(`
      SELECT id, qty_on_hand, received_date, cost_per_unit, expiry_date
      FROM inventory_batches
      WHERE institution_id = ? AND product_id = ? AND qty_on_hand > 0
      ORDER BY ${orderBy}
    `)

    const batches = stmt.all(institutionId, productId) as Array<{
      id: string
      qty_on_hand: number
      received_date: string
      cost_per_unit: number
      expiry_date?: string
    }>

    return this.calculateBatchConsumption(batches, requiredQty)
  }

  // Enhanced batch consumption calculation with expiry support
  private static calculateBatchConsumption(
    batches: Array<{ id: string; qty_on_hand: number; received_date: string; cost_per_unit: number; expiry_date?: string }>,
    requiredQty: number
  ): Array<{ batch_id: string; qty: number; cost_per_unit: number; expiry_date?: string }> {
    const consumption: Array<{ batch_id: string; qty: number; cost_per_unit: number; expiry_date?: string }> = []
    let remainingQty = requiredQty
    
    for (const batch of batches) {
      if (remainingQty <= 0) break
      
      const qtyToConsume = Math.min(batch.qty_on_hand, remainingQty)
      if (qtyToConsume > 0) {
        consumption.push({
          batch_id: batch.id,
          qty: qtyToConsume,
          cost_per_unit: batch.cost_per_unit || 0,
          expiry_date: batch.expiry_date
        })
        remainingQty -= qtyToConsume
      }
    }
    
    return consumption
  }

  // Consume inventory for production or sales with enhanced tracking
  static consumeInventory(
    institutionId: string,
    productId: string,
    requiredQty: number,
    relatedType: string,
    relatedId: string,
    method: 'FIFO' | 'FEFO' = 'FIFO',
    actorId?: string
  ): {
    consumed: Array<{ batch_id: string; qty: number; cost_per_unit: number; expiry_date?: string }>
    total_cost: number
    weighted_avg_cost: number
  } {
    return withTransaction(() => {
      // Get product unit for proper tracking
      const productStmt = db.prepare('SELECT unit FROM products WHERE id = ?')
      const product = productStmt.get(productId) as { unit: string } | undefined
      
      if (!product) {
        throw new Error(`Product not found: ${productId}`)
      }

      // Select batches for consumption
      const consumption = this.selectBatchesForConsumption(institutionId, productId, requiredQty, method)
      
      if (consumption.length === 0) {
        throw new Error('No inventory batches available for consumption')
      }

      const totalAvailable = consumption.reduce((sum, item) => sum + item.qty, 0)
      if (totalAvailable < requiredQty) {
        throw new Error(`Insufficient inventory. Required: ${requiredQty}, Available: ${totalAvailable}`)
      }

      let totalCost = 0
      let totalQty = 0

      // Record movements for each batch
      for (const item of consumption) {
        this.recordMovement(
          institutionId,
          item.batch_id,
          productId,
          'out',
          item.qty,
          product.unit,
          relatedType,
          relatedId,
          actorId,
          {
            method_used: method,
            expiry_date: item.expiry_date,
            cost_per_unit: item.cost_per_unit
          }
        )

        totalCost += item.qty * (item.cost_per_unit || 0)
        totalQty += item.qty
      }

      const weightedAvgCost = totalQty > 0 ? totalCost / totalQty : 0

      return {
        consumed: consumption,
        total_cost: roundToTwo(totalCost),
        weighted_avg_cost: roundToTwo(weightedAvgCost)
      }
    })
  }

  // Get batch by ID
  static getBatchById(id: string): InventoryBatch | null {
    const stmt = db.prepare('SELECT * FROM inventory_batches WHERE id = ?')
    const row = stmt.get(id) as any
    
    if (!row) return null
    
    return {
      ...row,
      created_at: new Date(row.created_at)
    }
  }

  // Get movement by ID
  static getMovementById(id: string): InventoryMovement | null {
    const stmt = db.prepare('SELECT * FROM inventory_movements WHERE id = ?')
    const row = stmt.get(id) as any
    
    if (!row) return null
    
    return {
      ...row,
      metadata: JSON.parse(row.metadata || '{}'),
      created_at: new Date(row.created_at)
    }
  }

  // Get inventory movements for a product
  static getMovements(
    institutionId: string,
    productId?: string,
    limit: number = 100
  ): Array<InventoryMovement & { product_name: string }> {
    let query = `
      SELECT 
        im.*,
        p.name as product_name
      FROM inventory_movements im
      JOIN products p ON im.product_id = p.id
      WHERE im.institution_id = ?
    `
    const params: any[] = [institutionId]

    if (productId) {
      query += ' AND im.product_id = ?'
      params.push(productId)
    }

    query += ' ORDER BY im.created_at DESC LIMIT ?'
    params.push(limit)

    const stmt = db.prepare(query)
    const rows = stmt.all(...params) as any[]
    
    return rows.map(row => ({
      ...row,
      metadata: JSON.parse(row.metadata || '{}'),
      created_at: new Date(row.created_at)
    }))
  }

  // Get low stock products
  static getLowStockProducts(
    institutionId: string,
    threshold: number = 10
  ): Array<{
    product_id: string
    product_name: string
    category: string
    current_qty: number
    threshold: number
  }> {
    const stmt = db.prepare(`
      SELECT 
        p.id as product_id,
        p.name as product_name,
        p.category,
        COALESCE(SUM(ib.qty_on_hand), 0) as current_qty,
        ? as threshold
      FROM products p
      LEFT JOIN inventory_batches ib ON p.id = ib.product_id AND ib.qty_on_hand > 0
      WHERE p.institution_id = ?
      GROUP BY p.id, p.name, p.category
      HAVING current_qty <= ?
      ORDER BY current_qty ASC
    `)

    const rows = stmt.all(threshold, institutionId, threshold) as any[]
    return rows.map(row => ({
      ...row,
      current_qty: roundToTwo(row.current_qty || 0)
    }))
  }

  // Get expiring batches
  static getExpiringBatches(
    institutionId: string,
    daysAhead: number = 7
  ): Array<InventoryBatch & { product_name: string; days_to_expiry: number }> {
    const futureDate = new Date()
    futureDate.setDate(futureDate.getDate() + daysAhead)
    const futureDateStr = futureDate.toISOString().split('T')[0]

    const stmt = db.prepare(`
      SELECT 
        ib.*,
        p.name as product_name,
        CAST((julianday(ib.expiry_date) - julianday('now')) AS INTEGER) as days_to_expiry
      FROM inventory_batches ib
      JOIN products p ON ib.product_id = p.id
      WHERE ib.institution_id = ? 
        AND ib.expiry_date IS NOT NULL 
        AND ib.expiry_date <= ?
        AND ib.qty_on_hand > 0
      ORDER BY ib.expiry_date ASC
    `)

    const rows = stmt.all(institutionId, futureDateStr) as any[]
    return rows.map(row => ({
      ...row,
      created_at: new Date(row.created_at)
    }))
  }

  // Adjust inventory (for corrections)
  static async adjustInventory(
    institutionId: string,
    productId: string,
    adjustmentQty: number,
    reason: string,
    actorId?: string
  ): Promise<void> {
    const adjustmentId = generateId()
    
    // Get product unit for proper tracking
    const productStmt = db.prepare('SELECT unit FROM products WHERE id = ?')
    const product = productStmt.get(productId) as { unit: string } | undefined
    
    if (!product) {
      throw new Error(`Product not found: ${productId}`)
    }
    
    if (adjustmentQty > 0) {
      // Positive adjustment - create new batch
      await this.createBatch(
        institutionId,
        productId,
        adjustmentQty,
        product.unit,
        new Date().toISOString().split('T')[0],
        'adjustment',
        adjustmentId,
        0, // No cost for adjustments
        undefined,
        actorId
      )
    } else {
      // Negative adjustment - consume from existing batches
      await this.consumeInventory(
        institutionId,
        productId,
        Math.abs(adjustmentQty),
        'adjustment',
        adjustmentId,
        'FIFO',
        actorId
      )
    }

    // Log the adjustment
    await AuditService.logAction(
      'INVENTORY_ADJUSTMENT',
      'inventory',
      adjustmentId,
      {
        product_id: productId,
        adjustment_qty: adjustmentQty,
        reason
      },
      institutionId,
      actorId
    )
  }

  // Get detailed stock analysis for a product
  static getStockAnalysis(
    institutionId: string,
    productId: string
  ): {
    current_stock: number
    total_value: number
    weighted_avg_cost: number
    oldest_batch_date: string | null
    newest_batch_date: string | null
    expiring_soon: number
    expired: number
    batch_count: number
    batches: Array<InventoryBatch & { product_name: string; days_to_expiry?: number }>
  } {
    const stmt = db.prepare(`
      SELECT 
        ib.*,
        p.name as product_name,
        CASE 
          WHEN ib.expiry_date IS NOT NULL 
          THEN CAST((julianday(ib.expiry_date) - julianday('now')) AS INTEGER)
          ELSE NULL 
        END as days_to_expiry
      FROM inventory_batches ib
      JOIN products p ON ib.product_id = p.id
      WHERE ib.institution_id = ? AND ib.product_id = ? AND ib.qty_on_hand > 0
      ORDER BY ib.received_date ASC
    `)

    const batches = stmt.all(institutionId, productId) as any[]
    const mappedBatches = batches.map(batch => ({
      ...batch,
      created_at: new Date(batch.created_at)
    }))

    const currentStock = batches.reduce((sum, batch) => sum + batch.qty_on_hand, 0)
    const totalValue = batches.reduce((sum, batch) => sum + (batch.qty_on_hand * batch.cost_per_unit), 0)
    const weightedAvgCost = currentStock > 0 ? totalValue / currentStock : 0

    const expiringSoon = batches.filter(b => b.days_to_expiry !== null && b.days_to_expiry <= 7 && b.days_to_expiry >= 0)
      .reduce((sum, batch) => sum + batch.qty_on_hand, 0)
    
    const expired = batches.filter(b => b.days_to_expiry !== null && b.days_to_expiry < 0)
      .reduce((sum, batch) => sum + batch.qty_on_hand, 0)

    const oldestBatchDate = batches.length > 0 ? batches[0].received_date : null
    const newestBatchDate = batches.length > 0 ? batches[batches.length - 1].received_date : null

    return {
      current_stock: roundToTwo(currentStock),
      total_value: roundToTwo(totalValue),
      weighted_avg_cost: roundToTwo(weightedAvgCost),
      oldest_batch_date: oldestBatchDate,
      newest_batch_date: newestBatchDate,
      expiring_soon: roundToTwo(expiringSoon),
      expired: roundToTwo(expired),
      batch_count: batches.length,
      batches: mappedBatches
    }
  }

  // Get inventory turnover analysis
  static getInventoryTurnover(
    institutionId: string,
    productId?: string,
    days: number = 30
  ): Array<{
    product_id: string
    product_name: string
    current_stock: number
    total_consumed: number
    total_received: number
    turnover_ratio: number
    days_of_supply: number
  }> {
    const dateFrom = new Date()
    dateFrom.setDate(dateFrom.getDate() - days)
    const dateFromStr = dateFrom.toISOString().split('T')[0]

    let whereClause = 'WHERE p.institution_id = ?'
    const params: any[] = [institutionId]

    if (productId) {
      whereClause += ' AND p.id = ?'
      params.push(productId)
    }

    const stmt = db.prepare(`
      SELECT 
        p.id as product_id,
        p.name as product_name,
        COALESCE(current_stock.qty, 0) as current_stock,
        COALESCE(consumed.qty, 0) as total_consumed,
        COALESCE(received.qty, 0) as total_received
      FROM products p
      LEFT JOIN (
        SELECT 
          product_id,
          SUM(qty_on_hand) as qty
        FROM inventory_batches 
        WHERE institution_id = ? AND qty_on_hand > 0
        GROUP BY product_id
      ) current_stock ON p.id = current_stock.product_id
      LEFT JOIN (
        SELECT 
          product_id,
          SUM(qty) as qty
        FROM inventory_movements 
        WHERE institution_id = ? AND movement_type = 'out' AND created_at >= ?
        GROUP BY product_id
      ) consumed ON p.id = consumed.product_id
      LEFT JOIN (
        SELECT 
          product_id,
          SUM(qty) as qty
        FROM inventory_movements 
        WHERE institution_id = ? AND movement_type = 'in' AND created_at >= ?
        GROUP BY product_id
      ) received ON p.id = received.product_id
      ${whereClause}
      ORDER BY p.name
    `)

    const results = stmt.all(institutionId, institutionId, dateFromStr, institutionId, dateFromStr, ...params) as any[]

    return results.map(row => {
      const dailyConsumption = row.total_consumed / days
      const turnoverRatio = row.current_stock > 0 ? row.total_consumed / row.current_stock : 0
      const daysOfSupply = dailyConsumption > 0 ? row.current_stock / dailyConsumption : 999

      return {
        product_id: row.product_id,
        product_name: row.product_name,
        current_stock: roundToTwo(row.current_stock),
        total_consumed: roundToTwo(row.total_consumed),
        total_received: roundToTwo(row.total_received),
        turnover_ratio: roundToTwo(turnoverRatio),
        days_of_supply: roundToTwo(Math.min(daysOfSupply, 999))
      }
    })
  }

  // Sync methods for sales service
  static getAvailableStockSync(productId: string, institutionId: string): number {
    const stock = this.getAvailableStock(institutionId, productId)
    return stock.total_qty
  }

  static consumeInventorySync(
    productId: string,
    qty: number,
    institutionId: string,
    relatedType: string,
    relatedId: string
  ): void {
    this.consumeInventory(
      institutionId,
      productId,
      qty,
      relatedType,
      relatedId,
      'FIFO'
    )
  }

  // Validate inventory availability before consumption
  static validateInventoryAvailability(
    institutionId: string,
    requirements: Array<{ product_id: string; qty: number }>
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
    const issues: Array<{
      product_id: string
      product_name: string
      required: number
      available: number
      shortage: number
    }> = []

    for (const requirement of requirements) {
      const stock = this.getAvailableStock(institutionId, requirement.product_id)
      
      if (stock.total_qty < requirement.qty) {
        const productStmt = db.prepare('SELECT name FROM products WHERE id = ?')
        const product = productStmt.get(requirement.product_id) as { name: string } | undefined
        
        issues.push({
          product_id: requirement.product_id,
          product_name: product?.name || 'Unknown Product',
          required: requirement.qty,
          available: stock.total_qty,
          shortage: requirement.qty - stock.total_qty
        })
      }
    }

    return {
      valid: issues.length === 0,
      issues
    }
  }

  // Get inventory movements with enhanced filtering
  static getMovementsWithFilters(
    institutionId: string,
    filters: {
      product_id?: string
      movement_type?: 'in' | 'out'
      related_type?: string
      date_from?: string
      date_to?: string
      limit?: number
      offset?: number
    } = {}
  ): {
    movements: Array<InventoryMovement & { product_name: string; batch_info?: any }>
    total: number
  } {
    let whereConditions = ['im.institution_id = ?']
    const params: any[] = [institutionId]

    if (filters.product_id) {
      whereConditions.push('im.product_id = ?')
      params.push(filters.product_id)
    }

    if (filters.movement_type) {
      whereConditions.push('im.movement_type = ?')
      params.push(filters.movement_type)
    }

    if (filters.related_type) {
      whereConditions.push('im.related_type = ?')
      params.push(filters.related_type)
    }

    if (filters.date_from) {
      whereConditions.push('DATE(im.created_at) >= ?')
      params.push(filters.date_from)
    }

    if (filters.date_to) {
      whereConditions.push('DATE(im.created_at) <= ?')
      params.push(filters.date_to)
    }

    const whereClause = whereConditions.join(' AND ')

    // Get total count
    const countStmt = db.prepare(`
      SELECT COUNT(*) as total
      FROM inventory_movements im
      WHERE ${whereClause}
    `)
    const { total } = countStmt.get(...params) as { total: number }

    // Get movements with pagination
    const limit = filters.limit || 100
    const offset = filters.offset || 0

    const stmt = db.prepare(`
      SELECT 
        im.*,
        p.name as product_name,
        ib.received_date as batch_received_date,
        ib.expiry_date as batch_expiry_date,
        ib.cost_per_unit as batch_cost_per_unit
      FROM inventory_movements im
      JOIN products p ON im.product_id = p.id
      LEFT JOIN inventory_batches ib ON im.batch_id = ib.id
      WHERE ${whereClause}
      ORDER BY im.created_at DESC
      LIMIT ? OFFSET ?
    `)

    const rows = stmt.all(...params, limit, offset) as any[]
    
    const movements = rows.map(row => ({
      ...row,
      metadata: JSON.parse(row.metadata || '{}'),
      created_at: new Date(row.created_at),
      batch_info: row.batch_id ? {
        received_date: row.batch_received_date,
        expiry_date: row.batch_expiry_date,
        cost_per_unit: row.batch_cost_per_unit
      } : null
    }))

    return { movements, total }
  }
}

export default InventoryService