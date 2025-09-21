import { NextRequest, NextResponse } from 'next/server'
import InventoryService from '@/services/inventory'
import { createErrorResponse, createSuccessResponse } from '@/lib/utils'

// POST /api/inventory/validate - Validate inventory availability
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { institution_id, requirements } = body

    if (!institution_id || !requirements || !Array.isArray(requirements)) {
      return NextResponse.json(
        createErrorResponse('MISSING_REQUIRED_FIELDS', 'Institution ID and requirements array are required'),
        { status: 400 }
      )
    }

    // Validate requirements format
    for (const req of requirements) {
      if (!req.product_id || !req.qty || req.qty <= 0) {
        return NextResponse.json(
          createErrorResponse('INVALID_REQUIREMENT', 'Each requirement must have product_id and positive qty'),
          { status: 400 }
        )
      }
    }

    const validation = InventoryService.validateInventoryAvailability(institution_id, requirements)
    return NextResponse.json(createSuccessResponse(validation))
  } catch (error: any) {
    console.error('Error validating inventory:', error)
    return NextResponse.json(
      createErrorResponse('INVENTORY_VALIDATION_FAILED', error.message),
      { status: 500 }
    )
  }
}