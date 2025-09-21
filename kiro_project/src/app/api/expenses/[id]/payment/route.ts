import { NextRequest, NextResponse } from 'next/server'
import { financialService } from '@/services/financial'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await request.json()
    const expenseId = params.id

    if (!expenseId) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Expense ID is required'),
        { status: 400 }
      )
    }

    if (!body.amount || body.amount <= 0) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Payment amount must be greater than 0'),
        { status: 400 }
      )
    }

    await financialService.recordExpensePayment(expenseId, parseFloat(body.amount))

    return NextResponse.json(createSuccessResponse({ 
      message: 'Payment recorded successfully',
      payment_amount: parseFloat(body.amount)
    }))
  } catch (error) {
    console.error('Error recording expense payment:', error)
    
    if (error instanceof Error) {
      if (error.message === 'Expense not found') {
        return NextResponse.json(
          createErrorResponse('EXPENSE_NOT_FOUND', 'Expense not found'),
          { status: 404 }
        )
      }
      
      if (error.message === 'Payment amount exceeds expense total') {
        return NextResponse.json(
          createErrorResponse('PAYMENT_EXCEEDS_TOTAL', 'Payment amount exceeds expense total'),
          { status: 400 }
        )
      }
    }

    return NextResponse.json(
      createErrorResponse('RECORD_PAYMENT_ERROR', 'Failed to record payment'),
      { status: 500 }
    )
  }
}