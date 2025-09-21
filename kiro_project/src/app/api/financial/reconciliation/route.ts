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

    const reconciliation = await financialService.reconcileAccounts(institutionId, {
      from: fromDate,
      to: toDate
    })

    return NextResponse.json(createSuccessResponse(reconciliation))
  } catch (error) {
    console.error('Error performing reconciliation:', error)
    return NextResponse.json(
      createErrorResponse('RECONCILIATION_ERROR', 'Failed to perform account reconciliation'),
      { status: 500 }
    )
  }
}