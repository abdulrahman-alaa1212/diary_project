import { NextRequest, NextResponse } from 'next/server'
import ProductionService from '@/services/production'
import { CreateProductionRequest } from '@/types'
import { handleApiError } from '@/lib/error-handler'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const status = searchParams.get('status')
    const productId = searchParams.get('product_id')
    const dateFrom = searchParams.get('date_from')
    const dateTo = searchParams.get('date_to')
    const limit = parseInt(searchParams.get('limit') || '100')
    const offset = parseInt(searchParams.get('offset') || '0')

    if (!institutionId) {
      return NextResponse.json(
        { success: false, error: { code: 'MISSING_INSTITUTION_ID', message: 'Institution ID is required' } },
        { status: 400 }
      )
    }

    const result = ProductionService.getProductions(institutionId, {
      status: status || undefined,
      product_id: productId || undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      limit,
      offset
    })

    return NextResponse.json({
      success: true,
      data: result,
      timestamp: new Date().toISOString()
    })

  } catch (error) {
    return handleApiError(error, 'PRODUCTION_FETCH_FAILED')
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as CreateProductionRequest
    const actorId = request.headers.get('x-actor-id') || undefined

    // Validate required fields
    if (!body.institution_id || !body.product_id || !body.date || !body.inputs || !body.output_qty) {
      return NextResponse.json(
        { 
          success: false, 
          error: { 
            code: 'VALIDATION_ERROR', 
            message: 'Missing required fields: institution_id, product_id, date, inputs, output_qty' 
          } 
        },
        { status: 400 }
      )
    }

    if (!Array.isArray(body.inputs) || body.inputs.length === 0) {
      return NextResponse.json(
        { 
          success: false, 
          error: { 
            code: 'VALIDATION_ERROR', 
            message: 'Inputs must be a non-empty array' 
          } 
        },
        { status: 400 }
      )
    }

    if (body.output_qty <= 0) {
      return NextResponse.json(
        { 
          success: false, 
          error: { 
            code: 'VALIDATION_ERROR', 
            message: 'Output quantity must be greater than 0' 
          } 
        },
        { status: 400 }
      )
    }

    // Validate inputs
    for (const input of body.inputs) {
      if (!input.product_id || !input.qty || input.qty <= 0) {
        return NextResponse.json(
          { 
            success: false, 
            error: { 
              code: 'VALIDATION_ERROR', 
              message: 'Each input must have product_id and qty > 0' 
            } 
          },
          { status: 400 }
        )
      }
    }

    const production = await ProductionService.createProduction(body, actorId)

    return NextResponse.json({
      success: true,
      data: production,
      timestamp: new Date().toISOString()
    }, { status: 201 })

  } catch (error) {
    return handleApiError(error, 'PRODUCTION_CREATE_FAILED')
  }
}