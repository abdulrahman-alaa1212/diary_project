import { v4 as uuidv4 } from 'uuid'
import { dbService } from '@/lib/database'
import AuditService from './audit'
import InventoryService from './inventory'
import { 
  Sale, 
  SaleItem, 
  Customer, 
  CreateSaleRequest, 
  CreateCustomerRequest,
  CustomerStatement,
  AccountsReceivable
} from '@/types'

export class SalesService {
  // Customer Management
  async createCustomer(data: CreateCustomerRequest): Promise<Customer> {
    const id = uuidv4()
    const customer: Customer = {
      id,
      institution_id: data.institution_id,
      name: data.name,
      contact: data.contact || {},
      credit_limit: data.credit_limit || 0,
      balance: 0,
      created_at: new Date()
    }

    return dbService.withTransaction(() => {
      dbService.insert('customers', {
        id: customer.id,
        institution_id: customer.institution_id,
        name: customer.name,
        contact: JSON.stringify(customer.contact),
        credit_limit: customer.credit_limit,
        balance: customer.balance,
        created_at: customer.created_at.toISOString()
      })

      AuditService.logAction(
        'CREATE',
        'customer',
        customer.id,
        customer,
        customer.institution_id,
        'system'
      )

      return customer
    })
  }

  async updateCustomer(id: string, updates: Partial<CreateCustomerRequest>): Promise<Customer> {
    const existing = await this.getCustomer(id)
    if (!existing) {
      throw new Error('Customer not found')
    }

    const updateData: any = {}
    if (updates.name) updateData.name = updates.name
    if (updates.contact) updateData.contact = JSON.stringify(updates.contact)
    if (updates.credit_limit !== undefined) updateData.credit_limit = updates.credit_limit

    return dbService.withTransaction(() => {
      dbService.update('customers', updateData, { id })

      AuditService.logAction(
        'UPDATE',
        'customer',
        id,
        updates,
        existing.institution_id,
        'system'
      )

      return { ...existing, ...updates }
    })
  }

  async getCustomer(id: string): Promise<Customer | null> {
    const result = dbService.findById<any>('customers', id)
    if (!result) return null

    let contact = {}
    try {
      contact = typeof result.contact === 'string' ? JSON.parse(result.contact) : result.contact || {}
    } catch (e) {
      contact = {}
    }

    return {
      ...result,
      contact,
      created_at: new Date(result.created_at)
    }
  }

  async getCustomers(institutionId: string): Promise<Customer[]> {
    const results = dbService.findByField<any>('customers', 'institution_id', institutionId)
    return results.map(result => {
      let contact = {}
      try {
        contact = typeof result.contact === 'string' ? JSON.parse(result.contact) : result.contact || {}
      } catch (e) {
        contact = {}
      }
      
      return {
        ...result,
        contact,
        created_at: new Date(result.created_at)
      }
    })
  }

  async deleteCustomer(id: string): Promise<void> {
    const customer = await this.getCustomer(id)
    if (!customer) {
      throw new Error('Customer not found')
    }

    // Check if customer has outstanding balance
    if (customer.balance !== 0) {
      throw new Error('Cannot delete customer with outstanding balance')
    }

    // Check if customer has sales
    const salesCount = dbService.count('sales', { customer_id: id })
    if (salesCount > 0) {
      throw new Error('Cannot delete customer with existing sales records')
    }

    return dbService.withTransaction(() => {
      dbService.delete('customers', { id })

      AuditService.logAction(
        'DELETE',
        'customer',
        id,
        customer,
        customer.institution_id,
        'system'
      )
    })
  }

  // Sales Management
  async createSale(data: CreateSaleRequest): Promise<Sale> {
    const id = uuidv4()
    
    // Calculate total
    const total = data.items.reduce((sum, item) => sum + (item.qty * item.unit_price), 0)
    
    const sale: Sale = {
      id,
      institution_id: data.institution_id,
      customer_id: data.customer_id,
      customer_name: data.customer_name,
      date: data.date,
      total,
      paid: 0,
      status: 'pending',
      doc_image_path: undefined, // Will be handled by media service if needed
      created_at: new Date(),
      items: []
    }

    return dbService.withTransaction(() => {
      // Validate inventory availability for all items
      for (const item of data.items) {
        const availableStock = InventoryService.getAvailableStockSync(item.product_id, data.institution_id)
        if (availableStock < item.qty) {
          throw new Error(`Insufficient stock for product ${item.product_id}. Available: ${availableStock}, Required: ${item.qty}`)
        }
      }

      // Create sale record
      dbService.insert('sales', {
        id: sale.id,
        institution_id: sale.institution_id,
        customer_id: sale.customer_id,
        customer_name: sale.customer_name,
        date: sale.date,
        total: sale.total,
        paid: sale.paid,
        status: sale.status,
        doc_image_path: sale.doc_image_path,
        created_at: sale.created_at.toISOString()
      })

      // Create sale items and consume inventory
      const saleItems: SaleItem[] = []
      for (const itemData of data.items) {
        const itemId = uuidv4()
        const totalPrice = itemData.qty * itemData.unit_price

        const saleItem: SaleItem = {
          id: itemId,
          sale_id: sale.id,
          product_id: itemData.product_id,
          qty: itemData.qty,
          unit_price: itemData.unit_price,
          total_price: totalPrice
        }

        dbService.insert('sale_items', {
          id: saleItem.id,
          sale_id: saleItem.sale_id,
          product_id: saleItem.product_id,
          qty: saleItem.qty,
          unit_price: saleItem.unit_price,
          total_price: saleItem.total_price
        })

        // Consume inventory using FIFO
        InventoryService.consumeInventorySync(
          itemData.product_id,
          itemData.qty,
          data.institution_id,
          'sale',
          sale.id
        )

        saleItems.push(saleItem)
      }

      sale.items = saleItems

      // Create accounts receivable if customer and unpaid amount
      if (sale.customer_id && sale.total > sale.paid) {
        const receivableId = uuidv4()
        dbService.insert('accounts_receivable', {
          id: receivableId,
          institution_id: sale.institution_id,
          ref_id: sale.id,
          debtor: sale.customer_name || 'Unknown Customer',
          amount: sale.total,
          paid: sale.paid,
          status: sale.paid === 0 ? 'pending' : 'pending',
          created_at: new Date().toISOString()
        })

        // Update customer balance
        if (sale.customer_id) {
          this.updateCustomerBalanceSync(sale.customer_id, sale.total - sale.paid)
        }
      }

      AuditService.logAction(
        'CREATE',
        'sale',
        sale.id,
        { ...sale, items_count: saleItems.length },
        sale.institution_id,
        'system'
      )

      return sale
    })
  }

  async getSale(id: string): Promise<Sale | null> {
    const result = dbService.findById<any>('sales', id)
    if (!result) return null

    // Get sale items
    const items = dbService.findByField<SaleItem>('sale_items', 'sale_id', id)

    return {
      ...result,
      created_at: new Date(result.created_at),
      items
    }
  }

  async getSales(institutionId: string, customerId?: string): Promise<Sale[]> {
    let query = 'SELECT * FROM sales WHERE institution_id = ?'
    const params: any[] = [institutionId]

    if (customerId) {
      query += ' AND customer_id = ?'
      params.push(customerId)
    }

    query += ' ORDER BY date DESC, created_at DESC'

    const results = dbService.executeQuery<any>(query, params)
    
    return results.map(result => ({
      ...result,
      created_at: new Date(result.created_at)
    }))
  }

  async recordPayment(saleId: string, amount: number): Promise<Sale> {
    const sale = await this.getSale(saleId)
    if (!sale) {
      throw new Error('Sale not found')
    }

    if (amount <= 0) {
      throw new Error('Payment amount must be positive')
    }

    const newPaidAmount = sale.paid + amount
    if (newPaidAmount > sale.total) {
      throw new Error('Payment amount exceeds outstanding balance')
    }

    const newStatus = newPaidAmount === sale.total ? 'paid' : 'partially_paid'

    return dbService.withTransaction(() => {
      // Update sale
      dbService.update('sales', {
        paid: newPaidAmount,
        status: newStatus
      }, { id: saleId })

      // Update accounts receivable
      const receivable = dbService.executeQuery<AccountsReceivable>(
        'SELECT * FROM accounts_receivable WHERE ref_id = ?',
        [saleId]
      )[0]

      if (receivable) {
        const newReceivablePaid = receivable.paid + amount
        const receivableStatus = newReceivablePaid === receivable.amount ? 'paid' : 'pending'

        dbService.update('accounts_receivable', {
          paid: newReceivablePaid,
          status: receivableStatus
        }, { id: receivable.id })
      }

      // Update customer balance
      if (sale.customer_id) {
        this.updateCustomerBalanceSync(sale.customer_id, -amount)
      }

      AuditService.logAction(
        'PAYMENT',
        'sale',
        saleId,
        { payment_amount: amount, new_paid_total: newPaidAmount, new_status: newStatus },
        sale.institution_id,
        'system'
      )

      return { ...sale, paid: newPaidAmount, status: newStatus }
    })
  }

  // Customer Balance Management
  private updateCustomerBalanceSync(customerId: string, amount: number): void {
    const customer = dbService.findById<any>('customers', customerId)
    if (!customer) return

    const newBalance = customer.balance + amount
    dbService.update('customers', { balance: newBalance }, { id: customerId })
  }

  async getCustomerBalance(customerId: string): Promise<number> {
    const customer = await this.getCustomer(customerId)
    return customer?.balance || 0
  }

  async updateCustomerBalance(customerId: string, amount: number): Promise<void> {
    const customer = await this.getCustomer(customerId)
    if (!customer) {
      throw new Error('Customer not found')
    }

    const newBalance = customer.balance + amount
    
    return dbService.withTransaction(() => {
      dbService.update('customers', { balance: newBalance }, { id: customerId })

      AuditService.logAction(
        'BALANCE_UPDATE',
        'customer',
        customerId,
        { old_balance: customer.balance, new_balance: newBalance, adjustment: amount },
        customer.institution_id,
        'system'
      )
    })
  }

  // Customer Statement Generation
  async generateCustomerStatement(customerId: string): Promise<CustomerStatement> {
    const customer = await this.getCustomer(customerId)
    if (!customer) {
      throw new Error('Customer not found')
    }

    // Get all sales for this customer
    const sales = await this.getSales(customer.institution_id, customerId)
    
    // Get all payments (from accounts receivable)
    const payments = dbService.executeQuery<any>(
      `SELECT ar.*, s.date as sale_date 
       FROM accounts_receivable ar 
       LEFT JOIN sales s ON ar.ref_id = s.id 
       WHERE ar.debtor = ? AND ar.institution_id = ?
       ORDER BY ar.created_at DESC`,
      [customer.name, customer.institution_id]
    )

    // Build transaction history
    const transactions: CustomerStatement['transactions'] = []
    let runningBalance = 0

    // Add sales as transactions
    for (const sale of sales) {
      runningBalance += sale.total
      transactions.push({
        id: sale.id,
        date: sale.date,
        type: 'sale',
        description: `Sale #${sale.id.substring(0, 8)}`,
        amount: sale.total,
        balance: runningBalance
      })

      // Add payments for this sale
      if (sale.paid > 0) {
        runningBalance -= sale.paid
        transactions.push({
          id: `payment-${sale.id}`,
          date: sale.date,
          type: 'payment',
          description: `Payment for Sale #${sale.id.substring(0, 8)}`,
          amount: -sale.paid,
          balance: runningBalance
        })
      }
    }

    // Sort transactions by date
    transactions.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())

    // Calculate summary
    const totalSales = sales.reduce((sum, sale) => sum + sale.total, 0)
    const totalPayments = sales.reduce((sum, sale) => sum + sale.paid, 0)

    return {
      customer,
      transactions,
      summary: {
        total_sales: totalSales,
        total_payments: totalPayments,
        current_balance: customer.balance
      }
    }
  }

  // Sales Statistics and Reports
  async getSalesStatistics(institutionId: string, dateFrom?: string, dateTo?: string) {
    let query = `
      SELECT 
        COUNT(*) as total_sales,
        SUM(total) as total_revenue,
        SUM(paid) as total_collected,
        SUM(total - paid) as outstanding_amount,
        AVG(total) as average_sale_amount
      FROM sales 
      WHERE institution_id = ?
    `
    const params: any[] = [institutionId]

    if (dateFrom) {
      query += ' AND date >= ?'
      params.push(dateFrom)
    }

    if (dateTo) {
      query += ' AND date <= ?'
      params.push(dateTo)
    }

    const result = dbService.executeQuery<any>(query, params)[0]
    
    return {
      total_sales: result.total_sales || 0,
      total_revenue: result.total_revenue || 0,
      total_collected: result.total_collected || 0,
      outstanding_amount: result.outstanding_amount || 0,
      average_sale_amount: result.average_sale_amount || 0
    }
  }

  async getTopCustomers(institutionId: string, limit: number = 10) {
    const query = `
      SELECT 
        c.id,
        c.name,
        c.balance,
        COUNT(s.id) as total_sales,
        SUM(s.total) as total_spent,
        SUM(s.paid) as total_paid
      FROM customers c
      LEFT JOIN sales s ON c.id = s.customer_id
      WHERE c.institution_id = ?
      GROUP BY c.id, c.name, c.balance
      ORDER BY total_spent DESC
      LIMIT ?
    `

    return dbService.executeQuery<any>(query, [institutionId, limit])
  }
}

export const salesService = new SalesService()