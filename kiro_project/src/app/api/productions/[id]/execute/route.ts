import { NextRequest, NextResponse } from 'next/server'
import ProductionService from '@/services/production'
import { handleApiError } from '@/lib/error-handler'

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const actorId = request.headers.get('x-actor-id') || undefined

    const production = await ProductionService.executeProduction(params.id, actorId)

    return NextResponse.json({
      success: true,
      data: production,
      message: 'Production executed successfully',
      timestamp: new Date().toISOString()
    })

  } catch (error) {
    return handleApiError(error, 'PRODUCTION_EXECUTE_FAILED')
  }
}