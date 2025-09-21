import { NextRequest, NextResponse } from 'next/server'
import PurchaseService from '@/services/purchase'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const purchase = PurchaseService.getById(params.id)
    
    if (!purchase) {
      return NextResponse.json(
        createErrorResponse('PURCHASE_NOT_FOUND', 'Purchase not found'),
        { status: 404 }
      )
    }

    return NextResponse.json(createSuccessResponse(purchase))
  } catch (error) {
    console.error('Error fetching purchase:', error)
    return NextResponse.json(
      createErrorResponse('FETCH_PURCHASE_ERROR', 'Failed to fetch purchase'),
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await PurchaseService.delete(params.id)
    return NextResponse.json(createSuccessResponse({ deleted: true }))
  } catch (error: any) {
    console.error('Error deleting purchase:', error)
    return NextResponse.json(
      createErrorResponse('DELETE_PURCHASE_ERROR', error.message || 'Failed to delete purchase'),
      { status: 400 }
    )
  }
}