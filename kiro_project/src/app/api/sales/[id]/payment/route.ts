import { NextRequest, NextResponse } from 'next/server'
import { salesService } from '@/services/sales'
import { handleApiError } from '@/lib/error-handler'

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await request.json()
    const { amount } = body

    if (!amount || amount <= 0) {
      return NextResponse.json(
        { 
          success: false, 
          error: { 
            code: 'VALIDATION_ERROR', 
            message: 'Payment amount must be positive' 
          } 
        },
        { status: 400 }
      )
    }

    const sale = await salesService.recordPayment(params.id, amount)
    
    return NextResponse.json({
      success: true,
      data: sale,
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    return handleApiError(error)
  }
}