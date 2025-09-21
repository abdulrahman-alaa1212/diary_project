import { NextRequest, NextResponse } from 'next/server'
import PurchaseService from '@/services/purchase'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const from = searchParams.get('from')
    const to = searchParams.get('to')

    if (!institutionId) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Institution ID is required'),
        { status: 400 }
      )
    }

    const dateRange = from && to ? { from, to } : undefined
    const statistics = PurchaseService.getStatistics(institutionId, dateRange)

    return NextResponse.json(createSuccessResponse(statistics))
  } catch (error) {
    console.error('Error fetching purchase statistics:', error)
    return NextResponse.json(
      createErrorResponse('FETCH_STATISTICS_ERROR', 'Failed to fetch purchase statistics'),
      { status: 500 }
    )
  }
}