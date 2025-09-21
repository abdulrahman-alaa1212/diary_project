import { describe, it, expect, beforeAll, afterAll } from '@jest/globals'
import { GET } from '../kpi/route'
import { GET as WeeklyGET } from '../weekly/route'
import { GET as ComprehensiveGET } from '../comprehensive/route'
import { GET as ExportGET } from '../export/route'
import { NextRequest } from 'next/server'
import { dbService } from '@/lib/database'
import { v4 as uuidv4 } from 'uuid'

describe('Reports API Endpoints', () => {
  let testInstitutionId: string
  let testSupplierId: string
  let testProductId: string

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
      [testSupplierId, testInstitutionId, 'Test Supplier', 1500.0]
    )

    // Create test product
    testProductId = uuidv4()
    dbService.executeNonQuery(
      'INSERT INTO products (id, institution_id, name, category, unit, price_per_unit) VALUES (?, ?, ?, ?, ?, ?)',
      [testProductId, testInstitutionId, 'Raw Milk', 'raw_milk', 'liter', 5.0]
    )

    // Create test data
    const expenseId = uuidv4()
    dbService.executeNonQuery(
      'INSERT INTO expenses (id, institution_id, date, category, amount) VALUES (?, ?, ?, ?, ?)',
      [expenseId, testInstitutionId, '2024-01-01', 'utilities', 750.0]
    )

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
  })

  afterAll(async () => {
    // Clean up test data (in correct order to avoid FK constraints)
    dbService.executeNonQuery('DELETE FROM purchase_items WHERE purchase_id IN (SELECT id FROM purchases WHERE institution_id = ?)', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM purchases WHERE institution_id = ?', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM expenses WHERE institution_id = ?', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM products WHERE institution_id = ?', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM suppliers WHERE institution_id = ?', [testInstitutionId])
    dbService.executeNonQuery('DELETE FROM institutions WHERE id = ?', [testInstitutionId])
  })

  describe('KPI Reports API', () => {
    it('should return weekly summary', async () => {
      const url = `http://localhost:3000/api/reports/kpi?institution_id=${testInstitutionId}&type=weekly_summary`
      const request = new NextRequest(url)
      
      const response = await GET(request)
      const data = await response.json()
      
      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toHaveProperty('institution_id', testInstitutionId)
      expect(data.data).toHaveProperty('week_start')
      expect(data.data).toHaveProperty('week_end')
      expect(data.data).toHaveProperty('total_expenses')
      expect(data.data).toHaveProperty('total_raw_milk_in')
    })

    it('should return all KPIs', async () => {
      const url = `http://localhost:3000/api/reports/kpi?institution_id=${testInstitutionId}&type=all_kpis`
      const request = new NextRequest(url)
      
      const response = await GET(request)
      const data = await response.json()
      
      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toHaveProperty('kpis')
      expect(data.data.kpis).toHaveProperty('weekly_expenses')
      expect(data.data.kpis).toHaveProperty('raw_milk_in')
      expect(data.data.kpis).toHaveProperty('total_debt')
    })

    it('should return specific KPI report', async () => {
      const url = `http://localhost:3000/api/reports/kpi?institution_id=${testInstitutionId}&type=weekly_expenses&from=2024-01-01&to=2024-01-07`
      const request = new NextRequest(url)
      
      const response = await GET(request)
      const data = await response.json()
      
      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toHaveProperty('title', 'إجمالي المصروفات الأسبوعية')
      expect(data.data).toHaveProperty('value')
      expect(data.data).toHaveProperty('unit', 'جنيه')
      expect(data.data).toHaveProperty('institution_id', testInstitutionId)
    })

    it('should return error for missing institution_id', async () => {
      const url = 'http://localhost:3000/api/reports/kpi?type=weekly_expenses'
      const request = new NextRequest(url)
      
      const response = await GET(request)
      const data = await response.json()
      
      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })

    it('should return error for unknown KPI type', async () => {
      const url = `http://localhost:3000/api/reports/kpi?institution_id=${testInstitutionId}&type=unknown_kpi`
      const request = new NextRequest(url)
      
      const response = await GET(request)
      const data = await response.json()
      
      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('INVALID_KPI_TYPE')
    })
  })

  describe('Weekly Reports API', () => {
    it('should return weekly summary in JSON format', async () => {
      const url = `http://localhost:3000/api/reports/weekly?institution_id=${testInstitutionId}`
      const request = new NextRequest(url)
      
      const response = await WeeklyGET(request)
      const data = await response.json()
      
      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toHaveProperty('institution_id', testInstitutionId)
      expect(data.data).toHaveProperty('total_expenses')
      expect(data.data).toHaveProperty('supplier_balances')
      expect(Array.isArray(data.data.supplier_balances)).toBe(true)
    })

    it('should return weekly summary in CSV format', async () => {
      const url = `http://localhost:3000/api/reports/weekly?institution_id=${testInstitutionId}&format=csv`
      const request = new NextRequest(url)
      
      const response = await WeeklyGET(request)
      const csvContent = await response.text()
      
      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toContain('text/csv')
      expect(csvContent).toContain('metric,value,unit')
      expect(csvContent).toContain('إجمالي المصروفات')
    })

    it('should return error for missing institution_id', async () => {
      const url = 'http://localhost:3000/api/reports/weekly'
      const request = new NextRequest(url)
      
      const response = await WeeklyGET(request)
      const data = await response.json()
      
      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })
  })

  describe('Comprehensive Reports API', () => {
    it('should return comprehensive weekly report', async () => {
      const url = `http://localhost:3000/api/reports/comprehensive?institution_id=${testInstitutionId}&type=weekly_comprehensive`
      const request = new NextRequest(url)
      
      const response = await ComprehensiveGET(request)
      const data = await response.json()
      
      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toHaveProperty('summary')
      expect(data.data).toHaveProperty('financial_summary')
      expect(data.data).toHaveProperty('inventory_report')
      expect(data.data).toHaveProperty('production_report')
      expect(data.data).toHaveProperty('kpis')
    })

    it('should return financial summary', async () => {
      const url = `http://localhost:3000/api/reports/comprehensive?institution_id=${testInstitutionId}&type=financial_summary&from=2024-01-01&to=2024-01-07`
      const request = new NextRequest(url)
      
      const response = await ComprehensiveGET(request)
      const data = await response.json()
      
      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toHaveProperty('total_revenue')
      expect(data.data).toHaveProperty('total_expenses')
      expect(data.data).toHaveProperty('net_profit')
      expect(data.data).toHaveProperty('cash_flow')
    })

    it('should return inventory report', async () => {
      const url = `http://localhost:3000/api/reports/comprehensive?institution_id=${testInstitutionId}&type=inventory_report`
      const request = new NextRequest(url)
      
      const response = await ComprehensiveGET(request)
      const data = await response.json()
      
      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(Array.isArray(data.data)).toBe(true)
    })

    it('should return all KPIs', async () => {
      const url = `http://localhost:3000/api/reports/comprehensive?institution_id=${testInstitutionId}&type=all_kpis`
      const request = new NextRequest(url)
      
      const response = await ComprehensiveGET(request)
      const data = await response.json()
      
      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toHaveProperty('weekly_expenses')
      expect(data.data).toHaveProperty('total_debt')
      expect(data.data).toHaveProperty('supplier_balances')
    })

    it('should return error for invalid report type', async () => {
      const url = `http://localhost:3000/api/reports/comprehensive?institution_id=${testInstitutionId}&type=invalid_type`
      const request = new NextRequest(url)
      
      const response = await ComprehensiveGET(request)
      const data = await response.json()
      
      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('INVALID_REPORT_TYPE')
    })
  })

  describe('Export Reports API', () => {
    it('should export weekly summary as CSV', async () => {
      const url = `http://localhost:3000/api/reports/export?institution_id=${testInstitutionId}&type=weekly_summary&format=csv`
      const request = new NextRequest(url)
      
      const response = await ExportGET(request)
      const csvContent = await response.text()
      
      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toContain('text/csv')
      expect(response.headers.get('content-disposition')).toContain('attachment')
      expect(csvContent).toContain('metric,value,unit')
    })

    it('should export inventory report as CSV', async () => {
      const url = `http://localhost:3000/api/reports/export?institution_id=${testInstitutionId}&type=inventory_report&format=csv`
      const request = new NextRequest(url)
      
      const response = await ExportGET(request)
      const csvContent = await response.text()
      
      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toContain('text/csv')
      expect(csvContent).toContain('product_id')
    })

    it('should export financial summary as CSV', async () => {
      const url = `http://localhost:3000/api/reports/export?institution_id=${testInstitutionId}&type=financial_summary&format=csv&from=2024-01-01&to=2024-01-07`
      const request = new NextRequest(url)
      
      const response = await ExportGET(request)
      const csvContent = await response.text()
      
      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toContain('text/csv')
      expect(csvContent).toContain('إجمالي الإيرادات')
      expect(csvContent).toContain('صافي الربح')
    })

    it('should export as JSON when format not specified', async () => {
      const url = `http://localhost:3000/api/reports/export?institution_id=${testInstitutionId}&type=supplier_balances`
      const request = new NextRequest(url)
      
      const response = await ExportGET(request)
      const data = await response.text()
      
      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toContain('application/json')
      expect(response.headers.get('content-disposition')).toContain('attachment')
      
      const jsonData = JSON.parse(data)
      expect(Array.isArray(jsonData)).toBe(true)
    })

    it('should return error for missing institution_id', async () => {
      const url = 'http://localhost:3000/api/reports/export?type=weekly_summary'
      const request = new NextRequest(url)
      
      const response = await ExportGET(request)
      const data = await response.json()
      
      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })

    it('should return error for missing report type', async () => {
      const url = `http://localhost:3000/api/reports/export?institution_id=${testInstitutionId}`
      const request = new NextRequest(url)
      
      const response = await ExportGET(request)
      const data = await response.json()
      
      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })

    it('should return error for invalid report type', async () => {
      const url = `http://localhost:3000/api/reports/export?institution_id=${testInstitutionId}&type=invalid_type`
      const request = new NextRequest(url)
      
      const response = await ExportGET(request)
      const data = await response.json()
      
      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('INVALID_REPORT_TYPE')
    })
  })

  describe('Performance and Load Testing', () => {
    it('should handle multiple concurrent requests', async () => {
      const requests = Array.from({ length: 5 }, () => {
        const url = `http://localhost:3000/api/reports/kpi?institution_id=${testInstitutionId}&type=all_kpis`
        return GET(new NextRequest(url))
      })
      
      const responses = await Promise.all(requests)
      
      responses.forEach(response => {
        expect(response.status).toBe(200)
      })
    })

    it('should complete report generation within time limits', async () => {
      const startTime = Date.now()
      
      const url = `http://localhost:3000/api/reports/comprehensive?institution_id=${testInstitutionId}&type=weekly_comprehensive`
      const request = new NextRequest(url)
      
      const response = await ComprehensiveGET(request)
      const data = await response.json()
      
      const endTime = Date.now()
      const executionTime = endTime - startTime
      
      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(executionTime).toBeLessThan(5000) // Should complete within 5 seconds
    })
  })
})