import { NextRequest, NextResponse } from 'next/server'
import ProductService from '@/services/product'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const product = ProductService.getById(params.id)
    
    if (!product) {
      return NextResponse.json(
        createErrorResponse('PRODUCT_NOT_FOUND', 'Product not found'),
        { status: 404 }
      )
    }

    return NextResponse.json(createSuccessResponse(product))
  } catch (error) {
    console.error('Error fetching product:', error)
    return NextResponse.json(
      createErrorResponse('FETCH_PRODUCT_ERROR', 'Failed to fetch product'),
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
    
    // Validate the product data
    const errors = ProductService.validate(body)
    if (errors.length > 0) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Validation failed', { errors }),
        { status: 400 }
      )
    }

    const product = await ProductService.update(params.id, body)
    return NextResponse.json(createSuccessResponse(product))
  } catch (error) {
    console.error('Error updating product:', error)
    if (error instanceof Error && error.message === 'Product not found') {
      return NextResponse.json(
        createErrorResponse('PRODUCT_NOT_FOUND', 'Product not found'),
        { status: 404 }
      )
    }
    return NextResponse.json(
      createErrorResponse('UPDATE_PRODUCT_ERROR', 'Failed to update product'),
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await ProductService.delete(params.id)
    return NextResponse.json(createSuccessResponse({ deleted: true }))
  } catch (error) {
    console.error('Error deleting product:', error)
    if (error instanceof Error) {
      if (error.message === 'Product not found') {
        return NextResponse.json(
          createErrorResponse('PRODUCT_NOT_FOUND', 'Product not found'),
          { status: 404 }
        )
      }
      if (error.message === 'Cannot delete product that is used in transactions') {
        return NextResponse.json(
          createErrorResponse('PRODUCT_IN_USE', 'Cannot delete product that is used in transactions'),
          { status: 409 }
        )
      }
    }
    return NextResponse.json(
      createErrorResponse('DELETE_PRODUCT_ERROR', 'Failed to delete product'),
      { status: 500 }
    )
  }
}