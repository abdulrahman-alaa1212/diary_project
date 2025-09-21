import { dbService } from '@/lib/database'
import { roundToTwo, getWeekRange } from '@/lib/utils'
import { KPIReport, WeeklySummary, SupplierBalance, DateRange } from '@/types'

export class ReportsService {
  // Generate all 15 KPI reports for a week
  static generateWeeklySummary(institutionId: string, weekStart?: string): WeeklySummary {
    const weekRange = weekStart ? 
      { start: weekStart, end: new Date(new Date(weekStart).getTime() + 6 * 24 * 60 * 60 * 1000).toISOString().split('T')[0] } :
      getWeekRange()

    return {
      institution_id: institutionId,
      week_start: weekRange.start,
      week_end: weekRange.end,
      total_expenses: this.getTotalExpenses(institutionId, weekRange.start, weekRange.end),
      total_raw_milk_in: this.getTotalRawMilkIn(institutionId, weekRange.start, weekRange.end),
      total_production_out: this.getTotalProductionOut(institutionId, weekRange.start, weekRange.end),
      total_debt: this.getTotalDebt(institutionId),
      total_collections: this.getTotalCollections(institutionId, weekRange.start, weekRange.end),
      total_sorting: this.getTotalSorting(institutionId, weekRange.start, weekRange.end),
      total_milk_liters: this.getTotalMilkLiters(institutionId, weekRange.start, weekRange.end),
      total_milk_price: this.getTotalMilkPrice(institutionId, weekRange.start, weekRange.end),
      total_cream_out: this.getTotalCreamOut(institutionId, weekRange.start, weekRange.end),
      supplier_balances: this.getSupplierBalances(institutionId),
      total_wages: this.getTotalWages(institutionId)
    }
  }

  // 1. إجمالي المصروفات المصنع خلال الأسبوع
  static getTotalExpenses(institutionId: string, weekStart: string, weekEnd: string): number {
    const query = `
      SELECT COALESCE(SUM(amount), 0) as total_expenses
      FROM expenses
      WHERE institution_id = ? AND date BETWEEN ? AND ?
    `
    
    const result = dbService.executeScalar<number>(query, [institutionId, weekStart, weekEnd])
    return roundToTwo(result || 0)
  }

  // 2. إجمالي حساب الأسابيع (مصنع / معمل)
  static getWeeklyTotalsByType(fromDate: string, toDate: string): Array<{
    type: string
    week_key: string
    total: number
  }> {
    const query = `
      SELECT 
        i.type,
        strftime('%Y-%W', e.date) as week_key,
        SUM(e.amount) as total
      FROM expenses e
      JOIN institutions i ON i.id = e.institution_id
      WHERE e.date BETWEEN ? AND ?
      GROUP BY i.type, week_key
      ORDER BY week_key DESC
    `
    
    const rows = dbService.executeQuery<any>(query, [fromDate, toDate])
    return rows.map(row => ({
      ...row,
      total: roundToTwo(row.total || 0)
    }))
  }

  // 3. إجمالي الداخل من الخام من المصنع
  static getTotalRawMilkIn(institutionId: string, fromDate: string, toDate: string): number {
    const query = `
      SELECT COALESCE(SUM(pi.qty), 0) as total_raw_milk_in
      FROM purchase_items pi
      JOIN purchases p ON p.id = pi.purchase_id
      JOIN products pr ON pr.id = pi.product_id
      WHERE p.institution_id = ? 
        AND pr.category = 'raw_milk'
        AND p.date BETWEEN ? AND ?
    `
    
    const result = dbService.executeScalar<number>(query, [institutionId, fromDate, toDate])
    return roundToTwo(result || 0)
  }

  // 4. إجمالي الخارج من إنتاج المصنع
  static getTotalProductionOut(institutionId: string, fromDate: string, toDate: string): number {
    const query = `
      SELECT COALESCE(SUM(output_qty), 0) as total_output
      FROM productions
      WHERE institution_id = ? 
        AND status = 'completed'
        AND date BETWEEN ? AND ?
    `
    
    const result = dbService.executeScalar<number>(query, [institutionId, fromDate, toDate])
    return roundToTwo(result || 0)
  }

  // 5. إجمالي الديون للمصنع
  static getTotalDebt(institutionId: string): number {
    const query = `
      SELECT COALESCE(SUM(balance), 0) as total_debt
      FROM suppliers
      WHERE institution_id = ? AND balance > 0
    `
    
    const result = dbService.executeScalar<number>(query, [institutionId])
    return roundToTwo(result || 0)
  }

  // 6. إجمالي التحصيل للمصنع
  static getTotalCollections(institutionId: string, fromDate: string, toDate: string): number {
    const query = `
      SELECT COALESCE(SUM(paid), 0) as total_collections
      FROM sales
      WHERE institution_id = ? AND date BETWEEN ? AND ?
    `
    
    const result = dbService.executeScalar<number>(query, [institutionId, fromDate, toDate])
    return roundToTwo(result || 0)
  }

  // 7. إجمالي كمية الفرز
  static getTotalSorting(institutionId: string, fromDate: string, toDate: string): number {
    const query = `
      SELECT COALESCE(SUM(im.qty), 0) as total_sorting_qty
      FROM inventory_movements im
      JOIN products p ON p.id = im.product_id
      WHERE im.institution_id = ? 
        AND (p.category = 'sorted' OR im.related_type = 'sorting')
        AND DATE(im.created_at) BETWEEN ? AND ?
    `
    
    const result = dbService.executeScalar<number>(query, [institutionId, fromDate, toDate])
    return roundToTwo(result || 0)
  }

  // 8. إجمالي دخول اللبن (الكمية)
  static getTotalMilkLiters(institutionId: string, fromDate: string, toDate: string): number {
    return this.getTotalRawMilkIn(institutionId, fromDate, toDate)
  }

  // 9. إجمالي سعر اللبن
  static getTotalMilkPrice(institutionId: string, fromDate: string, toDate: string): number {
    const query = `
      SELECT COALESCE(SUM(pi.total_price), 0) as total_milk_price
      FROM purchase_items pi
      JOIN purchases pu ON pu.id = pi.purchase_id
      JOIN products p ON p.id = pi.product_id
      WHERE pu.institution_id = ? 
        AND p.category = 'raw_milk'
        AND pu.date BETWEEN ? AND ?
    `
    
    const result = dbService.executeScalar<number>(query, [institutionId, fromDate, toDate])
    return roundToTwo(result || 0)
  }

  // 10. إجمالي خروج الكريمة
  static getTotalCreamOut(institutionId: string, fromDate: string, toDate: string): number {
    const query = `
      SELECT COALESCE(SUM(im.qty), 0) as total_cream_out
      FROM inventory_movements im
      JOIN products p ON p.id = im.product_id
      WHERE im.institution_id = ? 
        AND p.category = 'cream'
        AND im.movement_type = 'out'
        AND DATE(im.created_at) BETWEEN ? AND ?
    `
    
    const result = dbService.executeScalar<number>(query, [institutionId, fromDate, toDate])
    return roundToTwo(result || 0)
  }

  // 11. إجمالي خروج بقية المنتجات
  static getOtherProductsOut(institutionId: string, fromDate: string, toDate: string): Array<{
    category: string
    total_qty: number
  }> {
    const query = `
      SELECT 
        p.category, 
        COALESCE(SUM(im.qty), 0) as total_qty
      FROM inventory_movements im
      JOIN products p ON p.id = im.product_id
      WHERE im.institution_id = ? 
        AND im.movement_type = 'out'
        AND p.category NOT IN ('raw_milk', 'cream')
        AND DATE(im.created_at) BETWEEN ? AND ?
      GROUP BY p.category
    `
    
    const rows = dbService.executeQuery<any>(query, [institutionId, fromDate, toDate])
    return rows.map(row => ({
      ...row,
      total_qty: roundToTwo(row.total_qty || 0)
    }))
  }

  // 12. إجمالي حساب الموردين
  static getSupplierBalances(institutionId: string): SupplierBalance[] {
    const query = `
      SELECT id, name, balance
      FROM suppliers
      WHERE institution_id = ?
      ORDER BY balance DESC
    `
    
    const suppliers = dbService.executeQuery<any>(query, [institutionId])
    return suppliers.map(supplier => ({
      id: supplier.id,
      name: supplier.name,
      balance: roundToTwo(supplier.balance || 0)
    }))
  }

  // 13. إجمالي حساب العمالة
  static getTotalWages(institutionId: string): number {
    const query = `
      SELECT COALESCE(SUM(wage), 0) as total_wages 
      FROM employees 
      WHERE institution_id = ?
    `
    
    const result = dbService.executeScalar<number>(query, [institutionId])
    return roundToTwo(result || 0)
  }

  // 14. إجمالي حساب المصروفات (إجمالي)
  static getTotalAllExpenses(institutionId: string): number {
    const query = `
      SELECT COALESCE(SUM(amount), 0) as total_expenses 
      FROM expenses 
      WHERE institution_id = ?
    `
    
    const result = dbService.executeScalar<number>(query, [institutionId])
    return roundToTwo(result || 0)
  }

  // Generate specific KPI report
  static generateKPIReport(
    institutionId: string,
    kpiType: string,
    dateRange: DateRange
  ): KPIReport {
    let value = 0
    let unit = ''
    let title = ''

    switch (kpiType) {
      case 'weekly_expenses':
        value = this.getTotalExpenses(institutionId, dateRange.from, dateRange.to)
        unit = 'جنيه'
        title = 'إجمالي المصروفات الأسبوعية'
        break
      case 'raw_milk_in':
        value = this.getTotalRawMilkIn(institutionId, dateRange.from, dateRange.to)
        unit = 'لتر'
        title = 'إجمالي الداخل من اللبن الخام'
        break
      case 'production_out':
        value = this.getTotalProductionOut(institutionId, dateRange.from, dateRange.to)
        unit = 'وحدة'
        title = 'إجمالي الخارج من الإنتاج'
        break
      case 'total_debt':
        value = this.getTotalDebt(institutionId)
        unit = 'جنيه'
        title = 'إجمالي الديون'
        break
      case 'collections':
        value = this.getTotalCollections(institutionId, dateRange.from, dateRange.to)
        unit = 'جنيه'
        title = 'إجمالي التحصيل'
        break
      case 'sorting_qty':
        value = this.getTotalSorting(institutionId, dateRange.from, dateRange.to)
        unit = 'لتر'
        title = 'إجمالي كمية الفرز'
        break
      case 'milk_liters':
        value = this.getTotalMilkLiters(institutionId, dateRange.from, dateRange.to)
        unit = 'لتر'
        title = 'إجمالي دخول اللبن'
        break
      case 'milk_price':
        value = this.getTotalMilkPrice(institutionId, dateRange.from, dateRange.to)
        unit = 'جنيه'
        title = 'إجمالي سعر اللبن'
        break
      case 'cream_out':
        value = this.getTotalCreamOut(institutionId, dateRange.from, dateRange.to)
        unit = 'لتر'
        title = 'إجمالي خروج الكريمة'
        break
      case 'total_wages':
        value = this.getTotalWages(institutionId)
        unit = 'جنيه'
        title = 'إجمالي حساب العمالة'
        break
      case 'total_sales':
        value = this.getTotalSales(institutionId, dateRange.from, dateRange.to)
        unit = 'جنيه'
        title = 'إجمالي المبيعات'
        break
      case 'total_all_expenses':
        value = this.getTotalAllExpenses(institutionId)
        unit = 'جنيه'
        title = 'إجمالي جميع المصروفات'
        break
      default:
        throw new Error(`Unknown KPI type: ${kpiType}`)
    }

    return {
      title,
      value,
      unit,
      period: `${dateRange.from} إلى ${dateRange.to}`,
      institution_id: institutionId
    }
  }

  // Get inventory report
  static getInventoryReport(institutionId: string): Array<{
    product_id: string
    product_name: string
    category: string
    unit: string
    total_qty: number
    total_value: number
    avg_cost: number
    batch_count: number
    last_movement: string | null
  }> {
    const query = `
      SELECT 
        p.id as product_id,
        p.name as product_name,
        p.category,
        p.unit,
        COALESCE(SUM(ib.qty_on_hand), 0) as total_qty,
        COALESCE(SUM(ib.qty_on_hand * ib.cost_per_unit), 0) as total_value,
        CASE 
          WHEN SUM(ib.qty_on_hand) > 0 
          THEN SUM(ib.qty_on_hand * ib.cost_per_unit) / SUM(ib.qty_on_hand)
          ELSE 0 
        END as avg_cost,
        COUNT(ib.id) as batch_count,
        MAX(im.created_at) as last_movement
      FROM products p
      LEFT JOIN inventory_batches ib ON p.id = ib.product_id AND ib.qty_on_hand > 0
      LEFT JOIN inventory_movements im ON p.id = im.product_id
      WHERE p.institution_id = ?
      GROUP BY p.id, p.name, p.category, p.unit
      ORDER BY p.category, p.name
    `

    const rows = dbService.executeQuery<any>(query, [institutionId])
    return rows.map(row => ({
      ...row,
      total_qty: roundToTwo(row.total_qty || 0),
      total_value: roundToTwo(row.total_value || 0),
      avg_cost: roundToTwo(row.avg_cost || 0)
    }))
  }

  // Get financial summary
  static getFinancialSummary(institutionId: string, dateRange?: DateRange): {
    total_revenue: number
    total_expenses: number
    total_purchases: number
    net_profit: number
    accounts_receivable: number
    accounts_payable: number
    cash_flow: number
  } {
    let dateFilter = ''
    let params: any[] = [institutionId]

    if (dateRange) {
      dateFilter = ' AND date BETWEEN ? AND ?'
      params.push(dateRange.from, dateRange.to)
    }

    // Get revenue (sales)
    const revenueQuery = `
      SELECT COALESCE(SUM(total), 0) as total_revenue
      FROM sales
      WHERE institution_id = ?${dateFilter}
    `
    const revenue = dbService.executeScalar<number>(revenueQuery, params) || 0

    // Get expenses
    const expenseQuery = `
      SELECT COALESCE(SUM(amount), 0) as total_expenses
      FROM expenses
      WHERE institution_id = ?${dateFilter}
    `
    const expenses = dbService.executeScalar<number>(expenseQuery, params) || 0

    // Get purchases
    const purchaseQuery = `
      SELECT COALESCE(SUM(total), 0) as total_purchases
      FROM purchases
      WHERE institution_id = ?${dateFilter}
    `
    const purchases = dbService.executeScalar<number>(purchaseQuery, params) || 0

    // Get accounts receivable
    const arQuery = `
      SELECT COALESCE(SUM(amount - paid), 0) as accounts_receivable
      FROM accounts_receivable
      WHERE institution_id = ? AND status != 'paid'
    `
    const ar = dbService.executeScalar<number>(arQuery, [institutionId]) || 0

    // Get accounts payable
    const apQuery = `
      SELECT COALESCE(SUM(amount - paid), 0) as accounts_payable
      FROM accounts_payable
      WHERE institution_id = ? AND status != 'paid'
    `
    const ap = dbService.executeScalar<number>(apQuery, [institutionId]) || 0

    const totalRevenue = roundToTwo(revenue)
    const totalExpenses = roundToTwo(expenses)
    const totalPurchases = roundToTwo(purchases)
    const netProfit = roundToTwo(totalRevenue - totalExpenses - totalPurchases)
    const accountsReceivable = roundToTwo(ar)
    const accountsPayable = roundToTwo(ap)
    const cashFlow = roundToTwo(totalRevenue - totalExpenses - totalPurchases + accountsPayable - accountsReceivable)

    return {
      total_revenue: totalRevenue,
      total_expenses: totalExpenses,
      total_purchases: totalPurchases,
      net_profit: netProfit,
      accounts_receivable: accountsReceivable,
      accounts_payable: accountsPayable,
      cash_flow: cashFlow
    }
  }

  // Get production report
  static getProductionReport(institutionId: string, dateRange?: DateRange): Array<{
    product_name: string
    total_produced: number
    total_cost: number
    avg_cost_per_unit: number
    production_count: number
  }> {
    let dateFilter = ''
    let params: any[] = [institutionId]

    if (dateRange) {
      dateFilter = ' AND pr.date BETWEEN ? AND ?'
      params.push(dateRange.from, dateRange.to)
    }

    const query = `
      SELECT 
        p.name as product_name,
        COALESCE(SUM(pr.output_qty), 0) as total_produced,
        COALESCE(SUM(pr.cost_total), 0) as total_cost,
        CASE 
          WHEN SUM(pr.output_qty) > 0 
          THEN SUM(pr.cost_total) / SUM(pr.output_qty)
          ELSE 0 
        END as avg_cost_per_unit,
        COUNT(pr.id) as production_count
      FROM productions pr
      JOIN products p ON pr.product_id = p.id
      WHERE pr.institution_id = ?${dateFilter}
      GROUP BY p.id, p.name
      ORDER BY total_produced DESC
    `

    const rows = dbService.executeQuery<any>(query, params)
    return rows.map(row => ({
      ...row,
      total_produced: roundToTwo(row.total_produced || 0),
      total_cost: roundToTwo(row.total_cost || 0),
      avg_cost_per_unit: roundToTwo(row.avg_cost_per_unit || 0)
    }))
  }

  // 15. إجمالي المبيعات
  static getTotalSales(institutionId: string, fromDate: string, toDate: string): number {
    const query = `
      SELECT COALESCE(SUM(total), 0) as total_sales
      FROM sales
      WHERE institution_id = ? AND date BETWEEN ? AND ?
    `
    
    const result = dbService.executeScalar<number>(query, [institutionId, fromDate, toDate])
    return roundToTwo(result || 0)
  }

  // Additional comprehensive reporting methods
  static getAllKPIs(institutionId: string, dateRange: DateRange): Record<string, any> {
    return {
      weekly_expenses: this.getTotalExpenses(institutionId, dateRange.from, dateRange.to),
      weekly_totals_by_type: this.getWeeklyTotalsByType(dateRange.from, dateRange.to),
      raw_milk_in: this.getTotalRawMilkIn(institutionId, dateRange.from, dateRange.to),
      production_out: this.getTotalProductionOut(institutionId, dateRange.from, dateRange.to),
      total_debt: this.getTotalDebt(institutionId),
      collections: this.getTotalCollections(institutionId, dateRange.from, dateRange.to),
      sorting_qty: this.getTotalSorting(institutionId, dateRange.from, dateRange.to),
      milk_liters: this.getTotalMilkLiters(institutionId, dateRange.from, dateRange.to),
      milk_price: this.getTotalMilkPrice(institutionId, dateRange.from, dateRange.to),
      cream_out: this.getTotalCreamOut(institutionId, dateRange.from, dateRange.to),
      other_products_out: this.getOtherProductsOut(institutionId, dateRange.from, dateRange.to),
      supplier_balances: this.getSupplierBalances(institutionId),
      total_wages: this.getTotalWages(institutionId),
      total_all_expenses: this.getTotalAllExpenses(institutionId),
      total_sales: this.getTotalSales(institutionId, dateRange.from, dateRange.to)
    }
  }

  // Export data to CSV format
  static exportToCSV(data: any[], filename: string): string {
    if (!data || data.length === 0) {
      return ''
    }

    const headers = Object.keys(data[0])
    const csvContent = [
      headers.join(','),
      ...data.map(row => 
        headers.map(header => {
          const value = row[header]
          // Escape commas and quotes in CSV
          if (typeof value === 'string' && (value.includes(',') || value.includes('"'))) {
            return `"${value.replace(/"/g, '""')}"`
          }
          return value
        }).join(',')
      )
    ].join('\n')

    return csvContent
  }

  // Generate comprehensive weekly report
  static generateComprehensiveWeeklyReport(institutionId: string, weekStart?: string): {
    summary: WeeklySummary
    financial_summary: any
    inventory_report: any[]
    production_report: any[]
    kpis: Record<string, any>
  } {
    const weekRange = weekStart ? 
      { start: weekStart, end: new Date(new Date(weekStart).getTime() + 6 * 24 * 60 * 60 * 1000).toISOString().split('T')[0] } :
      getWeekRange()

    const dateRange = { from: weekRange.start, to: weekRange.end }

    return {
      summary: this.generateWeeklySummary(institutionId, weekStart),
      financial_summary: this.getFinancialSummary(institutionId, dateRange),
      inventory_report: this.getInventoryReport(institutionId),
      production_report: this.getProductionReport(institutionId, dateRange),
      kpis: this.getAllKPIs(institutionId, dateRange)
    }
  }
}

export default ReportsService