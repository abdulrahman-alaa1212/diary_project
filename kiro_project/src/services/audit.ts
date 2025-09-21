import { dbService, DatabaseError } from '@/lib/database'
import { generateId } from '@/lib/utils'
import { AuditLog } from '@/types'
import crypto from 'crypto'

export class AuditService {
  private static instance: AuditService
  private auditQueue: AuditEntry[] = []
  private isProcessing = false

  private constructor() {}

  public static getInstance(): AuditService {
    if (!AuditService.instance) {
      AuditService.instance = new AuditService()
    }
    return AuditService.instance
  }

  // Enhanced audit logging with immutable trail
  static async logAction(
    action: string,
    objectType: string,
    objectId?: string,
    delta?: Record<string, any>,
    institutionId?: string,
    actorId?: string,
    metadata?: Record<string, any>
  ): Promise<string> {
    const auditId = generateId()
    const timestamp = new Date().toISOString()
    
    // Create immutable audit entry with hash
    const auditData = {
      id: auditId,
      institution_id: institutionId,
      actor_id: actorId,
      action,
      object_type: objectType,
      object_id: objectId,
      delta: JSON.stringify(delta || {}),
      metadata: JSON.stringify(metadata || {}),
      created_at: timestamp
    }

    // Generate hash for immutability verification
    const hash = this.generateAuditHash(auditData)
    auditData.metadata = JSON.stringify({ ...metadata, hash })

    try {
      dbService.withTransaction(() => {
        dbService.insert('audit_logs', auditData)
      })
      
      return auditId
    } catch (error) {
      throw new DatabaseError('AUDIT_LOG_FAILED', `Failed to create audit log: ${error}`, auditData)
    }
  }

  // Generate cryptographic hash for audit entry immutability
  private static generateAuditHash(auditData: any): string {
    const hashInput = `${auditData.id}|${auditData.action}|${auditData.object_type}|${auditData.object_id}|${auditData.delta}|${auditData.created_at}`
    return crypto.createHash('sha256').update(hashInput).digest('hex')
  }

  // Verify audit trail integrity
  static verifyAuditIntegrity(auditId: string): boolean {
    try {
      const audit = dbService.findById('audit_logs', auditId)
      if (!audit) return false

      const metadata = JSON.parse(audit.metadata || '{}')
      const storedHash = metadata.hash

      if (!storedHash) return false

      // Recreate hash and compare
      const expectedHash = this.generateAuditHash({
        id: audit.id,
        action: audit.action,
        object_type: audit.object_type,
        object_id: audit.object_id,
        delta: audit.delta,
        created_at: audit.created_at
      })

      return storedHash === expectedHash
    } catch (error) {
      return false
    }
  }

  // Batch audit logging for performance
  static async logBatchActions(entries: BatchAuditEntry[]): Promise<string[]> {
    const auditIds: string[] = []
    
    try {
      dbService.withTransaction(() => {
        for (const entry of entries) {
          const auditId = generateId()
          const timestamp = new Date().toISOString()
          
          const auditData = {
            id: auditId,
            institution_id: entry.institutionId,
            actor_id: entry.actorId,
            action: entry.action,
            object_type: entry.objectType,
            object_id: entry.objectId,
            delta: JSON.stringify(entry.delta || {}),
            metadata: JSON.stringify(entry.metadata || {}),
            created_at: timestamp
          }

          const hash = this.generateAuditHash(auditData)
          auditData.metadata = JSON.stringify({ ...entry.metadata, hash })

          dbService.insert('audit_logs', auditData)
          auditIds.push(auditId)
        }
      })
      
      return auditIds
    } catch (error) {
      throw new DatabaseError('BATCH_AUDIT_LOG_FAILED', `Failed to create batch audit logs: ${error}`, entries)
    }
  }

  // Get audit trail for a specific object
  static getAuditTrail(objectType: string, objectId: string): AuditLog[] {
    try {
      const results = dbService.executeQuery(`
        SELECT * FROM audit_logs 
        WHERE object_type = ? AND object_id = ?
        ORDER BY created_at DESC
      `, [objectType, objectId])

      return results.map(row => ({
        ...row,
        delta: JSON.parse(row.delta || '{}'),
        metadata: JSON.parse(row.metadata || '{}'),
        created_at: new Date(row.created_at)
      }))
    } catch (error) {
      throw new DatabaseError('AUDIT_TRAIL_RETRIEVAL_FAILED', `Failed to get audit trail: ${error}`, { objectType, objectId })
    }
  }

  // Get audit trail for an institution
  static getInstitutionAuditTrail(institutionId: string, limit: number = 100): AuditLog[] {
    try {
      const results = dbService.executeQuery(`
        SELECT * FROM audit_logs 
        WHERE institution_id = ?
        ORDER BY created_at DESC
        LIMIT ?
      `, [institutionId, limit])

      return results.map(row => ({
        ...row,
        delta: JSON.parse(row.delta || '{}'),
        metadata: JSON.parse(row.metadata || '{}'),
        created_at: new Date(row.created_at)
      }))
    } catch (error) {
      throw new DatabaseError('INSTITUTION_AUDIT_TRAIL_FAILED', `Failed to get institution audit trail: ${error}`, { institutionId, limit })
    }
  }

  // Get audit statistics
  static getAuditStatistics(institutionId?: string): AuditStatistics {
    try {
      let query = `
        SELECT 
          action,
          object_type,
          COUNT(*) as count,
          DATE(created_at) as date
        FROM audit_logs
      `
      const params: any[] = []

      if (institutionId) {
        query += ' WHERE institution_id = ?'
        params.push(institutionId)
      }

      query += ' GROUP BY action, object_type, DATE(created_at) ORDER BY created_at DESC'

      const results = dbService.executeQuery(query, params)
      
      const totalEntries = results.reduce((sum, row) => sum + row.count, 0)
      const actionCounts = results.reduce((acc, row) => {
        acc[row.action] = (acc[row.action] || 0) + row.count
        return acc
      }, {} as Record<string, number>)

      const objectTypeCounts = results.reduce((acc, row) => {
        acc[row.object_type] = (acc[row.object_type] || 0) + row.count
        return acc
      }, {} as Record<string, number>)

      return {
        totalEntries,
        actionCounts,
        objectTypeCounts,
        dailyActivity: results
      }
    } catch (error) {
      throw new DatabaseError('AUDIT_STATISTICS_FAILED', `Failed to get audit statistics: ${error}`, { institutionId })
    }
  }

  // Search audit logs
  static searchAuditLogs(
    institutionId?: string,
    action?: string,
    objectType?: string,
    actorId?: string,
    dateFrom?: string,
    dateTo?: string,
    limit: number = 100
  ): AuditLog[] {
    try {
      let query = 'SELECT * FROM audit_logs WHERE 1=1'
      const params: any[] = []

      if (institutionId) {
        query += ' AND institution_id = ?'
        params.push(institutionId)
      }

      if (action) {
        query += ' AND action = ?'
        params.push(action)
      }

      if (objectType) {
        query += ' AND object_type = ?'
        params.push(objectType)
      }

      if (actorId) {
        query += ' AND actor_id = ?'
        params.push(actorId)
      }

      if (dateFrom) {
        query += ' AND created_at >= ?'
        params.push(dateFrom)
      }

      if (dateTo) {
        query += ' AND created_at <= ?'
        params.push(dateTo)
      }

      query += ' ORDER BY created_at DESC LIMIT ?'
      params.push(limit)

      const results = dbService.executeQuery(query, params)
      return results.map(row => ({
        ...row,
        delta: JSON.parse(row.delta || '{}'),
        metadata: JSON.parse(row.metadata || '{}'),
        created_at: new Date(row.created_at)
      }))
    } catch (error) {
      throw new DatabaseError('AUDIT_SEARCH_FAILED', `Failed to search audit logs: ${error}`, {
        institutionId, action, objectType, actorId, dateFrom, dateTo, limit
      })
    }
  }

  // Log purchase creation
  static async logPurchaseCreation(purchase: any, actorId?: string): Promise<void> {
    await this.logAction(
      'CREATE_PURCHASE',
      'purchase',
      purchase.id,
      {
        supplier_id: purchase.supplier_id,
        total: purchase.total,
        items_count: purchase.items?.length || 0
      },
      purchase.institution_id,
      actorId
    )
  }

  // Log purchase received
  static async logPurchaseReceived(purchaseId: string, institutionId: string, actorId?: string): Promise<void> {
    await this.logAction(
      'MARK_PURCHASE_RECEIVED',
      'purchase',
      purchaseId,
      { status: 'received', received_at: new Date().toISOString() },
      institutionId,
      actorId
    )
  }

  // Log inventory movement
  static async logInventoryMovement(movement: any, actorId?: string): Promise<void> {
    await this.logAction(
      `INVENTORY_${movement.movement_type.toUpperCase()}`,
      'inventory_movement',
      movement.id,
      {
        product_id: movement.product_id,
        qty: movement.qty,
        related_type: movement.related_type,
        related_id: movement.related_id
      },
      movement.institution_id,
      actorId
    )
  }

  // Log production run
  static async logProductionRun(production: any, actorId?: string): Promise<void> {
    await this.logAction(
      'CREATE_PRODUCTION',
      'production',
      production.id,
      {
        product_id: production.product_id,
        output_qty: production.output_qty,
        cost_total: production.cost_total,
        inputs_count: production.input_summary?.length || 0
      },
      production.institution_id,
      actorId
    )
  }

  // Log sale creation
  static async logSaleCreation(sale: any, actorId?: string): Promise<void> {
    await this.logAction(
      'CREATE_SALE',
      'sale',
      sale.id,
      {
        customer_name: sale.customer_name,
        total: sale.total,
        items_count: sale.items?.length || 0
      },
      sale.institution_id,
      actorId
    )
  }

  // Log expense creation
  static async logExpenseCreation(expense: any, actorId?: string): Promise<void> {
    await this.logAction(
      'CREATE_EXPENSE',
      'expense',
      expense.id,
      {
        category: expense.category,
        amount: expense.amount,
        description: expense.description
      },
      expense.institution_id,
      actorId
    )
  }

  // Log payment
  static async logPayment(
    paymentType: 'SUPPLIER_PAYMENT' | 'CUSTOMER_PAYMENT',
    refId: string,
    amount: number,
    institutionId: string,
    actorId?: string
  ): Promise<void> {
    await this.logAction(
      paymentType,
      paymentType.toLowerCase().replace('_', '_'),
      refId,
      { amount },
      institutionId,
      actorId
    )
  }

  // Validate data integrity
  static validateDataIntegrity(institutionId: string): IntegrityReport {
    try {
      const issues: string[] = []
      const warnings: string[] = []

      // Check for orphaned purchase items
      const orphanedPurchaseItems = dbService.executeScalar<number>(`
        SELECT COUNT(*) FROM purchase_items pi
        LEFT JOIN purchases p ON pi.purchase_id = p.id
        WHERE p.id IS NULL
      `) || 0

      if (orphanedPurchaseItems > 0) {
        issues.push(`Found ${orphanedPurchaseItems} orphaned purchase items`)
      }

      // Check for negative inventory
      const negativeInventory = dbService.executeScalar<number>(`
        SELECT COUNT(*) FROM inventory_batches
        WHERE institution_id = ? AND qty_on_hand < 0
      `, [institutionId]) || 0

      if (negativeInventory > 0) {
        issues.push(`Found ${negativeInventory} batches with negative inventory`)
      }

      // Check for mismatched purchase totals
      const mismatchedPurchases = dbService.executeQuery(`
        SELECT p.id FROM purchases p
        JOIN (
          SELECT purchase_id, SUM(total_price) as calculated_total
          FROM purchase_items
          GROUP BY purchase_id
        ) pi ON p.id = pi.purchase_id
        WHERE p.institution_id = ? AND ABS(p.total - pi.calculated_total) > 0.01
      `, [institutionId])

      if (mismatchedPurchases.length > 0) {
        issues.push(`Found ${mismatchedPurchases.length} purchases with mismatched totals`)
      }

      // Check for missing audit trails
      const tablesWithoutAudit = dbService.executeQuery(`
        SELECT 'purchases' as table_name, COUNT(*) as count FROM purchases WHERE institution_id = ?
        UNION ALL
        SELECT 'sales' as table_name, COUNT(*) as count FROM sales WHERE institution_id = ?
        UNION ALL
        SELECT 'productions' as table_name, COUNT(*) as count FROM productions WHERE institution_id = ?
      `, [institutionId, institutionId, institutionId])

      for (const table of tablesWithoutAudit) {
        if (table.count > 0) {
          const auditCount = dbService.executeScalar<number>(`
            SELECT COUNT(*) FROM audit_logs 
            WHERE institution_id = ? AND object_type = ?
          `, [institutionId, table.table_name.slice(0, -1)]) || 0

          if (auditCount === 0) {
            warnings.push(`No audit trail found for ${table.table_name}`)
          }
        }
      }

      // Check for audit integrity violations
      const corruptedAudits = dbService.executeQuery(`
        SELECT id FROM audit_logs 
        WHERE institution_id = ? AND (delta IS NULL OR delta = '' OR metadata IS NULL)
      `, [institutionId])

      if (corruptedAudits.length > 0) {
        issues.push(`Found ${corruptedAudits.length} corrupted audit entries`)
      }

      return {
        valid: issues.length === 0,
        issues,
        warnings,
        checkedAt: new Date(),
        institutionId
      }
    } catch (error) {
      throw new DatabaseError('INTEGRITY_VALIDATION_FAILED', `Failed to validate data integrity: ${error}`, { institutionId })
    }
  }

  // Repair data integrity issues
  static async repairDataIntegrity(institutionId: string): Promise<RepairResult> {
    try {
      const repairs: string[] = []
      let repairedCount = 0

      return dbService.withTransaction(() => {
        // Remove orphaned purchase items
        const orphanedRemoved = dbService.executeNonQuery(`
          DELETE FROM purchase_items 
          WHERE id IN (
            SELECT pi.id FROM purchase_items pi
            LEFT JOIN purchases p ON pi.purchase_id = p.id
            WHERE p.id IS NULL
          )
        `)

        if (orphanedRemoved > 0) {
          repairs.push(`Removed ${orphanedRemoved} orphaned purchase items`)
          repairedCount += orphanedRemoved
        }

        // Fix negative inventory (set to 0 and log)
        const negativeFixed = dbService.executeNonQuery(`
          UPDATE inventory_batches 
          SET qty_on_hand = 0 
          WHERE institution_id = ? AND qty_on_hand < 0
        `, [institutionId])

        if (negativeFixed > 0) {
          repairs.push(`Fixed ${negativeFixed} negative inventory batches`)
          repairedCount += negativeFixed
          
          // Log the repair
          this.logAction(
            'REPAIR_NEGATIVE_INVENTORY',
            'inventory_batch',
            undefined,
            { fixed_count: negativeFixed },
            institutionId,
            'system'
          )
        }

        return {
          success: true,
          repairedCount,
          repairs,
          repairedAt: new Date()
        }
      })
    } catch (error) {
      throw new DatabaseError('INTEGRITY_REPAIR_FAILED', `Failed to repair data integrity: ${error}`, { institutionId })
    }
  }
}

export default AuditService

// Interfaces for audit service
export interface AuditEntry {
  id: string
  institution_id?: string
  actor_id?: string
  action: string
  object_type: string
  object_id?: string
  delta: string
  metadata: string
  created_at: string
}

export interface BatchAuditEntry {
  action: string
  objectType: string
  objectId?: string
  delta?: Record<string, any>
  institutionId?: string
  actorId?: string
  metadata?: Record<string, any>
}

export interface AuditStatistics {
  totalEntries: number
  actionCounts: Record<string, number>
  objectTypeCounts: Record<string, number>
  dailyActivity: Array<{
    action: string
    object_type: string
    count: number
    date: string
  }>
}

export interface IntegrityReport {
  valid: boolean
  issues: string[]
  warnings: string[]
  checkedAt: Date
  institutionId: string
}

export interface RepairResult {
  success: boolean
  repairedCount: number
  repairs: string[]
  repairedAt: Date
}