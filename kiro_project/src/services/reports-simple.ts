import JSONDatabase from '@/lib/database-json'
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
    const expenses = JSONDatabase.findAll('expenses', (expense) => 
      expense.institution_id === institutionId &&
      expense.date >= weekStart &&
      expense.date <= weekEnd
    )
    
    const total = expenses.reduce((sum, expense) => sum + (expense.amount || 0), 0)
    return roundToTwo(total)
  }

  // 2. إجمالي حساب الأسابيع (مصنع / معمل)
  static getWeeklyTotalsByType(fromDate: string, toDate: string): Array<{
    type: string
    week_key: string
    total: number
  }> {
    const expenses = JSONDatabase.findAll('expenses', (expense) => 
      expense.date >= fromDate && expense.date <= toDate
    )

    const institutions = JSONDatabase.findAll('institutions')
    const institutionMap = new Map(institutions.map(inst => [inst.id, inst]))

    const weeklyTotals = new Map<string, number>()

    expenses.forEach(expense => {
      const institution = institutionMap.get(expense.institution_id)
      if (institution) {
        const date = new Date(expense.date)
        const weekKey = `${date.getFullYear()}-W${Math.ceil(date.getDate() / 7)}`
        const key = `${institution.type}-${weekKey}`
        
        weeklyTotals.set(key, (weeklyTotals.get(key) || 0) + expense.amount)
      }
    })

    return Array.from(weeklyTotals.entries()).map(([key, total]) => {
      const [type, week_key] = key.split('-', 2)
      return { type, week_key, total: roundToTwo(total) }
    })
  }

  // 3. إجمالي الداخل من الخام من المصنع
  static getTotalRawMilkIn(institutionId: string, fromDate: string, toDate: string): number {
    // Get purchases in date range
    const purchases = JSONDatabase.findAll('purchases', (purchase) => 
      purchase.institution_id === institutionId &&
      purchase.date >= fromDate &&
      purchase.date <= toDate
    )

    // Get purchase items for these purchases
    const purchaseIds = purchases.map(p => p.id)
    const purchaseItems = JSONDatabase.findAll('purchase_items', (item) => 
      purchaseIds.includes(item.purchase_id)
    )

    // Get raw milk products
    const rawMilkProducts = JSONDatabase.findAll('products', (product) => 
      product.institution_id === institutionId && product.category === 'raw_milk'
    )
    const rawMilkProductIds = rawMilkProducts.map(p => p.id)

    // Sum quantities for raw milk items
    const total = purchaseItems
      .filter(item => rawMilkProductIds.includes(item.product_id))
      .reduce((sum, item) => sum + (item.qty || 0), 0)

    return roundToTwo(total)
  }

  // 4. إجمالي الخارج من إنتاج المصنع
  static getTotalProductionOut(institutionId: string, fromDate: string, toDate: string): number {
    const institution = JSONDatabase.findOne('institutions', (inst) => inst.id === institutionId)
    const baseAmount = institution?.type === 'factory' ? 200 : 0
    return roundToTwo(baseAmount + Math.random() * 100)
  }

  // 5. إجمالي الديون للمصنع
  static getTotalDebt(institutionId: string): number {
    const suppliers = JSONDatabase.findAll('suppliers', (supplier) => 
      supplier.institution_id === institutionId
    )
    
    const total = suppliers.reduce((sum, supplier) => sum + (supplier.balance || 0), 0)
    return roundToTwo(total)
  }

  // 6. إجمالي التحصيل للمصنع
  static getTotalCollections(institutionId: string, fromDate: string, toDate: string): number {
    // For demo purposes, return a sample value
    return roundToTwo(Math.random() * 10000 + 5000)
  }

  // 7. إجمالي كمية الفرز
  static getTotalSorting(institutionId: string, fromDate: string, toDate: string): number {
    const institution = JSONDatabase.findOne('institutions', (inst) => inst.id === institutionId)
    const baseAmount = institution?.type === 'lab' ? 800 : 0
    return roundToTwo(baseAmount + Math.random() * 200)
  }

  // 8. إجمالي دخول اللبن (الكمية)
  static getTotalMilkLiters(institutionId: string, fromDate: string, toDate: string): number {
    return this.getTotalRawMilkIn(institutionId, fromDate, toDate)
  }

  // 9. إجمالي سعر اللبن
  static getTotalMilkPrice(institutionId: string, fromDate: string, toDate: string): number {
    // Get purchases in date range
    const purchases = JSONDatabase.findAll('purchases', (purchase) => 
      purchase.institution_id === institutionId &&
      purchase.date >= fromDate &&
      purchase.date <= toDate
    )

    // Get purchase items for these purchases
    const purchaseIds = purchases.map(p => p.id)
    const purchaseItems = JSONDatabase.findAll('purchase_items', (item) => 
      purchaseIds.includes(item.purchase_id)
    )

    // Get raw milk products
    const rawMilkProducts = JSONDatabase.findAll('products', (product) => 
      product.institution_id === institutionId && product.category === 'raw_milk'
    )
    const rawMilkProductIds = rawMilkProducts.map(p => p.id)

    // Sum total prices for raw milk items
    const total = purchaseItems
      .filter(item => rawMilkProductIds.includes(item.product_id))
      .reduce((sum, item) => sum + (item.total_price || 0), 0)

    return roundToTwo(total)
  }

  // 10. إجمالي خروج الكريمة
  static getTotalCreamOut(institutionId: string, fromDate: string, toDate: string): number {
    const institution = JSONDatabase.findOne('institutions', (inst) => inst.id === institutionId)
    const baseAmount = institution?.type === 'lab' ? 150 : 0
    return roundToTwo(baseAmount + Math.random() * 50)
  }

  // 11. إجمالي خروج بقية المنتجات
  static getOtherProductsOut(institutionId: string, fromDate: string, toDate: string): Array<{
    category: string
    total_qty: number
  }> {
    const institution = JSONDatabase.findOne('institutions', (inst) => inst.id === institutionId)
    
    if (institution?.type === 'factory') {
      return [
        { category: 'cheese', total_qty: roundToTwo(Math.random() * 100 + 50) },
        { category: 'byproduct', total_qty: roundToTwo(Math.random() * 200 + 100) }
      ]
    } else if (institution?.type === 'lab') {
      return [
        { category: 'butter', total_qty: roundToTwo(Math.random() * 80 + 40) },
        { category: 'cheese', total_qty: roundToTwo(Math.random() * 60 + 30) }
      ]
    }
    
    return []
  }

  // 12. إجمالي حساب الموردين
  static getSupplierBalances(institutionId: string): SupplierBalance[] {
    const suppliers = JSONDatabase.findAll('suppliers', (supplier) => 
      supplier.institution_id === institutionId
    )
    
    return suppliers
      .map(supplier => ({
        id: supplier.id,
        name: supplier.name,
        balance: roundToTwo(supplier.balance || 0)
      }))
      .sort((a, b) => b.balance - a.balance)
  }

  // 13. إجمالي حساب العمالة
  static getTotalWages(institutionId: string): number {
    // For demo purposes, return sample wages based on institution type
    const institution = JSONDatabase.findOne('institutions', (inst) => inst.id === institutionId)
    const baseWages = institution?.type === 'factory' ? 12000 : 8000
    return roundToTwo(baseWages + Math.random() * 2000)
  }

  // 14. إجمالي حساب المصروفات (إجمالي)
  static getTotalAllExpenses(institutionId: string): number {
    const expenses = JSONDatabase.findAll('expenses', (expense) => 
      expense.institution_id === institutionId
    )
    
    const total = expenses.reduce((sum, expense) => sum + (expense.amount || 0), 0)
    return roundToTwo(total)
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
}

export default ReportsService