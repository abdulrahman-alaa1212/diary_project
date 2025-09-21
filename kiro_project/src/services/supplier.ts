import db from '@/lib/database'
import { generateId, roundToTwo } from '@/lib/utils'
import { Supplier } from '@/types'
import AuditService from './audit'

export interface CreateSupplierRequest {
  institution_id: string
  name: string
  contact?: {
    phone?: string
    email?: string
    address?: string
    whatsapp?: string
  }
  credit_limit?: number
}

export class SupplierService {
  // Create a new supplier
  static async create(data: CreateSupplierRequest, actorId?: string): Promise<Supplier> {
    const supplier: Omit<Supplier, 'created_at'> = {
      id: generateId(),
      institution_id: data.institution_id,
      name: data.name.trim(),
      contact: data.contact || {},
      credit_limit: data.credit_limit || 0,
      balance: 0
    }

    const stmt = db.prepare(`
      INSERT INTO suppliers (id, institution_id, name, contact, credit_limit, balance)
      VALUES (?, ?, ?, ?, ?, ?)
    `)

    stmt.run(
      supplier.id,
      supplier.institution_id,
      supplier.name,
      JSON.stringify(supplier.contact),
      supplier.credit_limit,
      supplier.balance
    )

    // Log the creation
    await AuditService.logAction(
      'CREATE_SUPPLIER',
      'supplier',
      supplier.id,
      {
        name: supplier.name,
        credit_limit: supplier.credit_limit
      },
      supplier.institution_id,
      actorId
    )

    return this.getById(supplier.id)!
  }

  // Get all suppliers for an institution
  static getByInstitution(institutionId: string): Supplier[] {
    const stmt = db.prepare(`
      SELECT * FROM suppliers 
      WHERE institution_id = ? 
      ORDER BY name
    `)
    const rows = stmt.all(institutionId) as any[]
    
    return rows.map(row => ({
      ...row,
      contact: JSON.parse(row.contact || '{}'),
      created_at: new Date(row.created_at)
    }))
  }

  // Get supplier by ID
  static getById(id: string): Supplier | null {
    const stmt = db.prepare('SELECT * FROM suppliers WHERE id = ?')
    const row = stmt.get(id) as any
    
    if (!row) return null
    
    return {
      ...row,
      contact: JSON.parse(row.contact || '{}'),
      created_at: new Date(row.created_at)
    }
  }

  // Search suppliers
  static search(institutionId: string, query: string): Supplier[] {
    const stmt = db.prepare(`
      SELECT * FROM suppliers 
      WHERE institution_id = ? AND name LIKE ?
      ORDER BY name
    `)
    
    const searchTerm = `%${query}%`
    const rows = stmt.all(institutionId, searchTerm) as any[]
    
    return rows.map(row => ({
      ...row,
      contact: JSON.parse(row.contact || '{}'),
      created_at: new Date(row.created_at)
    }))
  }

  // Update supplier
  static async update(
    id: string, 
    data: Partial<CreateSupplierRequest>, 
    actorId?: string
  ): Promise<Supplier> {
    const existing = this.getById(id)
    if (!existing) {
      throw new Error('Supplier not found')
    }

    const updates: string[] = []
    const values: any[] = []

    if (data.name !== undefined) {
      updates.push('name = ?')
      values.push(data.name.trim())
    }

    if (data.contact !== undefined) {
      updates.push('contact = ?')
      values.push(JSON.stringify(data.contact))
    }

    if (data.credit_limit !== undefined) {
      updates.push('credit_limit = ?')
      values.push(data.credit_limit)
    }

    if (updates.length === 0) {
      return existing
    }

    values.push(id)

    const stmt = db.prepare(`
      UPDATE suppliers 
      SET ${updates.join(', ')}
      WHERE id = ?
    `)

    stmt.run(...values)

    // Log the update
    await AuditService.logAction(
      'UPDATE_SUPPLIER',
      'supplier',
      id,
      { before: existing, after: data },
      existing.institution_id,
      actorId
    )

    return this.getById(id)!
  }

  // Delete supplier
  static async delete(id: string, actorId?: string): Promise<void> {
    const existing = this.getById(id)
    if (!existing) {
      throw new Error('Supplier not found')
    }

    // Check if supplier has any purchases
    const hasPurchases = this.hasAssociatedPurchases(id)
    if (hasPurchases) {
      throw new Error('Cannot delete supplier with associated purchases')
    }

    const stmt = db.prepare('DELETE FROM suppliers WHERE id = ?')
    stmt.run(id)

    // Log the deletion
    await AuditService.logAction(
      'DELETE_SUPPLIER',
      'supplier',
      id,
      { name: existing.name },
      existing.institution_id,
      actorId
    )
  }

  // Check if supplier has associated purchases
  static hasAssociatedPurchases(supplierId: string): boolean {
    const stmt = db.prepare('SELECT COUNT(*) as count FROM purchases WHERE supplier_id = ?')
    const result = stmt.get(supplierId) as { count: number }
    return result.count > 0
  }

  // Get supplier balance details
  static getBalanceDetails(supplierId: string): {
    supplier: Supplier
    total_purchases: number
    total_paid: number
    current_balance: number
    credit_available: number
    recent_purchases: Array<{
      id: string
      date: string
      total: number
      paid: number
      status: string
    }>
  } {
    const supplier = this.getById(supplierId)
    if (!supplier) {
      throw new Error('Supplier not found')
    }

    // Get purchase totals
    const purchaseStmt = db.prepare(`
      SELECT 
        COALESCE(SUM(total), 0) as total_purchases,
        COALESCE(SUM(paid), 0) as total_paid
      FROM purchases 
      WHERE supplier_id = ?
    `)
    const purchaseData = purchaseStmt.get(supplierId) as {
      total_purchases: number
      total_paid: number
    }

    // Get recent purchases
    const recentStmt = db.prepare(`
      SELECT id, date, total, paid, status
      FROM purchases 
      WHERE supplier_id = ?
      ORDER BY date DESC, created_at DESC
      LIMIT 10
    `)
    const recentPurchases = recentStmt.all(supplierId) as Array<{
      id: string
      date: string
      total: number
      paid: number
      status: string
    }>

    const currentBalance = roundToTwo(purchaseData.total_purchases - purchaseData.total_paid)
    const creditAvailable = roundToTwo(supplier.credit_limit - currentBalance)

    return {
      supplier,
      total_purchases: roundToTwo(purchaseData.total_purchases),
      total_paid: roundToTwo(purchaseData.total_paid),
      current_balance: currentBalance,
      credit_available: Math.max(0, creditAvailable),
      recent_purchases: recentPurchases
    }
  }

  // Get suppliers with balances
  static getSuppliersWithBalances(institutionId: string): Array<Supplier & {
    total_purchases: number
    total_paid: number
    current_balance: number
    last_purchase_date?: string
  }> {
    const stmt = db.prepare(`
      SELECT 
        s.*,
        COALESCE(SUM(p.total), 0) as total_purchases,
        COALESCE(SUM(p.paid), 0) as total_paid,
        MAX(p.date) as last_purchase_date
      FROM suppliers s
      LEFT JOIN purchases p ON s.id = p.supplier_id
      WHERE s.institution_id = ?
      GROUP BY s.id
      ORDER BY s.name
    `)

    const rows = stmt.all(institutionId) as any[]
    
    return rows.map(row => ({
      ...row,
      contact: JSON.parse(row.contact || '{}'),
      created_at: new Date(row.created_at),
      total_purchases: roundToTwo(row.total_purchases || 0),
      total_paid: roundToTwo(row.total_paid || 0),
      current_balance: roundToTwo((row.total_purchases || 0) - (row.total_paid || 0))
    }))
  }

  // Recalculate supplier balance
  static async recalculateBalance(supplierId: string, actorId?: string): Promise<number> {
    const supplier = this.getById(supplierId)
    if (!supplier) {
      throw new Error('Supplier not found')
    }

    // Calculate actual balance from purchases
    const stmt = db.prepare(`
      SELECT 
        COALESCE(SUM(total), 0) as total_purchases,
        COALESCE(SUM(paid), 0) as total_paid
      FROM purchases 
      WHERE supplier_id = ?
    `)
    const result = stmt.get(supplierId) as {
      total_purchases: number
      total_paid: number
    }

    const actualBalance = roundToTwo(result.total_purchases - result.total_paid)

    // Update supplier balance if different
    if (Math.abs(supplier.balance - actualBalance) > 0.01) {
      const updateStmt = db.prepare('UPDATE suppliers SET balance = ? WHERE id = ?')
      updateStmt.run(actualBalance, supplierId)

      // Log the balance correction
      await AuditService.logAction(
        'RECALCULATE_SUPPLIER_BALANCE',
        'supplier',
        supplierId,
        {
          old_balance: supplier.balance,
          new_balance: actualBalance,
          difference: roundToTwo(actualBalance - supplier.balance)
        },
        supplier.institution_id,
        actorId
      )
    }

    return actualBalance
  }

  // Get supplier statement
  static getStatement(
    supplierId: string,
    dateRange?: { from: string; to: string }
  ): {
    supplier: Supplier
    opening_balance: number
    transactions: Array<{
      date: string
      type: 'purchase' | 'payment'
      reference: string
      description: string
      debit: number
      credit: number
      balance: number
    }>
    closing_balance: number
    summary: {
      total_purchases: number
      total_payments: number
      net_balance: number
      transaction_count: number
    }
  } {
    const supplier = this.getById(supplierId)
    if (!supplier) {
      throw new Error('Supplier not found')
    }

    // Calculate opening balance if date range is specified
    let openingBalance = 0
    if (dateRange) {
      const openingStmt = db.prepare(`
        SELECT COALESCE(SUM(total), 0) as total_purchases
        FROM purchases 
        WHERE supplier_id = ? AND date < ?
      `)
      const openingResult = openingStmt.get(supplierId, dateRange.from) as any
      openingBalance = openingResult?.total_purchases || 0
    }

    // Get all transactions (purchases and payments)
    let purchaseQuery = `
      SELECT 
        date,
        'purchase' as type,
        id as reference,
        CASE 
          WHEN status = 'received' THEN 'Purchase - Received'
          ELSE 'Purchase - Pending'
        END as description,
        total as debit,
        0 as credit,
        created_at,
        paid
      FROM purchases 
      WHERE supplier_id = ?
    `

    const params: any[] = [supplierId]

    if (dateRange) {
      purchaseQuery += ' AND date BETWEEN ? AND ?'
      params.push(dateRange.from, dateRange.to)
    }

    // Get purchase transactions
    const purchaseStmt = db.prepare(purchaseQuery)
    const purchaseRows = purchaseStmt.all(...params) as any[]

    // Create separate payment entries for purchases with payments
    const rows: any[] = []
    purchaseRows.forEach(purchase => {
      // Add purchase transaction
      rows.push({
        date: purchase.date,
        type: 'purchase',
        reference: purchase.reference,
        description: purchase.description,
        debit: purchase.debit,
        credit: 0,
        created_at: purchase.created_at
      })

      // Add payment transaction if there was a payment
      if (purchase.paid > 0) {
        rows.push({
          date: purchase.date,
          type: 'payment',
          reference: purchase.reference,
          description: 'Payment on Purchase',
          debit: 0,
          credit: purchase.paid,
          created_at: purchase.created_at
        })
      }
    })

    // Sort transactions
    rows.sort((a, b) => {
      const dateCompare = a.date.localeCompare(b.date)
      if (dateCompare !== 0) return dateCompare
      return a.created_at.localeCompare(b.created_at)
    })

    // Calculate running balance
    let runningBalance = openingBalance
    let totalPurchases = 0
    let totalPayments = 0

    const transactions = rows.map(row => {
      runningBalance += row.debit - row.credit
      totalPurchases += row.debit
      totalPayments += row.credit
      
      return {
        date: row.date,
        type: row.type as 'purchase' | 'payment',
        reference: row.reference,
        description: row.description,
        debit: roundToTwo(row.debit),
        credit: roundToTwo(row.credit),
        balance: roundToTwo(runningBalance)
      }
    })

    return {
      supplier,
      opening_balance: roundToTwo(openingBalance),
      transactions,
      closing_balance: roundToTwo(runningBalance),
      summary: {
        total_purchases: roundToTwo(totalPurchases),
        total_payments: roundToTwo(totalPayments),
        net_balance: roundToTwo(totalPurchases - totalPayments),
        transaction_count: transactions.length
      }
    }
  }

  // Validate supplier data
  static validate(data: CreateSupplierRequest): string[] {
    const errors: string[] = []

    if (!data.name?.trim()) {
      errors.push('Supplier name is required')
    }

    if (data.credit_limit && data.credit_limit < 0) {
      errors.push('Credit limit cannot be negative')
    }

    if (data.contact?.email && !this.isValidEmail(data.contact.email)) {
      errors.push('Invalid email address')
    }

    if (data.contact?.phone && !this.isValidPhone(data.contact.phone)) {
      errors.push('Invalid phone number')
    }

    return errors
  }

  // Validate email
  private static isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    return emailRegex.test(email)
  }

  // Validate phone
  private static isValidPhone(phone: string): boolean {
    const phoneRegex = /^(\+20|0)?1[0125]\d{8}$/
    return phoneRegex.test(phone.replace(/\s/g, ''))
  }
}

export default SupplierService