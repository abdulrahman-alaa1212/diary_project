import { NextRequest, NextResponse } from 'next/server'
import ProductService from '@/services/product'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const category = searchParams.get('category')
    const unit = searchParams.get('unit')
    const search = searchParams.get('search')
    const withStock = searchParams.get('with_stock') === 'true'
    const lowStock = searchParams.get('low_stock') === 'true'
    const lowStockThreshold = parseInt(searchParams.get('low_stock_threshold') || '10')
    const minPrice = searchParams.get('min_price') ? parseFloat(searchParams.get('min_price')!) : undefined
    const maxPrice = searchParams.get('max_price') ? parseFloat(searchParams.get('max_price')!) : undefined
    const sortBy = searchParams.get('sort_by') as 'name' | 'category' | 'price' | 'stock' || 'name'
    const sortOrder = searchParams.get('sort_order') as 'asc' | 'desc' || 'asc'

    if (!institutionId) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Institution ID is required'),
        { status: 400 }
      )
    }

    let products

    if (lowStock) {
      products = ProductService.getLowStock(institutionId, lowStockThreshold)
    } else if (category || unit || search || withStock || minPrice !== undefined || maxPrice !== undefined || sortBy !== 'name' || sortOrder !== 'asc') {
      // Use advanced filtering
      products = ProductService.getFiltered(institutionId, {
        category,
        unit,
        search,
        hasStock: withStock,
        minPrice,
        maxPrice,
        sortBy,
        sortOrder
      })
    } else {
      // Default: get all products with stock info
      products = ProductService.getWithStock(institutionId)
    }

    return NextResponse.json(createSuccessResponse(products))
  } catch (error) {
    console.error('Error fetching products:', error)
    return NextResponse.json(
      createErrorResponse('FETCH_PRODUCTS_ERROR', 'Failed to fetch products'),
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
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

    const product = await ProductService.create(body)
    return NextResponse.json(createSuccessResponse(product), { status: 201 })
  } catch (error) {
    console.error('Error creating product:', error)
    return NextResponse.json(
      createErrorResponse('CREATE_PRODUCT_ERROR', 'Failed to create product'),
      { status: 500 }
    )
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const productId = searchParams.get('id')
    
    if (!productId) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Product ID is required'),
        { status: 400 }
      )
    }

    const body = await request.json()
    
    // Validate the product data
    const errors = ProductService.validate(body)
    if (errors.length > 0) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Validation failed', { errors }),
        { status: 400 }
      )
    }

    const product = await ProductService.update(productId, body)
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

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const productId = searchParams.get('id')
    
    if (!productId) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Product ID is required'),
        { status: 400 }
      )
    }

    await ProductService.delete(productId)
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