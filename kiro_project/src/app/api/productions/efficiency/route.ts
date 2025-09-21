import { NextRequest, NextResponse } from 'next/server'
import ProductionService from '@/services/production'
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

    const efficiency = ProductionService.getProductionEfficiency(
      institutionId,
      dateFrom || undefined,
      dateTo || undefined
    )

    return NextResponse.json({
      success: true,
      data: efficiency,
      timestamp: new Date().toISOString()
    })

  } catch (error) {
    return handleApiError(error, 'PRODUCTION_EFFICIENCY_FAILED')
  }
}