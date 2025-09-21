import { NextRequest, NextResponse } from 'next/server'
import ProductionService from '@/services/production'
import { handleApiError } from '@/lib/error-handler'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const production = ProductionService.getProductionById(params.id)

    if (!production) {
      return NextResponse.json(
        { success: false, error: { code: 'PRODUCTION_NOT_FOUND', message: 'Production not found' } },
        { status: 404 }
      )
    }

    return NextResponse.json({
      success: true,
      data: production,
      timestamp: new Date().toISOString()
    })

  } catch (error) {
    return handleApiError(error, 'PRODUCTION_FETCH_FAILED')
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { searchParams } = new URL(request.url)
    const reason = searchParams.get('reason') || 'Manual cancellation'
    const actorId = request.headers.get('x-actor-id') || undefined

    const production = await ProductionService.cancelProduction(params.id, reason, actorId)

    return NextResponse.json({
      success: true,
      data: production,
      timestamp: new Date().toISOString()
    })

  } catch (error) {
    return handleApiError(error, 'PRODUCTION_CANCEL_FAILED')
  }
}