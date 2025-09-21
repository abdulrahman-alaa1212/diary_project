import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals'
import ReportsService from '../reports'
import { dbService } from '@/lib/database'
import { v4 as uuidv4 } from 'uuid'

describe('ReportsService', () => {
  let testInstitutionId: string
  let testSupplierId: string
  let testProductId: string
  let testCustomerId: string
  let testEmployeeId: string

  beforeAll(async () => {
    // Create test institution
    testInstitutionId = uuidv4()
    dbService.executeNonQuery(
      'INSERT INTO institutions (id, name, type) VALUES (?, ?, ?)',
      [testInstitutionId, 'Test Factory', 'factory']
    )

    // Create test supplier
    testSupplierId = uuidv4()
    dbService.executeNonQuery(
      'INSERT INTO suppliers (id, institution_id, name, balance) VALUES (?, ?, ?, ?)',
      [testSupplierId, testInstitutionId, 'Test Supplier', 1000.50]
    )

    // Create test product
    testProductId = uuidv4()
    dbService.executeNonQuery(
      'INSERT INTO products (id, institution_id, name, category, unit, price_per_unit) VALUES (?, ?, ?, ?, ?, ?)',
      [testProductId, testInstitutionId, 'Raw Milk', 'raw_milk', 'liter', 5.0]
    )

    // Create test customer
    testCustomerId = uuidv4()
    dbService.executeNonQuery(
      'INSERT INTO customers (id, institution_id, name, balance) VALUES (?, ?, ?, ?)',
      [testCustomerId, testInstitutionId, 'Test Customer', -500.25]
    )

    // Create test employee
    testEmployeeId = uuidv4()
    dbService.executeNonQuery(
      'INSERT INTO employees (id, institution_id, name, wage) VALUES (?, ?, ?, ?)',
      [testEmployeeId, testInstitutionId, 'Test Employee', 3000.0]
    )
  })

  afterAll(async () => {
    // Clean up test data (in correct order to avoid FK constraints)
    dbService.executeNonQuery('DELETE FROM purchase_items WHERE purchase_id IN (SELECT id FROM purchases WHERE institution_id = ?)', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM sale_items WHERE sale_id IN (SELECT id FROM sales WHERE institution_id = ?)', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM inventory_movements WHERE institution_id = ?', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM inventory_batches WHERE institution_id = ?', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM productions WHERE institution_id = ?', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM sales WHERE institution_id = ?', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM purchases WHERE institution_id = ?', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM expenses WHERE institution_id = ?', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM employees WHERE institution_id = ?', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM customers WHERE institution_id = ?', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM products WHERE institution_id = ?', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM suppliers WHERE institution_id = ?', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM institutions WHERE id = ?', [testInstitutionId])
  })

  beforeEach(async () => {
    // Clean up transaction data before each test (in correct order to avoid FK constraints)
    dbService.executeNonQuery('DELETE FROM purchase_items WHERE purchase_id IN (SELECT id FROM purchases WHERE institution_id = ?)', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM sale_items WHERE sale_id IN (SELECT id FROM sales WHERE institution_id = ?)', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM inventory_movements WHERE institution_id = ?', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM inventory_batches WHERE institution_id = ?', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM productions WHERE institution_id = ?', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM sales WHERE institution_id = ?', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM purchases WHERE institution_id = ?', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM expenses WHERE institution_id = ?', [testInstitutionId])
  })

  describe('KPI Calculations', () => {
    it('should calculate total expenses correctly', async () => {
      // Create test expenses
      const expense1Id = uuidv4()
      const expense2Id = uuidv4()
      
      dbService.executeNonQuery(
        'INSERT INTO expenses (id, institution_id, date, category, amount) VALUES (?, ?, ?, ?, ?)',
        [expense1Id, testInstitutionId, '2024-01-01', 'utilities', 500.0]
      )
      
      dbService.executeNonQuery(
        'INSERT INTO expenses (id, institution_id, date, category, amount) VALUES (?, ?, ?, ?, ?)',
        [expense2Id, testInstitutionId, '2024-01-02', 'maintenance', 300.0]
      )

      const total = ReportsService.getTotalExpenses(testInstitutionId, '2024-01-01', '2024-01-02')
      expect(total).toBe(800.0)
    })

    it('should calculate total raw milk intake correctly', async () => {
      // Create test purchase
      const purchaseId = uuidv4()
      const purchaseItemId = uuidv4()
      
      dbService.executeNonQuery(
        'INSERT INTO purchases (id, institution_id, supplier_id, date, total) VALUES (?, ?, ?, ?, ?)',
        [purchaseId, testInstitutionId, testSupplierId, '2024-01-01', 1000.0]
      )
      
      dbService.executeNonQuery(
        'INSERT INTO purchase_items (id, purchase_id, product_id, qty, unit_price, total_price) VALUES (?, ?, ?, ?, ?, ?)',
        [purchaseItemId, purchaseId, testProductId, 200.0, 5.0, 1000.0]
      )

      const total = ReportsService.getTotalRawMilkIn(testInstitutionId, '2024-01-01', '2024-01-01')
      expect(total).toBe(200.0)
    })

    it('should calculate total production output correctly', async () => {
      // Create test production
      const productionId = uuidv4()
      
      dbService.executeNonQuery(
        'INSERT INTO productions (id, institution_id, date, product_id, output_qty, unit, cost_total, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [productionId, testInstitutionId, '2024-01-01', testProductId, 150.0, 'liter', 750.0, 'completed']
      )

      const total = ReportsService.getTotalProductionOut(testInstitutionId, '2024-01-01', '2024-01-01')
      expect(total).toBe(150.0)
    })

    it('should calculate total debt correctly', async () => {
      const debt = ReportsService.getTotalDebt(testInstitutionId)
      expect(debt).toBe(1000.50)
    })

    it('should calculate total collections correctly', async () => {
      // Create test sale
      const saleId = uuidv4()
      
      dbService.executeNonQuery(
        'INSERT INTO sales (id, institution_id, customer_id, date, total, paid) VALUES (?, ?, ?, ?, ?, ?)',
        [saleId, testInstitutionId, testCustomerId, '2024-01-01', 800.0, 600.0]
      )

      const total = ReportsService.getTotalCollections(testInstitutionId, '2024-01-01', '2024-01-01')
      expect(total).toBe(600.0)
    })

    it('should calculate total wages correctly', async () => {
      const wages = ReportsService.getTotalWages(testInstitutionId)
      expect(wages).toBe(3000.0)
    })

    it('should calculate total sales correctly', async () => {
      // Create test sales
      const sale1Id = uuidv4()
      const sale2Id = uuidv4()
      
      dbService.executeNonQuery(
        'INSERT INTO sales (id, institution_id, date, total) VALUES (?, ?, ?, ?)',
        [sale1Id, testInstitutionId, '2024-01-01', 500.0]
      )
      
      dbService.executeNonQuery(
        'INSERT INTO sales (id, institution_id, date, total) VALUES (?, ?, ?, ?)',
        [sale2Id, testInstitutionId, '2024-01-02', 300.0]
      )

      const total = ReportsService.getTotalSales(testInstitutionId, '2024-01-01', '2024-01-02')
      expect(total).toBe(800.0)
    })
  })

  describe('Weekly Summary Generation', () => {
    it('should generate weekly summary with all KPIs', async () => {
      // Create test data
      const expenseId = uuidv4()
      dbService.executeNonQuery(
        'INSERT INTO expenses (id, institution_id, date, category, amount) VALUES (?, ?, ?, ?, ?)',
        [expenseId, testInstitutionId, '2024-01-01', 'utilities', 500.0]
      )

      const summary = ReportsService.generateWeeklySummary(testInstitutionId, '2024-01-01')
      
      expect(summary).toHaveProperty('institution_id', testInstitutionId)
      expect(summary).toHaveProperty('week_start')
      expect(summary).toHaveProperty('week_end')
      expect(summary).toHaveProperty('total_expenses')
      expect(summary).toHaveProperty('total_raw_milk_in')
      expect(summary).toHaveProperty('total_production_out')
      expect(summary).toHaveProperty('total_debt')
      expect(summary).toHaveProperty('total_collections')
      expect(summary).toHaveProperty('total_sorting')
      expect(summary).toHaveProperty('total_milk_liters')
      expect(summary).toHaveProperty('total_milk_price')
      expect(summary).toHaveProperty('total_cream_out')
      expect(summary).toHaveProperty('supplier_balances')
      expect(summary).toHaveProperty('total_wages')
      
      expect(Array.isArray(summary.supplier_balances)).toBe(true)
    })
  })

  describe('Comprehensive Reports', () => {
    it('should generate all KPIs report', async () => {
      const dateRange = { from: '2024-01-01', to: '2024-01-07' }
      const kpis = ReportsService.getAllKPIs(testInstitutionId, dateRange)
      
      expect(kpis).toHaveProperty('weekly_expenses')
      expect(kpis).toHaveProperty('raw_milk_in')
      expect(kpis).toHaveProperty('production_out')
      expect(kpis).toHaveProperty('total_debt')
      expect(kpis).toHaveProperty('collections')
      expect(kpis).toHaveProperty('sorting_qty')
      expect(kpis).toHaveProperty('milk_liters')
      expect(kpis).toHaveProperty('milk_price')
      expect(kpis).toHaveProperty('cream_out')
      expect(kpis).toHaveProperty('other_products_out')
      expect(kpis).toHaveProperty('supplier_balances')
      expect(kpis).toHaveProperty('total_wages')
      expect(kpis).toHaveProperty('total_all_expenses')
      expect(kpis).toHaveProperty('total_sales')
      expect(kpis).toHaveProperty('weekly_totals_by_type')
      
      expect(Array.isArray(kpis.other_products_out)).toBe(true)
      expect(Array.isArray(kpis.supplier_balances)).toBe(true)
      expect(Array.isArray(kpis.weekly_totals_by_type)).toBe(true)
    })

    it('should generate comprehensive weekly report', async () => {
      const report = ReportsService.generateComprehensiveWeeklyReport(testInstitutionId, '2024-01-01')
      
      expect(report).toHaveProperty('summary')
      expect(report).toHaveProperty('financial_summary')
      expect(report).toHaveProperty('inventory_report')
      expect(report).toHaveProperty('production_report')
      expect(report).toHaveProperty('kpis')
      
      expect(Array.isArray(report.inventory_report)).toBe(true)
      expect(Array.isArray(report.production_report)).toBe(true)
      expect(typeof report.financial_summary).toBe('object')
      expect(typeof report.kpis).toBe('object')
    })

    it('should generate financial summary', async () => {
      const dateRange = { from: '2024-01-01', to: '2024-01-07' }
      const summary = ReportsService.getFinancialSummary(testInstitutionId, dateRange)
      
      expect(summary).toHaveProperty('total_revenue')
      expect(summary).toHaveProperty('total_expenses')
      expect(summary).toHaveProperty('total_purchases')
      expect(summary).toHaveProperty('net_profit')
      expect(summary).toHaveProperty('accounts_receivable')
      expect(summary).toHaveProperty('accounts_payable')
      expect(summary).toHaveProperty('cash_flow')
      
      expect(typeof summary.total_revenue).toBe('number')
      expect(typeof summary.net_profit).toBe('number')
    })

    it('should generate inventory report', async () => {
      // Create test inventory batch
      const batchId = uuidv4()
      dbService.executeNonQuery(
        'INSERT INTO inventory_batches (id, institution_id, product_id, qty_on_hand, unit, received_date, source_type, cost_per_unit) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [batchId, testInstitutionId, testProductId, 100.0, 'liter', '2024-01-01', 'purchase', 5.0]
      )

      const report = ReportsService.getInventoryReport(testInstitutionId)
      
      expect(Array.isArray(report)).toBe(true)
      expect(report.length).toBeGreaterThan(0)
      
      const item = report[0]
      expect(item).toHaveProperty('product_id')
      expect(item).toHaveProperty('product_name')
      expect(item).toHaveProperty('category')
      expect(item).toHaveProperty('unit')
      expect(item).toHaveProperty('total_qty')
      expect(item).toHaveProperty('total_value')
      expect(item).toHaveProperty('avg_cost')
      expect(item).toHaveProperty('batch_count')
    })

    it('should generate production report', async () => {
      // Create test production
      const productionId = uuidv4()
      dbService.executeNonQuery(
        'INSERT INTO productions (id, institution_id, date, product_id, output_qty, unit, cost_total, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [productionId, testInstitutionId, '2024-01-01', testProductId, 150.0, 'liter', 750.0, 'completed']
      )

      const dateRange = { from: '2024-01-01', to: '2024-01-07' }
      const report = ReportsService.getProductionReport(testInstitutionId, dateRange)
      
      expect(Array.isArray(report)).toBe(true)
      expect(report.length).toBeGreaterThan(0)
      
      const item = report[0]
      expect(item).toHaveProperty('product_name')
      expect(item).toHaveProperty('total_produced')
      expect(item).toHaveProperty('total_cost')
      expect(item).toHaveProperty('avg_cost_per_unit')
      expect(item).toHaveProperty('production_count')
      
      expect(item.total_produced).toBe(150.0)
      expect(item.total_cost).toBe(750.0)
    })
  })

  describe('Data Export', () => {
    it('should export data to CSV format', async () => {
      const testData = [
        { name: 'Product A', quantity: 100, price: 5.50 },
        { name: 'Product B', quantity: 200, price: 3.25 }
      ]
      
      const csv = ReportsService.exportToCSV(testData, 'test_export')
      
      expect(csv).toContain('name,quantity,price')
      expect(csv).toContain('Product A,100,5.5')
      expect(csv).toContain('Product B,200,3.25')
    })

    it('should handle empty data for CSV export', async () => {
      const csv = ReportsService.exportToCSV([], 'empty_export')
      expect(csv).toBe('')
    })

    it('should escape CSV special characters', async () => {
      const testData = [
        { name: 'Product, with comma', description: 'Has "quotes" in it' }
      ]
      
      const csv = ReportsService.exportToCSV(testData, 'special_chars')
      
      expect(csv).toContain('"Product, with comma"')
      expect(csv).toContain('"Has ""quotes"" in it"')
    })
  })

  describe('KPI Report Generation', () => {
    it('should generate specific KPI reports', async () => {
      const dateRange = { from: '2024-01-01', to: '2024-01-07' }
      
      const expenseReport = ReportsService.generateKPIReport(testInstitutionId, 'weekly_expenses', dateRange)
      expect(expenseReport).toHaveProperty('title', 'إجمالي المصروفات الأسبوعية')
      expect(expenseReport).toHaveProperty('unit', 'جنيه')
      expect(expenseReport).toHaveProperty('value')
      expect(expenseReport).toHaveProperty('period')
      expect(expenseReport).toHaveProperty('institution_id', testInstitutionId)

      const debtReport = ReportsService.generateKPIReport(testInstitutionId, 'total_debt', dateRange)
      expect(debtReport).toHaveProperty('title', 'إجمالي الديون')
      expect(debtReport.value).toBe(1000.50)
    })

    it('should throw error for unknown KPI type', async () => {
      const dateRange = { from: '2024-01-01', to: '2024-01-07' }
      
      expect(() => {
        ReportsService.generateKPIReport(testInstitutionId, 'unknown_kpi', dateRange)
      }).toThrow('Unknown KPI type: unknown_kpi')
    })
  })

  describe('Performance Tests', () => {
    it('should generate reports within acceptable time limits', async () => {
      // Create larger dataset for performance testing
      const startTime = Date.now()
      
      // Generate multiple expenses
      for (let i = 0; i < 100; i++) {
        const expenseId = uuidv4()
        dbService.executeNonQuery(
          'INSERT INTO expenses (id, institution_id, date, category, amount) VALUES (?, ?, ?, ?, ?)',
          [expenseId, testInstitutionId, '2024-01-01', 'test', Math.random() * 1000]
        )
      }
      
      const report = ReportsService.generateComprehensiveWeeklyReport(testInstitutionId, '2024-01-01')
      
      const endTime = Date.now()
      const executionTime = endTime - startTime
      
      expect(executionTime).toBeLessThan(5000) // Should complete within 5 seconds
      expect(report).toHaveProperty('summary')
      expect(report.summary.total_expenses).toBeGreaterThan(0)
    })

    it('should handle large datasets efficiently', async () => {
      // Create test inventory batches
      for (let i = 0; i < 50; i++) {
        const batchId = uuidv4()
        dbService.executeNonQuery(
          'INSERT INTO inventory_batches (id, institution_id, product_id, qty_on_hand, unit, received_date, source_type, cost_per_unit) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [batchId, testInstitutionId, testProductId, Math.random() * 100, 'liter', '2024-01-01', 'purchase', Math.random() * 10]
        )
      }
      
      const startTime = Date.now()
      const inventoryReport = ReportsService.getInventoryReport(testInstitutionId)
      const endTime = Date.now()
      
      expect(endTime - startTime).toBeLessThan(1000) // Should complete within 1 second
      expect(inventoryReport.length).toBeGreaterThan(0)
    })
  })
})