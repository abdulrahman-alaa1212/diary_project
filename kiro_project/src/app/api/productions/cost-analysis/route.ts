import { NextRequest, NextResponse } from 'next/server'
import ProductionService from '@/services/production'
import { handleApiError } from '@/lib/error-handler'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const productionId = searchParams.get('production_id')

    if (!institutionId) {
      return NextResponse.json(
        { success: false, error: { code: 'MISSING_INSTITUTION_ID', message: 'Institution ID is required' } },
        { status: 400 }
      )
    }

    const analysis = ProductionService.getProductionCostAnalysis(
      institutionId,
      productionId || undefined
    )

    return NextResponse.json({
      success: true,
      data: analysis,
      timestamp: new Date().toISOString()
    })

  } catch (error) {
    return handleApiError(error, 'PRODUCTION_COST_ANALYSIS_FAILED')
  }
}