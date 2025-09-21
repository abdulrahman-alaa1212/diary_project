import { NextRequest, NextResponse } from 'next/server'
import { salesService } from '@/services/sales'
import { handleApiError } from '@/lib/error-handler'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const balance = await salesService.getCustomerBalance(params.id)
    
    return NextResponse.json({
      success: true,
      data: { balance },
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    return handleApiError(error)
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await request.json()
    const { amount } = body

    if (typeof amount !== 'number') {
      return NextResponse.json(
        { 
          success: false, 
          error: { 
            code: 'VALIDATION_ERROR', 
            message: 'Amount must be a number' 
          } 
        },
        { status: 400 }
      )
    }

    await salesService.updateCustomerBalance(params.id, amount)
    
    return NextResponse.json({
      success: true,
      data: { message: 'Balance updated successfully' },
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    return handleApiError(error)
  }
}