import { NextRequest, NextResponse } from 'next/server'
import ProductService from '@/services/product'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')

    if (!institutionId) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Institution ID is required'),
        { status: 400 }
      )
    }

    const categories = ProductService.getCategories(institutionId)
    const units = ProductService.getUnits(institutionId)

    // Also provide the available category options from the schema
    const availableCategories = [
      'raw_milk',
      'cream', 
      'butter',
      'cheese',
      'byproduct',
      'input',
      'sorted'
    ]

    return NextResponse.json(createSuccessResponse({
      categories,
      units,
      availableCategories
    }))
  } catch (error) {
    console.error('Error fetching product metadata:', error)
    return NextResponse.json(
      createErrorResponse('FETCH_METADATA_ERROR', 'Failed to fetch product metadata'),
      { status: 500 }
    )
  }
}