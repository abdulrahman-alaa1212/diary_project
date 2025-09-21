import { NextRequest, NextResponse } from 'next/server'
import { financialService } from '@/services/financial'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'

export async function PUT(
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

    // Validate update data
    if (body.amount !== undefined && body.amount <= 0) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Amount must be greater than 0'),
        { status: 400 }
      )
    }

    if (body.paid !== undefined && body.amount !== undefined && body.paid > body.amount) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Paid amount cannot exceed total amount'),
        { status: 400 }
      )
    }

    const updatedExpense = await financialService.updateExpense(expenseId, body)

    return NextResponse.json(createSuccessResponse(updatedExpense))
  } catch (error) {
    console.error('Error updating expense:', error)
    
    if (error instanceof Error && error.message === 'Expense not found') {
      return NextResponse.json(
        createErrorResponse('EXPENSE_NOT_FOUND', 'Expense not found'),
        { status: 404 }
      )
    }

    return NextResponse.json(
      createErrorResponse('UPDATE_EXPENSE_ERROR', 'Failed to update expense'),
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const expenseId = params.id

    if (!expenseId) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Expense ID is required'),
        { status: 400 }
      )
    }

    await financialService.deleteExpense(expenseId)

    return NextResponse.json(createSuccessResponse({ deleted: true }))
  } catch (error) {
    console.error('Error deleting expense:', error)
    
    if (error instanceof Error && error.message === 'Expense not found') {
      return NextResponse.json(
        createErrorResponse('EXPENSE_NOT_FOUND', 'Expense not found'),
        { status: 404 }
      )
    }

    return NextResponse.json(
      createErrorResponse('DELETE_EXPENSE_ERROR', 'Failed to delete expense'),
      { status: 500 }
    )
  }
}