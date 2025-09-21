import { describe, it, expect } from '@jest/globals'
import { GET } from '../kpi/route'
import { GET as WeeklyGET } from '../weekly/route'
import { GET as ComprehensiveGET } from '../comprehensive/route'
import { GET as ExportGET } from '../export/route'
import { NextRequest } from 'next/server'

describe('Reports API Endpoints - Basic Functionality', () => {
  const testInstitutionId = 'test-institution-id'

  describe('KPI Reports API - Error Handling', () => {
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
  })

  describe('Weekly Reports API', () => {
    it('should return error for missing institution_id', async () => {
      const url = 'http://localhost:3000/api/reports/weekly'
      const request = new NextRequest(url)
      
      const response = await WeeklyGET(request)
      const data = await response.json()
      
      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })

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
  })

  describe('Comprehensive Reports API', () => {
    it('should return error for missing institution_id', async () => {
      const url = 'http://localhost:3000/api/reports/comprehensive?type=weekly_comprehensive'
      const request = new NextRequest(url)
      
      const response = await ComprehensiveGET(request)
      const data = await response.json()
      
      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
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
  })

  describe('Export Reports API', () => {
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

    it('should export as CSV when format not specified (default)', async () => {
      const url = `http://localhost:3000/api/reports/export?institution_id=${testInstitutionId}&type=supplier_balances`
      const request = new NextRequest(url)
      
      const response = await ExportGET(request)
      const data = await response.text()
      
      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toContain('text/csv')
      expect(response.headers.get('content-disposition')).toContain('attachment')
    })

    it('should export as JSON when explicitly requested', async () => {
      const url = `http://localhost:3000/api/reports/export?institution_id=${testInstitutionId}&type=supplier_balances&format=json`
      const request = new NextRequest(url)
      
      const response = await ExportGET(request)
      const data = await response.text()
      
      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toContain('application/json')
      expect(response.headers.get('content-disposition')).toContain('attachment')
      
      const jsonData = JSON.parse(data)
      expect(Array.isArray(jsonData)).toBe(true)
    })
  })
})