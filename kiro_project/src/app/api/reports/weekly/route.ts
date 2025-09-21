import { NextRequest, NextResponse } from 'next/server'
import ReportsService from '@/services/reports'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const weekStart = searchParams.get('week_start')
    const format = searchParams.get('format') || 'json'

    if (!institutionId) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Institution ID is required'),
        { status: 400 }
      )
    }

    const weeklySummary = ReportsService.generateWeeklySummary(institutionId, weekStart || undefined)

    // Handle CSV export
    if (format === 'csv') {
      const csvData = [
        {
          metric: 'إجمالي المصروفات',
          value: weeklySummary.total_expenses,
          unit: 'جنيه'
        },
        {
          metric: 'إجمالي الداخل من اللبن الخام',
          value: weeklySummary.total_raw_milk_in,
          unit: 'لتر'
        },
        {
          metric: 'إجمالي الخارج من الإنتاج',
          value: weeklySummary.total_production_out,
          unit: 'وحدة'
        },
        {
          metric: 'إجمالي الديون',
          value: weeklySummary.total_debt,
          unit: 'جنيه'
        },
        {
          metric: 'إجمالي التحصيل',
          value: weeklySummary.total_collections,
          unit: 'جنيه'
        },
        {
          metric: 'إجمالي كمية الفرز',
          value: weeklySummary.total_sorting,
          unit: 'لتر'
        },
        {
          metric: 'إجمالي دخول اللبن',
          value: weeklySummary.total_milk_liters,
          unit: 'لتر'
        },
        {
          metric: 'إجمالي سعر اللبن',
          value: weeklySummary.total_milk_price,
          unit: 'جنيه'
        },
        {
          metric: 'إجمالي خروج الكريمة',
          value: weeklySummary.total_cream_out,
          unit: 'لتر'
        },
        {
          metric: 'إجمالي حساب العمالة',
          value: weeklySummary.total_wages,
          unit: 'جنيه'
        }
      ]

      const csvContent = ReportsService.exportToCSV(csvData, `weekly_summary_${institutionId}`)
      
      return new NextResponse(csvContent, {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': `attachment; filename="weekly_summary_${institutionId}_${weeklySummary.week_start}.csv"`
        }
      })
    }

    return NextResponse.json(createSuccessResponse(weeklySummary))
  } catch (error) {
    console.error('Error generating weekly summary:', error)
    
    return NextResponse.json(
      createErrorResponse('GENERATE_WEEKLY_SUMMARY_ERROR', 'Failed to generate weekly summary'),
      { status: 500 }
    )
  }
}