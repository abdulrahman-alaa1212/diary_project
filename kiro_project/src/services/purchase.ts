import db, { withTransaction } from '@/lib/database'
import { generateId, roundToTwo } from '@/lib/utils'
import { Purchase, PurchaseItem, CreatePurchaseRequest } from '@/types'
import AuditService from './audit'
import InventoryService from './inventory'

export class PurchaseService {
  // Create a new purchase
  static async create(data: CreatePurchaseRequest, actorId?: string): Promise<Purchase> {
    return withTransaction((db) => {
      // Validate items total
      const calculatedTotal = data.items.reduce((sum, item) => sum + (item.qty * item.unit_price), 0)
      
      const purchase: Omit<Purchase, 'created_at' | 'items'> = {
        id: generateId(),
        institution_id: data.institution_id,
        supplier_id: data.supplier_id,
        date: data.date,
        total: roundToTwo(calculatedTotal),
        paid: 0,
        status: 'pending'
      }

      // Insert purchase
      const purchaseStmt = db.prepare(`
        INSERT INTO purchases (id, institution_id, supplier_id, date, total, paid, status)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)

      purchaseStmt.run(
        purchase.id,
        purchase.institution_id,
        purchase.supplier_id,
        purchase.date,
        purchase.total,
        purchase.paid,
        purchase.status
      )

      // Insert purchase items
      const itemStmt = db.prepare(`
        INSERT INTO purchase_items (id, purchase_id, product_id, qty, unit_price, total_price)
        VALUES (?, ?, ?, ?, ?, ?)
      `)

      const items: PurchaseItem[] = []
      for (const itemData of data.items) {
        const item: PurchaseItem = {
          id: generateId(),
          purchase_id: purchase.id,
          product_id: itemData.product_id,
          qty: itemData.qty,
          unit_price: itemData.unit_price,
          total_price: roundToTwo(itemData.qty * itemData.unit_price)
        }

        itemStmt.run(
          item.id,
          item.purchase_id,
          item.product_id,
          item.qty,
          item.unit_price,
          item.total_price
        )

        items.push(item)
      }

      // Update supplier balance
      this.updateSupplierBalance(data.supplier_id, purchase.total)

      // Create accounts payable entry
      this.createAccountsPayable({ ...purchase, created_at: new Date() })

      // Log the creation
      AuditService.logPurchaseCreation({ ...purchase, items }, actorId)

      return this.getById(purchase.id)!
    })
  }

  // Mark purchase as received and create inventory batches
  static async markReceived(purchaseId: string, actorId?: string): Promise<void> {
    return withTransaction((db) => {
      const purchase = this.getById(purchaseId)
      if (!purchase) {
        throw new Error('Purchase not found')
      }

      if (purchase.status === 'received') {
        throw new Error('Purchase already marked as received')
      }

      // Update purchase status
      const updateStmt = db.prepare(`
        UPDATE purchases 
        SET status = 'received', received_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `)
      updateStmt.run(purchaseId)

      // Create inventory batches for each item
      const items = this.getPurchaseItems(purchaseId)
      for (const item of items) {
        InventoryService.createBatch(
          purchase.institution_id,
          item.product_id,
          item.qty,
          'unit', // Should be fetched from product
          purchase.date,
          'purchase',
          purchaseId,
          item.unit_price,
          undefined, // No expiry date for now
          actorId
        )
      }

      // Log the received status
      AuditService.logPurchaseReceived(purchaseId, purchase.institution_id, actorId)
    })
  }

  // Record payment for purchase
  static async recordPayment(
    purchaseId: string,
    amount: number,
    actorId?: string
  ): Promise<void> {
    return withTransaction((db) => {
      const purchase = this.getById(purchaseId)
      if (!purchase) {
        throw new Error('Purchase not found')
      }

      const newPaidAmount = roundToTwo(purchase.paid + amount)
      if (newPaidAmount > purchase.total) {
        throw new Error('Payment amount exceeds purchase total')
      }

      // Update purchase paid amount
      const updateStmt = db.prepare(`
        UPDATE purchases 
        SET paid = ?, status = ?
        WHERE id = ?
      `)

      const newStatus = newPaidAmount >= purchase.total ? 'paid' : 
                       newPaidAmount > 0 ? 'partially_paid' : purchase.status

      updateStmt.run(newPaidAmount, newStatus, purchaseId)

      // Update supplier balance
      this.updateSupplierBalance(purchase.supplier_id, -amount)

      // Update accounts payable
      this.updateAccountsPayable(purchaseId, amount)

      // Log the payment
      AuditService.logPayment(
        'SUPPLIER_PAYMENT',
        purchaseId,
        amount,
        purchase.institution_id,
        actorId
      )
    })
  }

  // Get purchase by ID with items
  static getById(id: string): (Purchase & { supplier_name: string; items: Array<PurchaseItem & { product_name: string }> }) | null {
    const stmt = db.prepare(`
      SELECT p.*, s.name as supplier_name
      FROM purchases p
      JOIN suppliers s ON p.supplier_id = s.id
      WHERE p.id = ?
    `)
    const row = stmt.get(id) as any
    
    if (!row) return null

    const items = this.getPurchaseItems(id)
    
    return {
      ...row,
      created_at: new Date(row.created_at),
      received_at: row.received_at ? new Date(row.received_at) : undefined,
      items
    }
  }

  // Get purchase items
  static getPurchaseItems(purchaseId: string): Array<PurchaseItem & { product_name: string }> {
    const stmt = db.prepare(`
      SELECT pi.*, p.name as product_name
      FROM purchase_items pi
      JOIN products p ON pi.product_id = p.id
      WHERE pi.purchase_id = ?
      ORDER BY p.name
    `)
    
    return stmt.all(purchaseId) as Array<PurchaseItem & { product_name: string }>
  }

  // Get purchases for an institution with optional filters
  static getByInstitution(
    institutionId: string,
    limit: number = 50,
    offset: number = 0,
    filters?: {
      supplier_id?: string
      status?: string
      date_from?: string
      date_to?: string
      search?: string
    }
  ): Array<Purchase & { supplier_name: string; items_count: number }> {
    let query = `
      SELECT 
        p.*,
        s.name as supplier_name,
        COUNT(pi.id) as items_count
      FROM purchases p
      JOIN suppliers s ON p.supplier_id = s.id
      LEFT JOIN purchase_items pi ON p.id = pi.purchase_id
      WHERE p.institution_id = ?
    `
    
    const params: any[] = [institutionId]
    
    if (filters) {
      if (filters.supplier_id) {
        query += ' AND p.supplier_id = ?'
        params.push(filters.supplier_id)
      }
      
      if (filters.status) {
        query += ' AND p.status = ?'
        params.push(filters.status)
      }
      
      if (filters.date_from) {
        query += ' AND p.date >= ?'
        params.push(filters.date_from)
      }
      
      if (filters.date_to) {
        query += ' AND p.date <= ?'
        params.push(filters.date_to)
      }
      
      if (filters.search) {
        query += ' AND (s.name LIKE ? OR p.id LIKE ?)'
        const searchTerm = `%${filters.search}%`
        params.push(searchTerm, searchTerm)
      }
    }
    
    query += `
      GROUP BY p.id
      ORDER BY p.date DESC, p.created_at DESC
      LIMIT ? OFFSET ?
    `
    
    params.push(limit, offset)
    
    const stmt = db.prepare(query)
    const rows = stmt.all(...params) as any[]
    
    return rows.map(row => ({
      ...row,
      created_at: new Date(row.created_at),
      received_at: row.received_at ? new Date(row.received_at) : undefined
    }))
  }

  // Get purchases by supplier
  static getBySupplier(
    supplierId: string,
    limit: number = 50
  ): Array<Purchase & { items_count: number }> {
    const stmt = db.prepare(`
      SELECT 
        p.*,
        COUNT(pi.id) as items_count
      FROM purchases p
      LEFT JOIN purchase_items pi ON p.id = pi.purchase_id
      WHERE p.supplier_id = ?
      GROUP BY p.id
      ORDER BY p.date DESC
      LIMIT ?
    `)
    
    const rows = stmt.all(supplierId, limit) as any[]
    return rows.map(row => ({
      ...row,
      created_at: new Date(row.created_at),
      received_at: row.received_at ? new Date(row.received_at) : undefined
    }))
  }

  // Get purchases by date range
  static getByDateRange(
    institutionId: string,
    startDate: string,
    endDate: string
  ): Array<Purchase & { supplier_name: string }> {
    const stmt = db.prepare(`
      SELECT p.*, s.name as supplier_name
      FROM purchases p
      JOIN suppliers s ON p.supplier_id = s.id
      WHERE p.institution_id = ? AND p.date BETWEEN ? AND ?
      ORDER BY p.date DESC
    `)
    
    const rows = stmt.all(institutionId, startDate, endDate) as any[]
    return rows.map(row => ({
      ...row,
      created_at: new Date(row.created_at),
      received_at: row.received_at ? new Date(row.received_at) : undefined
    }))
  }

  // Update supplier balance
  private static updateSupplierBalance(supplierId: string, amount: number): void {
    const stmt = db.prepare(`
      UPDATE suppliers 
      SET balance = balance + ?
      WHERE id = ?
    `)
    stmt.run(amount, supplierId)
  }

  // Create accounts payable entry
  private static createAccountsPayable(purchase: Purchase): void {
    const stmt = db.prepare(`
      INSERT INTO accounts_payable (id, institution_id, ref_id, creditor, amount, paid, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)

    // Get supplier name
    const supplierStmt = db.prepare('SELECT name FROM suppliers WHERE id = ?')
    const supplier = supplierStmt.get(purchase.supplier_id) as { name: string }

    stmt.run(
      generateId(),
      purchase.institution_id,
      purchase.id,
      supplier.name,
      purchase.total,
      purchase.paid,
      'pending'
    )
  }

  // Update accounts payable
  private static updateAccountsPayable(purchaseId: string, paymentAmount: number): void {
    const stmt = db.prepare(`
      UPDATE accounts_payable 
      SET paid = paid + ?, status = CASE 
        WHEN paid + ? >= amount THEN 'paid'
        ELSE 'pending'
      END
      WHERE ref_id = ?
    `)
    stmt.run(paymentAmount, paymentAmount, purchaseId)
  }

  // Get purchase statistics
  static getStatistics(institutionId: string, dateRange?: { from: string; to: string }): {
    total_purchases: number
    total_amount: number
    total_paid: number
    pending_amount: number
    received_count: number
    pending_count: number
  } {
    let query = `
      SELECT 
        COUNT(*) as total_purchases,
        COALESCE(SUM(total), 0) as total_amount,
        COALESCE(SUM(paid), 0) as total_paid,
        COALESCE(SUM(total - paid), 0) as pending_amount,
        COALESCE(SUM(CASE WHEN received_at IS NOT NULL THEN 1 ELSE 0 END), 0) as received_count,
        COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) as pending_count
      FROM purchases
      WHERE institution_id = ?
    `
    const params: any[] = [institutionId]

    if (dateRange) {
      query += ' AND date BETWEEN ? AND ?'
      params.push(dateRange.from, dateRange.to)
    }

    const stmt = db.prepare(query)
    const result = stmt.get(...params) as any

    return {
      total_purchases: result.total_purchases || 0,
      total_amount: roundToTwo(result.total_amount || 0),
      total_paid: roundToTwo(result.total_paid || 0),
      pending_amount: roundToTwo(result.pending_amount || 0),
      received_count: result.received_count || 0,
      pending_count: result.pending_count || 0
    }
  }

  // Validate purchase data
  static validate(data: CreatePurchaseRequest): string[] {
    const errors: string[] = []

    if (!data.supplier_id) {
      errors.push('Supplier is required')
    }

    if (!data.date) {
      errors.push('Date is required')
    }

    if (!data.items || data.items.length === 0) {
      errors.push('At least one item is required')
    }

    if (data.items) {
      data.items.forEach((item, index) => {
        if (!item.product_id) {
          errors.push(`Item ${index + 1}: Product is required`)
        }
        if (item.qty <= 0) {
          errors.push(`Item ${index + 1}: Quantity must be greater than 0`)
        }
        if (item.unit_price < 0) {
          errors.push(`Item ${index + 1}: Unit price cannot be negative`)
        }
      })
    }

    return errors
  }

  // Delete purchase (only if not received)
  static async delete(id: string, actorId?: string): Promise<void> {
    return withTransaction((db) => {
      const purchase = this.getById(id)
      if (!purchase) {
        throw new Error('Purchase not found')
      }

      if (purchase.status === 'received') {
        throw new Error('Cannot delete received purchase')
      }

      // Delete purchase items
      const deleteItemsStmt = db.prepare('DELETE FROM purchase_items WHERE purchase_id = ?')
      deleteItemsStmt.run(id)

      // Delete accounts payable
      const deleteAPStmt = db.prepare('DELETE FROM accounts_payable WHERE ref_id = ?')
      deleteAPStmt.run(id)

      // Update supplier balance
      this.updateSupplierBalance(purchase.supplier_id, -purchase.total)

      // Delete purchase
      const deletePurchaseStmt = db.prepare('DELETE FROM purchases WHERE id = ?')
      deletePurchaseStmt.run(id)

      // Log the deletion
      AuditService.logAction(
        'DELETE_PURCHASE',
        'purchase',
        id,
        { supplier_id: purchase.supplier_id, total: purchase.total },
        purchase.institution_id,
        actorId
      )
    })
  }
}

export default PurchaseService