import { NextRequest, NextResponse } from 'next/server'
import { financialService } from '@/services/financial'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const asOfDate = searchParams.get('as_of_date') || new Date().toISOString().split('T')[0]

    if (!institutionId) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Institution ID is required'),
        { status: 400 }
      )
    }

    const balanceSheet = await financialService.generateBalanceSheet(institutionId, asOfDate)

    return NextResponse.json(createSuccessResponse(balanceSheet))
  } catch (error) {
    console.error('Error generating balance sheet:', error)
    return NextResponse.json(
      createErrorResponse('BALANCE_SHEET_ERROR', 'Failed to generate balance sheet'),
      { status: 500 }
    )
  }
}