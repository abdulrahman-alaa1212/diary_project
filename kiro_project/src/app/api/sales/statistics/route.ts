import { NextRequest, NextResponse } from 'next/server'
import { salesService } from '@/services/sales'
import { handleApiError } from '@/lib/error-handler'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const dateFrom = searchParams.get('date_from')
    const dateTo = searchParams.get('date_to')

    if (!institutionId) {
      return NextResponse.json(
        { success: false, error: { code: 'MISSING_INSTITUTION_ID', message: 'Institution ID is required' } },
        { status: 400 }
      )
    }

    const statistics = await salesService.getSalesStatistics(
      institutionId,
      dateFrom || undefined,
      dateTo || undefined
    )
    
    return NextResponse.json({
      success: true,
      data: statistics,
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    return handleApiError(error)
  }
}