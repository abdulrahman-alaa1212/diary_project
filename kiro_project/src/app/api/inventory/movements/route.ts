import { NextRequest, NextResponse } from 'next/server'
import InventoryService from '@/services/inventory'
import { createErrorResponse, createSuccessResponse } from '@/lib/utils'

// GET /api/inventory/movements - Get inventory movements with filtering
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const productId = searchParams.get('product_id')
    const movementType = searchParams.get('movement_type') as 'in' | 'out' | undefined
    const relatedType = searchParams.get('related_type')
    const dateFrom = searchParams.get('date_from')
    const dateTo = searchParams.get('date_to')
    const limit = parseInt(searchParams.get('limit') || '100')
    const offset = parseInt(searchParams.get('offset') || '0')

    if (!institutionId) {
      return NextResponse.json(
        createErrorResponse('MISSING_INSTITUTION_ID', 'Institution ID is required'),
        { status: 400 }
      )
    }

    const result = InventoryService.getMovementsWithFilters(institutionId, {
      product_id: productId || undefined,
      movement_type: movementType,
      related_type: relatedType || undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      limit,
      offset
    })

    return NextResponse.json(createSuccessResponse({
      movements: result.movements,
      pagination: {
        total: result.total,
        limit,
        offset,
        hasMore: offset + limit < result.total
      }
    }))
  } catch (error: any) {
    console.error('Error fetching inventory movements:', error)
    return NextResponse.json(
      createErrorResponse('MOVEMENTS_FETCH_FAILED', error.message),
      { status: 500 }
    )
  }
}

// POST /api/inventory/movements - Record inventory movement
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const {
      institution_id,
      batch_id,
      product_id,
      movement_type,
      qty,
      unit,
      related_type,
      related_id,
      actor_id,
      metadata
    } = body

    if (!institution_id || !product_id || !movement_type || !qty || !unit) {
      return NextResponse.json(
        createErrorResponse('MISSING_REQUIRED_FIELDS', 'Institution ID, product ID, movement type, quantity, and unit are required'),
        { status: 400 }
      )
    }

    if (!['in', 'out'].includes(movement_type)) {
      return NextResponse.json(
        createErrorResponse('INVALID_MOVEMENT_TYPE', 'Movement type must be "in" or "out"'),
        { status: 400 }
      )
    }

    const movement = await InventoryService.recordMovement(
      institution_id,
      batch_id,
      product_id,
      movement_type,
      qty,
      unit,
      related_type,
      related_id,
      actor_id,
      metadata
    )

    return NextResponse.json(createSuccessResponse(movement), { status: 201 })
  } catch (error: any) {
    console.error('Error recording inventory movement:', error)
    return NextResponse.json(
      createErrorResponse('MOVEMENT_RECORD_FAILED', error.message),
      { status: 500 }
    )
  }
}