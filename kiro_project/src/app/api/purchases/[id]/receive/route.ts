import { NextRequest, NextResponse } from 'next/server'
import PurchaseService from '@/services/purchase'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await PurchaseService.markReceived(params.id)
    
    const updatedPurchase = PurchaseService.getById(params.id)
    return NextResponse.json(createSuccessResponse(updatedPurchase))
  } catch (error: any) {
    console.error('Error marking purchase as received:', error)
    return NextResponse.json(
      createErrorResponse('MARK_RECEIVED_ERROR', error.message || 'Failed to mark purchase as received'),
      { status: 400 }
    )
  }
}