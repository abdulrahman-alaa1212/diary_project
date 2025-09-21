import { NextRequest, NextResponse } from 'next/server'
import InventoryService from '@/services/inventory'
import { createErrorResponse, createSuccessResponse } from '@/lib/utils'

// GET /api/inventory - Get stock levels for an institution
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const productId = searchParams.get('product_id')

    if (!institutionId) {
      return NextResponse.json(
        createErrorResponse('MISSING_INSTITUTION_ID', 'Institution ID is required'),
        { status: 400 }
      )
    }

    if (productId) {
      // Get detailed stock analysis for specific product
      const analysis = InventoryService.getStockAnalysis(institutionId, productId)
      return NextResponse.json(createSuccessResponse(analysis))
    } else {
      // Get stock levels for all products
      const stockLevels = InventoryService.getStockLevels(institutionId)
      return NextResponse.json(createSuccessResponse(stockLevels))
    }
  } catch (error: any) {
    console.error('Error fetching inventory:', error)
    return NextResponse.json(
      createErrorResponse('INVENTORY_FETCH_FAILED', error.message),
      { status: 500 }
    )
  }
}

// POST /api/inventory - Create inventory batch or adjustment
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { 
      type, 
      institution_id, 
      product_id, 
      qty, 
      unit, 
      received_date, 
      source_type, 
      source_id, 
      cost_per_unit, 
      expiry_date,
      adjustment_reason,
      actor_id 
    } = body

    if (!institution_id || !product_id) {
      return NextResponse.json(
        createErrorResponse('MISSING_REQUIRED_FIELDS', 'Institution ID and Product ID are required'),
        { status: 400 }
      )
    }

    if (type === 'adjustment') {
      // Handle inventory adjustment
      if (!adjustment_reason) {
        return NextResponse.json(
          createErrorResponse('MISSING_ADJUSTMENT_REASON', 'Adjustment reason is required'),
          { status: 400 }
        )
      }

      await InventoryService.adjustInventory(
        institution_id,
        product_id,
        qty,
        adjustment_reason,
        actor_id
      )

      return NextResponse.json(createSuccessResponse({ 
        message: 'Inventory adjusted successfully',
        adjustment: { product_id, qty, reason: adjustment_reason }
      }))
    } else {
      // Handle batch creation
      if (!qty || !unit || !received_date || !source_type || !cost_per_unit) {
        return NextResponse.json(
          createErrorResponse('MISSING_BATCH_FIELDS', 'Quantity, unit, received date, source type, and cost per unit are required'),
          { status: 400 }
        )
      }

      const batch = await InventoryService.createBatch(
        institution_id,
        product_id,
        qty,
        unit,
        received_date,
        source_type,
        source_id,
        cost_per_unit,
        expiry_date,
        actor_id
      )

      return NextResponse.json(createSuccessResponse(batch), { status: 201 })
    }
  } catch (error: any) {
    console.error('Error creating inventory:', error)
    return NextResponse.json(
      createErrorResponse('INVENTORY_CREATE_FAILED', error.message),
      { status: 500 }
    )
  }
}