import { NextRequest, NextResponse } from 'next/server'
import { financialService } from '@/services/financial'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const fromDate = searchParams.get('from_date')
    const toDate = searchParams.get('to_date')

    if (!institutionId) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Institution ID is required'),
        { status: 400 }
      )
    }

    if (!fromDate || !toDate) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Date range (from_date and to_date) is required'),
        { status: 400 }
      )
    }

    const summary = await financialService.getFinancialSummary(institutionId, {
      from: fromDate,
      to: toDate
    })

    return NextResponse.json(createSuccessResponse(summary))
  } catch (error) {
    console.error('Error fetching financial summary:', error)
    return NextResponse.json(
      createErrorResponse('FETCH_SUMMARY_ERROR', 'Failed to fetch financial summary'),
      { status: 500 }
    )
  }
}