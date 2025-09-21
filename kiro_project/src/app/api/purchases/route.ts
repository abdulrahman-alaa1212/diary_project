import { NextRequest, NextResponse } from 'next/server'
import PurchaseService from '@/services/purchase'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const limit = parseInt(searchParams.get('limit') || '50')
    const offset = parseInt(searchParams.get('offset') || '0')
    
    // Filter parameters
    const supplierId = searchParams.get('supplier_id')
    const status = searchParams.get('status')
    const dateFrom = searchParams.get('date_from')
    const dateTo = searchParams.get('date_to')
    const search = searchParams.get('search')

    if (!institutionId) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Institution ID is required'),
        { status: 400 }
      )
    }

    const filters = {
      supplier_id: supplierId || undefined,
      status: status || undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      search: search || undefined
    }

    const purchases = PurchaseService.getByInstitution(institutionId, limit, offset, filters)
    return NextResponse.json(createSuccessResponse(purchases))
  } catch (error) {
    console.error('Error fetching purchases:', error)
    return NextResponse.json(
      createErrorResponse('FETCH_PURCHASES_ERROR', 'Failed to fetch purchases'),
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    
    // Validate the purchase data
    const validationErrors = PurchaseService.validate(body)
    if (validationErrors.length > 0) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Validation failed', { errors: validationErrors }),
        { status: 400 }
      )
    }

    const purchase = await PurchaseService.create(body)
    return NextResponse.json(createSuccessResponse(purchase), { status: 201 })
  } catch (error: any) {
    console.error('Error creating purchase:', error)
    return NextResponse.json(
      createErrorResponse('CREATE_PURCHASE_ERROR', error.message || 'Failed to create purchase'),
      { status: 500 }
    )
  }
}