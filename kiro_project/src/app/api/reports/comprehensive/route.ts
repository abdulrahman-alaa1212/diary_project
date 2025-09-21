import { NextRequest, NextResponse } from 'next/server'
import ReportsService from '@/services/reports'
import { createSuccessResponse, createErrorResponse, getWeekRange } from '@/lib/utils'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const reportType = searchParams.get('type')
    const fromDate = searchParams.get('from')
    const toDate = searchParams.get('to')
    const weekStart = searchParams.get('week_start')
    const format = searchParams.get('format') || 'json'

    if (!institutionId) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Institution ID is required'),
        { status: 400 }
      )
    }

    let reportData: any

    switch (reportType) {
      case 'weekly_comprehensive':
        reportData = ReportsService.generateComprehensiveWeeklyReport(institutionId, weekStart || undefined)
        break

      case 'financial_summary':
        const dateRange = fromDate && toDate ? { from: fromDate, to: toDate } : undefined
        reportData = ReportsService.getFinancialSummary(institutionId, dateRange)
        break

      case 'inventory_report':
        reportData = ReportsService.getInventoryReport(institutionId)
        break

      case 'production_report':
        const prodDateRange = fromDate && toDate ? { from: fromDate, to: toDate } : undefined
        reportData = ReportsService.getProductionReport(institutionId, prodDateRange)
        break

      case 'all_kpis':
        const kpiDateRange = fromDate && toDate ? 
          { from: fromDate, to: toDate } : 
          getWeekRange()
        reportData = ReportsService.getAllKPIs(institutionId, {
          from: kpiDateRange.from || kpiDateRange.start,
          to: kpiDateRange.to || kpiDateRange.end
        })
        break

      case 'supplier_balances':
        reportData = ReportsService.getSupplierBalances(institutionId)
        break

      case 'weekly_totals_by_type':
        const weekRange = fromDate && toDate ? 
          { from: fromDate, to: toDate } : 
          getWeekRange()
        reportData = ReportsService.getWeeklyTotalsByType(
          weekRange.from || weekRange.start,
          weekRange.to || weekRange.end
        )
        break

      case 'other_products_out':
        const otherProdRange = fromDate && toDate ? 
          { from: fromDate, to: toDate } : 
          getWeekRange()
        reportData = ReportsService.getOtherProductsOut(
          institutionId,
          otherProdRange.from || otherProdRange.start,
          otherProdRange.to || otherProdRange.end
        )
        break

      default:
        return NextResponse.json(
          createErrorResponse('INVALID_REPORT_TYPE', 'Invalid report type specified'),
          { status: 400 }
        )
    }

    // Handle CSV export
    if (format === 'csv' && Array.isArray(reportData)) {
      const csvContent = ReportsService.exportToCSV(reportData, `${reportType}_${institutionId}`)
      
      return new NextResponse(csvContent, {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': `attachment; filename="${reportType}_${institutionId}_${new Date().toISOString().split('T')[0]}.csv"`
        }
      })
    }

    return NextResponse.json(createSuccessResponse(reportData))
  } catch (error) {
    console.error('Error generating comprehensive report:', error)
    
    return NextResponse.json(
      createErrorResponse('GENERATE_REPORT_ERROR', 'Failed to generate comprehensive report'),
      { status: 500 }
    )
  }
}