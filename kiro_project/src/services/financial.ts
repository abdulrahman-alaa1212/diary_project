import { dbService, withTransaction } from '@/lib/database'
import { AuditService } from './audit'
import { 
  Expense, 
  AccountsReceivable, 
  AccountsPayable, 
  CreateExpenseRequest,
  DateRange,
  Supplier,
  Customer
} from '@/types'
import { v4 as uuidv4 } from 'uuid'

export interface FinancialSummary {
  totalExpenses: number
  totalReceivables: number
  totalPayables: number
  netPosition: number
  institutionId: string
  period: DateRange
}

export interface BalanceSheet {
  assets: {
    inventory: number
    receivables: number
    cash: number
    total: number
  }
  liabilities: {
    payables: number
    total: number
  }
  equity: {
    retained_earnings: number
    total: number
  }
  institutionId: string
  asOfDate: string
}

export interface ReconciliationReport {
  institutionId: string
  period: DateRange
  supplierReconciliation: Array<{
    supplierId: string
    supplierName: string
    calculatedBalance: number
    recordedBalance: number
    difference: number
    status: 'matched' | 'discrepancy'
  }>
  customerReconciliation: Array<{
    customerId: string
    customerName: string
    calculatedBalance: number
    recordedBalance: number
    difference: number
    status: 'matched' | 'discrepancy'
  }>
  summary: {
    totalDiscrepancies: number
    totalSupplierDiscrepancies: number
    totalCustomerDiscrepancies: number
  }
}

export interface FinancialReport {
  type: 'income_statement' | 'balance_sheet' | 'cash_flow' | 'expense_summary'
  institutionId: string
  period: DateRange
  data: any
  generatedAt: Date
}

class FinancialService {
  // Expense Management
  async createExpense(data: CreateExpenseRequest): Promise<Expense> {
    return withTransaction(() => {
      const expenseId = uuidv4()
      const expense: Expense = {
        id: expenseId,
        institution_id: data.institution_id,
        date: data.date,
        category: data.category,
        description: data.description,
        amount: data.amount,
        paid: data.paid || 0,
        receipt_image: data.receipt_image?.name,
        created_at: new Date()
      }

      dbService.insert('expenses', {
        id: expense.id,
        institution_id: expense.institution_id,
        date: expense.date,
        category: expense.category,
        description: expense.description,
        amount: expense.amount,
        paid: expense.paid,
        receipt_image: expense.receipt_image
      })

      // Create accounts payable entry if not fully paid
      if (expense.amount > expense.paid) {
        this.createAccountsPayable({
          institution_id: expense.institution_id,
          ref_id: expense.id,
          creditor: `Expense: ${expense.category}`,
          amount: expense.amount - expense.paid,
          due_date: expense.date
        })
      }

      AuditService.logAction(
        'CREATE_EXPENSE',
        'expense',
        expense.id,
        expense,
        expense.institution_id,
        undefined,
        { category: expense.category, amount: expense.amount }
      )

      return expense
    })
  }

  async getExpenses(institutionId: string, dateRange?: DateRange): Promise<Expense[]> {
    let query = `
      SELECT * FROM expenses 
      WHERE institution_id = ?
    `
    const params: any[] = [institutionId]

    if (dateRange) {
      query += ` AND date BETWEEN ? AND ?`
      params.push(dateRange.from, dateRange.to)
    }

    query += ` ORDER BY date DESC, created_at DESC`

    return dbService.executeQuery<Expense>(query, params)
  }

  async getExpensesByCategory(institutionId: string, dateRange?: DateRange): Promise<Array<{category: string, total: number, count: number}>> {
    let query = `
      SELECT 
        category,
        SUM(amount) as total,
        COUNT(*) as count
      FROM expenses 
      WHERE institution_id = ?
    `
    const params: any[] = [institutionId]

    if (dateRange) {
      query += ` AND date BETWEEN ? AND ?`
      params.push(dateRange.from, dateRange.to)
    }

    query += ` GROUP BY category ORDER BY total DESC`

    return dbService.executeQuery(query, params)
  }

  async updateExpense(id: string, updates: Partial<Expense>): Promise<Expense> {
    return withTransaction(() => {
      const existing = dbService.findById<Expense>('expenses', id)
      if (!existing) {
        throw new Error('Expense not found')
      }

      const allowedUpdates = ['category', 'description', 'amount', 'paid', 'receipt_image']
      const filteredUpdates = Object.keys(updates)
        .filter(key => allowedUpdates.includes(key))
        .reduce((obj, key) => {
          obj[key] = updates[key as keyof Expense]
          return obj
        }, {} as any)

      if (Object.keys(filteredUpdates).length === 0) {
        return existing
      }

      dbService.update('expenses', filteredUpdates, { id })

      // Update accounts payable if payment amount changed
      if ('paid' in filteredUpdates || 'amount' in filteredUpdates) {
        const newAmount = filteredUpdates.amount || existing.amount
        const newPaid = filteredUpdates.paid || existing.paid
        const outstandingAmount = newAmount - newPaid

        // Remove existing payable
        dbService.delete('accounts_payable', { ref_id: id })

        // Create new payable if outstanding amount > 0
        if (outstandingAmount > 0) {
          this.createAccountsPayable({
            institution_id: existing.institution_id,
            ref_id: id,
            creditor: `Expense: ${existing.category}`,
            amount: outstandingAmount,
            due_date: existing.date
          })
        }
      }

      const updated = dbService.findById<Expense>('expenses', id)!

      AuditService.logAction(
        'UPDATE_EXPENSE',
        'expense',
        id,
        filteredUpdates,
        existing.institution_id,
        undefined,
        { previous: existing }
      )

      return updated
    })
  }

  async deleteExpense(id: string): Promise<void> {
    return withTransaction(() => {
      const expense = dbService.findById<Expense>('expenses', id)
      if (!expense) {
        throw new Error('Expense not found')
      }

      // Remove related accounts payable
      dbService.delete('accounts_payable', { ref_id: id })

      // Delete expense
      dbService.delete('expenses', { id })

      AuditService.logAction(
        'DELETE_EXPENSE',
        'expense',
        id,
        expense,
        expense.institution_id,
        undefined,
        { deleted: true }
      )
    })
  }

  // Accounts Payable Management
  async createAccountsPayable(data: {
    institution_id: string
    ref_id?: string
    creditor: string
    amount: number
    due_date?: string
  }): Promise<AccountsPayable> {
    const payableId = uuidv4()
    const payable: AccountsPayable = {
      id: payableId,
      institution_id: data.institution_id,
      ref_id: data.ref_id,
      creditor: data.creditor,
      amount: data.amount,
      paid: 0,
      due_date: data.due_date,
      status: 'pending',
      created_at: new Date()
    }

    dbService.insert('accounts_payable', {
      id: payable.id,
      institution_id: payable.institution_id,
      ref_id: payable.ref_id,
      creditor: payable.creditor,
      amount: payable.amount,
      paid: payable.paid,
      due_date: payable.due_date,
      status: payable.status
    })

    return payable
  }

  async getAccountsPayable(institutionId: string): Promise<AccountsPayable[]> {
    const query = `
      SELECT * FROM accounts_payable 
      WHERE institution_id = ? 
      ORDER BY due_date ASC, created_at DESC
    `
    return dbService.executeQuery<AccountsPayable>(query, [institutionId])
  }

  async getOverduePayables(institutionId: string): Promise<AccountsPayable[]> {
    const query = `
      SELECT * FROM accounts_payable 
      WHERE institution_id = ? 
        AND status != 'paid' 
        AND due_date < date('now')
      ORDER BY due_date ASC
    `
    return dbService.executeQuery<AccountsPayable>(query, [institutionId])
  }

  // Accounts Receivable Management
  async createAccountsReceivable(data: {
    institution_id: string
    ref_id?: string
    debtor: string
    amount: number
    due_date?: string
  }): Promise<AccountsReceivable> {
    const receivableId = uuidv4()
    const receivable: AccountsReceivable = {
      id: receivableId,
      institution_id: data.institution_id,
      ref_id: data.ref_id,
      debtor: data.debtor,
      amount: data.amount,
      paid: 0,
      due_date: data.due_date,
      status: 'pending',
      created_at: new Date()
    }

    dbService.insert('accounts_receivable', {
      id: receivable.id,
      institution_id: receivable.institution_id,
      ref_id: receivable.ref_id,
      debtor: receivable.debtor,
      amount: receivable.amount,
      paid: receivable.paid,
      due_date: receivable.due_date,
      status: receivable.status
    })

    return receivable
  }

  async getAccountsReceivable(institutionId: string): Promise<AccountsReceivable[]> {
    const query = `
      SELECT * FROM accounts_receivable 
      WHERE institution_id = ? 
      ORDER BY due_date ASC, created_at DESC
    `
    return dbService.executeQuery<AccountsReceivable>(query, [institutionId])
  }

  async getOverdueReceivables(institutionId: string): Promise<AccountsReceivable[]> {
    const query = `
      SELECT * FROM accounts_receivable 
      WHERE institution_id = ? 
        AND status != 'paid' 
        AND due_date < date('now')
      ORDER BY due_date ASC
    `
    return dbService.executeQuery<AccountsReceivable>(query, [institutionId])
  }

  // Balance Calculations
  async calculateSupplierBalance(supplierId: string): Promise<number> {
    // Calculate from purchases and payments
    const purchaseTotal = dbService.executeScalar<number>(`
      SELECT COALESCE(SUM(total), 0) FROM purchases 
      WHERE supplier_id = ?
    `, [supplierId]) || 0

    const paymentTotal = dbService.executeScalar<number>(`
      SELECT COALESCE(SUM(paid), 0) FROM purchases 
      WHERE supplier_id = ?
    `, [supplierId]) || 0

    return purchaseTotal - paymentTotal
  }

  async calculateCustomerBalance(customerId: string): Promise<number> {
    // Calculate from sales and payments
    const salesTotal = dbService.executeScalar<number>(`
      SELECT COALESCE(SUM(total), 0) FROM sales 
      WHERE customer_id = ?
    `, [customerId]) || 0

    const paymentTotal = dbService.executeScalar<number>(`
      SELECT COALESCE(SUM(paid), 0) FROM sales 
      WHERE customer_id = ?
    `, [customerId]) || 0

    return salesTotal - paymentTotal
  }

  async updateSupplierBalance(supplierId: string): Promise<void> {
    const balance = await this.calculateSupplierBalance(supplierId)
    dbService.update('suppliers', { balance }, { id: supplierId })
  }

  async updateCustomerBalance(customerId: string): Promise<void> {
    const balance = await this.calculateCustomerBalance(customerId)
    dbService.update('customers', { balance }, { id: customerId })
  }

  // Financial Reporting
  async getFinancialSummary(institutionId: string, period: DateRange): Promise<FinancialSummary> {
    const totalExpenses = dbService.executeScalar<number>(`
      SELECT COALESCE(SUM(amount), 0) FROM expenses 
      WHERE institution_id = ? AND date BETWEEN ? AND ?
    `, [institutionId, period.from, period.to]) || 0

    const totalReceivables = dbService.executeScalar<number>(`
      SELECT COALESCE(SUM(amount - paid), 0) FROM accounts_receivable 
      WHERE institution_id = ? AND status != 'paid'
    `, [institutionId]) || 0

    const totalPayables = dbService.executeScalar<number>(`
      SELECT COALESCE(SUM(amount - paid), 0) FROM accounts_payable 
      WHERE institution_id = ? AND status != 'paid'
    `, [institutionId]) || 0

    return {
      totalExpenses,
      totalReceivables,
      totalPayables,
      netPosition: totalReceivables - totalPayables,
      institutionId,
      period
    }
  }

  async generateBalanceSheet(institutionId: string, asOfDate: string): Promise<BalanceSheet> {
    // Calculate inventory value
    const inventoryValue = dbService.executeScalar<number>(`
      SELECT COALESCE(SUM(qty_on_hand * cost_per_unit), 0) 
      FROM inventory_batches 
      WHERE institution_id = ? AND qty_on_hand > 0
    `, [institutionId]) || 0

    // Calculate receivables
    const receivables = dbService.executeScalar<number>(`
      SELECT COALESCE(SUM(amount - paid), 0) FROM accounts_receivable 
      WHERE institution_id = ? AND status != 'paid'
    `, [institutionId]) || 0

    // Calculate payables
    const payables = dbService.executeScalar<number>(`
      SELECT COALESCE(SUM(amount - paid), 0) FROM accounts_payable 
      WHERE institution_id = ? AND status != 'paid'
    `, [institutionId]) || 0

    // Calculate cash (simplified - would need cash account tracking)
    const cash = 0 // Placeholder - would need cash account implementation

    const totalAssets = inventoryValue + receivables + cash
    const totalLiabilities = payables
    const retainedEarnings = totalAssets - totalLiabilities

    return {
      assets: {
        inventory: inventoryValue,
        receivables,
        cash,
        total: totalAssets
      },
      liabilities: {
        payables,
        total: totalLiabilities
      },
      equity: {
        retained_earnings: retainedEarnings,
        total: retainedEarnings
      },
      institutionId,
      asOfDate
    }
  }

  async reconcileAccounts(institutionId: string, period: DateRange): Promise<ReconciliationReport> {
    // Get all suppliers for this institution
    const suppliers = dbService.executeQuery<Supplier>(`
      SELECT * FROM suppliers WHERE institution_id = ?
    `, [institutionId])

    // Get all customers for this institution
    const customers = dbService.executeQuery<Customer>(`
      SELECT * FROM customers WHERE institution_id = ?
    `, [institutionId])

    const supplierReconciliation = await Promise.all(
      suppliers.map(async (supplier) => {
        const calculatedBalance = await this.calculateSupplierBalance(supplier.id)
        const recordedBalance = supplier.balance
        const difference = Math.abs(calculatedBalance - recordedBalance)
        
        return {
          supplierId: supplier.id,
          supplierName: supplier.name,
          calculatedBalance,
          recordedBalance,
          difference,
          status: difference < 0.01 ? 'matched' as const : 'discrepancy' as const
        }
      })
    )

    const customerReconciliation = await Promise.all(
      customers.map(async (customer) => {
        const calculatedBalance = await this.calculateCustomerBalance(customer.id)
        const recordedBalance = customer.balance
        const difference = Math.abs(calculatedBalance - recordedBalance)
        
        return {
          customerId: customer.id,
          customerName: customer.name,
          calculatedBalance,
          recordedBalance,
          difference,
          status: difference < 0.01 ? 'matched' as const : 'discrepancy' as const
        }
      })
    )

    const totalSupplierDiscrepancies = supplierReconciliation.filter(r => r.status === 'discrepancy').length
    const totalCustomerDiscrepancies = customerReconciliation.filter(r => r.status === 'discrepancy').length

    return {
      institutionId,
      period,
      supplierReconciliation,
      customerReconciliation,
      summary: {
        totalDiscrepancies: totalSupplierDiscrepancies + totalCustomerDiscrepancies,
        totalSupplierDiscrepancies,
        totalCustomerDiscrepancies
      }
    }
  }

  async generateFinancialReport(
    institutionId: string, 
    reportType: 'income_statement' | 'balance_sheet' | 'cash_flow' | 'expense_summary',
    period: DateRange
  ): Promise<FinancialReport> {
    let data: any

    switch (reportType) {
      case 'balance_sheet':
        data = await this.generateBalanceSheet(institutionId, period.to)
        break
      
      case 'expense_summary':
        data = {
          summary: await this.getFinancialSummary(institutionId, period),
          byCategory: await this.getExpensesByCategory(institutionId, period),
          expenses: await this.getExpenses(institutionId, period)
        }
        break
      
      case 'income_statement':
        // Calculate revenue from sales
        const revenue = dbService.executeScalar<number>(`
          SELECT COALESCE(SUM(total), 0) FROM sales 
          WHERE institution_id = ? AND date BETWEEN ? AND ?
        `, [institutionId, period.from, period.to]) || 0

        // Calculate cost of goods sold (simplified)
        const cogs = dbService.executeScalar<number>(`
          SELECT COALESCE(SUM(cost_total), 0) FROM productions 
          WHERE institution_id = ? AND date BETWEEN ? AND ?
        `, [institutionId, period.from, period.to]) || 0

        // Get expenses
        const expenses = dbService.executeScalar<number>(`
          SELECT COALESCE(SUM(amount), 0) FROM expenses 
          WHERE institution_id = ? AND date BETWEEN ? AND ?
        `, [institutionId, period.from, period.to]) || 0

        data = {
          revenue,
          cost_of_goods_sold: cogs,
          gross_profit: revenue - cogs,
          operating_expenses: expenses,
          net_income: revenue - cogs - expenses
        }
        break
      
      default:
        throw new Error(`Unsupported report type: ${reportType}`)
    }

    return {
      type: reportType,
      institutionId,
      period,
      data,
      generatedAt: new Date()
    }
  }

  // Payment Processing
  async recordExpensePayment(expenseId: string, amount: number): Promise<void> {
    return withTransaction(() => {
      const expense = dbService.findById<Expense>('expenses', expenseId)
      if (!expense) {
        throw new Error('Expense not found')
      }

      const newPaidAmount = expense.paid + amount
      if (newPaidAmount > expense.amount) {
        throw new Error('Payment amount exceeds expense total')
      }

      // Update expense
      dbService.update('expenses', { paid: newPaidAmount }, { id: expenseId })

      // Update accounts payable
      const outstandingAmount = expense.amount - newPaidAmount
      if (outstandingAmount <= 0) {
        // Mark as paid
        dbService.update('accounts_payable', { 
          paid: expense.amount, 
          status: 'paid' 
        }, { ref_id: expenseId })
      } else {
        // Update paid amount
        dbService.update('accounts_payable', { 
          paid: newPaidAmount 
        }, { ref_id: expenseId })
      }

      AuditService.logAction(
        'RECORD_EXPENSE_PAYMENT',
        'expense',
        expenseId,
        { payment_amount: amount, new_paid_total: newPaidAmount },
        expense.institution_id,
        undefined,
        { previous_paid: expense.paid }
      )
    })
  }
}

export const financialService = new FinancialService()
export default financialService