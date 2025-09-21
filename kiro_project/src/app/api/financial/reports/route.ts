import { NextRequest, NextResponse } from 'next/server'
import { financialService } from '@/services/financial'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const reportType = searchParams.get('report_type') as 'income_statement' | 'balance_sheet' | 'cash_flow' | 'expense_summary'
    const fromDate = searchParams.get('from_date')
    const toDate = searchParams.get('to_date')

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

    if (!['income_statement', 'balance_sheet', 'cash_flow', 'expense_summary'].includes(reportType)) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Invalid report type'),
        { status: 400 }
      )
    }

    if (!fromDate || !toDate) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Date range (from_date and to_date) is required'),
        { status: 400 }
      )
    }

    const report = await financialService.generateFinancialReport(institutionId, reportType, {
      from: fromDate,
      to: toDate
    })

    return NextResponse.json(createSuccessResponse(report))
  } catch (error) {
    console.error('Error generating financial report:', error)
    
    if (error instanceof Error && error.message.startsWith('Unsupported report type')) {
      return NextResponse.json(
        createErrorResponse('UNSUPPORTED_REPORT_TYPE', error.message),
        { status: 400 }
      )
    }

    return NextResponse.json(
      createErrorResponse('REPORT_GENERATION_ERROR', 'Failed to generate financial report'),
      { status: 500 }
    )
  }
}