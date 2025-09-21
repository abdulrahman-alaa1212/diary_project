import { NextRequest, NextResponse } from 'next/server'
import SupplierService from '@/services/supplier'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const search = searchParams.get('search')
    const withBalances = searchParams.get('with_balances') === 'true'

    if (!institutionId) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Institution ID is required'),
        { status: 400 }
      )
    }

    let suppliers
    if (withBalances) {
      suppliers = SupplierService.getSuppliersWithBalances(institutionId)
    } else if (search) {
      suppliers = SupplierService.search(institutionId, search)
    } else {
      suppliers = SupplierService.getByInstitution(institutionId)
    }

    return NextResponse.json(createSuccessResponse(suppliers))
  } catch (error) {
    console.error('Error fetching suppliers:', error)
    return NextResponse.json(
      createErrorResponse('FETCH_SUPPLIERS_ERROR', 'Failed to fetch suppliers'),
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    
    // Validate input data
    const validationErrors = SupplierService.validate(body)
    if (validationErrors.length > 0) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', validationErrors.join(', ')),
        { status: 400 }
      )
    }

    const supplier = await SupplierService.create(body)

    return NextResponse.json(createSuccessResponse(supplier), { status: 201 })
  } catch (error) {
    console.error('Error creating supplier:', error)
    return NextResponse.json(
      createErrorResponse('CREATE_SUPPLIER_ERROR', 'Failed to create supplier'),
      { status: 500 }
    )
  }
}