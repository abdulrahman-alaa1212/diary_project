import { NextRequest, NextResponse } from 'next/server'
import ProductionService from '@/services/production'
import { ProductionInput } from '@/types'
import { handleApiError } from '@/lib/error-handler'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { institution_id, inputs } = body as {
      institution_id: string
      inputs: ProductionInput[]
    }

    if (!institution_id || !inputs || !Array.isArray(inputs)) {
      return NextResponse.json(
        { 
          success: false, 
          error: { 
            code: 'VALIDATION_ERROR', 
            message: 'Missing required fields: institution_id, inputs' 
          } 
        },
        { status: 400 }
      )
    }

    const validation = ProductionService.validateInputs(institution_id, inputs)

    return NextResponse.json({
      success: true,
      data: validation,
      timestamp: new Date().toISOString()
    })

  } catch (error) {
    return handleApiError(error, 'PRODUCTION_VALIDATION_FAILED')
  }
}