import { NextRequest, NextResponse } from 'next/server'
import InventoryService from '@/services/inventory'
import { createErrorResponse, createSuccessResponse } from '@/lib/utils'

// POST /api/inventory/consume - Consume inventory using FIFO/FEFO
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const {
      institution_id,
      product_id,
      required_qty,
      related_type,
      related_id,
      method = 'FIFO',
      actor_id
    } = body

    if (!institution_id || !product_id || !required_qty || !related_type || !related_id) {
      return NextResponse.json(
        createErrorResponse('MISSING_REQUIRED_FIELDS', 'Institution ID, product ID, required quantity, related type, and related ID are required'),
        { status: 400 }
      )
    }

    if (!['FIFO', 'FEFO'].includes(method)) {
      return NextResponse.json(
        createErrorResponse('INVALID_METHOD', 'Method must be "FIFO" or "FEFO"'),
        { status: 400 }
      )
    }

    if (required_qty <= 0) {
      return NextResponse.json(
        createErrorResponse('INVALID_QUANTITY', 'Required quantity must be greater than 0'),
        { status: 400 }
      )
    }

    const result = await InventoryService.consumeInventory(
      institution_id,
      product_id,
      required_qty,
      related_type,
      related_id,
      method,
      actor_id
    )

    return NextResponse.json(createSuccessResponse(result))
  } catch (error: any) {
    console.error('Error consuming inventory:', error)
    return NextResponse.json(
      createErrorResponse('INVENTORY_CONSUME_FAILED', error.message),
      { status: 500 }
    )
  }
}