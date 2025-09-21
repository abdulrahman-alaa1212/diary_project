import { NextRequest, NextResponse } from 'next/server'
import { financialService } from '@/services/financial'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'
import { CreateExpenseRequest } from '@/types'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const fromDate = searchParams.get('from_date')
    const toDate = searchParams.get('to_date')

    if (!institutionId) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Institution ID is required'),
        { status: 400 }
      )
    }

    const dateRange = fromDate && toDate ? { from: fromDate, to: toDate } : undefined
    const expenses = await financialService.getExpenses(institutionId, dateRange)

    return NextResponse.json(createSuccessResponse(expenses))
  } catch (error) {
    console.error('Error fetching expenses:', error)
    return NextResponse.json(
      createErrorResponse('FETCH_EXPENSES_ERROR', 'Failed to fetch expenses'),
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    
    // Validate required fields
    if (!body.institution_id || !body.date || !body.category || body.amount === undefined) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Missing required fields: institution_id, date, category, amount'),
        { status: 400 }
      )
    }

    if (body.amount <= 0) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Amount must be greater than 0'),
        { status: 400 }
      )
    }

    if (body.paid && body.paid > body.amount) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Paid amount cannot exceed total amount'),
        { status: 400 }
      )
    }

    const expenseData: CreateExpenseRequest = {
      institution_id: body.institution_id,
      date: body.date,
      category: body.category,
      description: body.description,
      amount: parseFloat(body.amount),
      paid: body.paid ? parseFloat(body.paid) : 0,
      receipt_image: body.receipt_image
    }

    const expense = await financialService.createExpense(expenseData)

    return NextResponse.json(createSuccessResponse(expense), { status: 201 })
  } catch (error) {
    console.error('Error creating expense:', error)
    return NextResponse.json(
      createErrorResponse('CREATE_EXPENSE_ERROR', 'Failed to create expense'),
      { status: 500 }
    )
  }
}