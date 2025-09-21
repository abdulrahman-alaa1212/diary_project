import { NextRequest, NextResponse } from 'next/server'
import InventoryService from '@/services/inventory'
import { createErrorResponse, createSuccessResponse } from '@/lib/utils'

// GET /api/inventory/batches - Get inventory batches for a product
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const productId = searchParams.get('product_id')

    if (!institutionId || !productId) {
      return NextResponse.json(
        createErrorResponse('MISSING_REQUIRED_PARAMS', 'Institution ID and Product ID are required'),
        { status: 400 }
      )
    }

    const stock = InventoryService.getAvailableStock(institutionId, productId)
    return NextResponse.json(createSuccessResponse(stock))
  } catch (error: any) {
    console.error('Error fetching inventory batches:', error)
    return NextResponse.json(
      createErrorResponse('BATCHES_FETCH_FAILED', error.message),
      { status: 500 }
    )
  }
}