import { NextRequest, NextResponse } from 'next/server'
import SupplierService from '@/services/supplier'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supplier = SupplierService.getById(params.id)
    
    if (!supplier) {
      return NextResponse.json(
        createErrorResponse('SUPPLIER_NOT_FOUND', 'Supplier not found'),
        { status: 404 }
      )
    }

    return NextResponse.json(createSuccessResponse(supplier))
  } catch (error) {
    console.error('Error fetching supplier:', error)
    return NextResponse.json(
      createErrorResponse('FETCH_SUPPLIER_ERROR', 'Failed to fetch supplier'),
      { status: 500 }
    )
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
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

    const supplier = await SupplierService.update(params.id, body)

    return NextResponse.json(createSuccessResponse(supplier))
  } catch (error) {
    console.error('Error updating supplier:', error)
    
    if (error instanceof Error && error.message === 'Supplier not found') {
      return NextResponse.json(
        createErrorResponse('SUPPLIER_NOT_FOUND', 'Supplier not found'),
        { status: 404 }
      )
    }

    return NextResponse.json(
      createErrorResponse('UPDATE_SUPPLIER_ERROR', 'Failed to update supplier'),
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await SupplierService.delete(params.id)

    return NextResponse.json(createSuccessResponse({ deleted: true }))
  } catch (error) {
    console.error('Error deleting supplier:', error)
    
    if (error instanceof Error) {
      if (error.message === 'Supplier not found') {
        return NextResponse.json(
          createErrorResponse('SUPPLIER_NOT_FOUND', 'Supplier not found'),
          { status: 404 }
        )
      }
      
      if (error.message === 'Cannot delete supplier with associated purchases') {
        return NextResponse.json(
          createErrorResponse('SUPPLIER_HAS_PURCHASES', 'Cannot delete supplier with associated purchases'),
          { status: 400 }
        )
      }
    }

    return NextResponse.json(
      createErrorResponse('DELETE_SUPPLIER_ERROR', 'Failed to delete supplier'),
      { status: 500 }
    )
  }
}