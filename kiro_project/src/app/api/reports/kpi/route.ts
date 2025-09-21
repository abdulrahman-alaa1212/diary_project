import { NextRequest, NextResponse } from 'next/server'
import ReportsService from '@/services/reports'
import { createSuccessResponse, createErrorResponse, getWeekRange } from '@/lib/utils'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const kpiType = searchParams.get('type')
    const fromDate = searchParams.get('from')
    const toDate = searchParams.get('to')
    const weekStart = searchParams.get('week_start')

    if (!institutionId) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Institution ID is required'),
        { status: 400 }
      )
    }

    // If requesting weekly summary
    if (kpiType === 'weekly_summary') {
      const summary = ReportsService.generateWeeklySummary(institutionId, weekStart || undefined)
      return NextResponse.json(createSuccessResponse(summary))
    }

    // If requesting all KPIs for current week
    if (kpiType === 'all_kpis') {
      const weekRange = weekStart ? 
        { start: weekStart, end: new Date(new Date(weekStart).getTime() + 6 * 24 * 60 * 60 * 1000).toISOString().split('T')[0] } :
        getWeekRange()

      const kpis = ReportsService.getAllKPIs(institutionId, {
        from: weekRange.start,
        to: weekRange.end
      })

      return NextResponse.json(createSuccessResponse({
        period: `${weekRange.start} إلى ${weekRange.end}`,
        institution_id: institutionId,
        kpis
      }))
    }

    // If requesting specific KPI
    if (!kpiType) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'KPI type is required'),
        { status: 400 }
      )
    }

    // Set default date range if not provided
    const dateRange = fromDate && toDate ? 
      { from: fromDate, to: toDate } : 
      getWeekRange()

    const report = ReportsService.generateKPIReport(institutionId, kpiType, {
      from: dateRange.from || dateRange.start,
      to: dateRange.to || dateRange.end
    })

    return NextResponse.json(createSuccessResponse(report))
  } catch (error) {
    console.error('Error generating KPI report:', error)
    
    if (error instanceof Error && error.message.startsWith('Unknown KPI type')) {
      return NextResponse.json(
        createErrorResponse('INVALID_KPI_TYPE', error.message),
        { status: 400 }
      )
    }

    return NextResponse.json(
      createErrorResponse('GENERATE_REPORT_ERROR', 'Failed to generate KPI report'),
      { status: 500 }
    )
  }
}