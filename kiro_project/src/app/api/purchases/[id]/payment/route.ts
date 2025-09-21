import { NextRequest, NextResponse } from 'next/server'
import PurchaseService from '@/services/purchase'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await request.json()
    
    if (!body.amount || body.amount <= 0) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Payment amount must be greater than 0'),
        { status: 400 }
      )
    }

    await PurchaseService.recordPayment(params.id, body.amount)
    
    const updatedPurchase = PurchaseService.getById(params.id)
    return NextResponse.json(createSuccessResponse(updatedPurchase))
  } catch (error: any) {
    console.error('Error recording payment:', error)
    return NextResponse.json(
      createErrorResponse('RECORD_PAYMENT_ERROR', error.message || 'Failed to record payment'),
      { status: 400 }
    )
  }
}