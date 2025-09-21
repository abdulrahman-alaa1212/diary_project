import { NextRequest, NextResponse } from 'next/server'
import ReportsService from '@/services/reports'
import { createErrorResponse, getWeekRange } from '@/lib/utils'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const reportType = searchParams.get('type')
    const format = searchParams.get('format') || 'csv'
    const fromDate = searchParams.get('from')
    const toDate = searchParams.get('to')
    const weekStart = searchParams.get('week_start')

    if (!institutionId) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Institution ID is required'),
        { status: 400 }
      )
    }

    if (!reportType) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Report type is required'),
        { status: 400 }
      )
    }

    let data: any[] = []
    let filename = `${reportType}_${institutionId}`

    switch (reportType) {
      case 'weekly_summary':
        const summary = ReportsService.generateWeeklySummary(institutionId, weekStart || undefined)
        data = [
          { metric: 'إجمالي المصروفات', value: summary.total_expenses, unit: 'جنيه' },
          { metric: 'إجمالي الداخل من اللبن الخام', value: summary.total_raw_milk_in, unit: 'لتر' },
          { metric: 'إجمالي الخارج من الإنتاج', value: summary.total_production_out, unit: 'وحدة' },
          { metric: 'إجمالي الديون', value: summary.total_debt, unit: 'جنيه' },
          { metric: 'إجمالي التحصيل', value: summary.total_collections, unit: 'جنيه' },
          { metric: 'إجمالي كمية الفرز', value: summary.total_sorting, unit: 'لتر' },
          { metric: 'إجمالي دخول اللبن', value: summary.total_milk_liters, unit: 'لتر' },
          { metric: 'إجمالي سعر اللبن', value: summary.total_milk_price, unit: 'جنيه' },
          { metric: 'إجمالي خروج الكريمة', value: summary.total_cream_out, unit: 'لتر' },
          { metric: 'إجمالي حساب العمالة', value: summary.total_wages, unit: 'جنيه' }
        ]
        filename += `_${summary.week_start}`
        break

      case 'inventory_report':
        data = ReportsService.getInventoryReport(institutionId)
        break

      case 'production_report':
        const dateRange = fromDate && toDate ? { from: fromDate, to: toDate } : undefined
        data = ReportsService.getProductionReport(institutionId, dateRange)
        if (dateRange) {
          filename += `_${dateRange.from}_to_${dateRange.to}`
        }
        break

      case 'supplier_balances':
        data = ReportsService.getSupplierBalances(institutionId)
        break

      case 'financial_summary':
        const finDateRange = fromDate && toDate ? { from: fromDate, to: toDate } : undefined
        const finSummary = ReportsService.getFinancialSummary(institutionId, finDateRange)
        data = [
          { metric: 'إجمالي الإيرادات', value: finSummary.total_revenue, unit: 'جنيه' },
          { metric: 'إجمالي المصروفات', value: finSummary.total_expenses, unit: 'جنيه' },
          { metric: 'إجمالي المشتريات', value: finSummary.total_purchases, unit: 'جنيه' },
          { metric: 'صافي الربح', value: finSummary.net_profit, unit: 'جنيه' },
          { metric: 'الحسابات المدينة', value: finSummary.accounts_receivable, unit: 'جنيه' },
          { metric: 'الحسابات الدائنة', value: finSummary.accounts_payable, unit: 'جنيه' },
          { metric: 'التدفق النقدي', value: finSummary.cash_flow, unit: 'جنيه' }
        ]
        if (finDateRange) {
          filename += `_${finDateRange.from}_to_${finDateRange.to}`
        }
        break

      case 'weekly_totals_by_type':
        const weekRange = fromDate && toDate ? 
          { from: fromDate, to: toDate } : 
          getWeekRange()
        data = ReportsService.getWeeklyTotalsByType(
          weekRange.from || weekRange.start,
          weekRange.to || weekRange.end
        )
        filename += `_${weekRange.from || weekRange.start}_to_${weekRange.to || weekRange.end}`
        break

      case 'other_products_out':
        const otherRange = fromDate && toDate ? 
          { from: fromDate, to: toDate } : 
          getWeekRange()
        data = ReportsService.getOtherProductsOut(
          institutionId,
          otherRange.from || otherRange.start,
          otherRange.to || otherRange.end
        )
        filename += `_${otherRange.from || otherRange.start}_to_${otherRange.to || otherRange.end}`
        break

      default:
        return NextResponse.json(
          createErrorResponse('INVALID_REPORT_TYPE', 'Invalid report type for export'),
          { status: 400 }
        )
    }

    if (format === 'json') {
      return new NextResponse(JSON.stringify(data), {
        headers: {
          'Content-Type': 'application/json',
          'Content-Disposition': `attachment; filename="${filename}_${new Date().toISOString().split('T')[0]}.json"`
        }
      })
    }

    // Default to CSV format
    const csvContent = ReportsService.exportToCSV(data, filename)
    
    return new NextResponse(csvContent, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}_${new Date().toISOString().split('T')[0]}.csv"`
      }
    })

  } catch (error) {
    console.error('Error exporting report:', error)
    
    return NextResponse.json(
      createErrorResponse('EXPORT_REPORT_ERROR', 'Failed to export report'),
      { status: 500 }
    )
  }
}