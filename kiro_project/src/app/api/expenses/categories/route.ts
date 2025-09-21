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

    const dateRange = fromDate && toDate ? { from: fromDate, to: toDate } : undefined
    const categories = await financialService.getExpensesByCategory(institutionId, dateRange)

    return NextResponse.json(createSuccessResponse(categories))
  } catch (error) {
    console.error('Error fetching expense categories:', error)
    return NextResponse.json(
      createErrorResponse('FETCH_CATEGORIES_ERROR', 'Failed to fetch expense categories'),
      { status: 500 }
    )
  }
}