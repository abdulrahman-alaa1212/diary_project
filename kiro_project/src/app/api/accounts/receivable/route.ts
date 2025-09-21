import { NextRequest, NextResponse } from 'next/server'
import { financialService } from '@/services/financial'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const overdueOnly = searchParams.get('overdue_only') === 'true'

    if (!institutionId) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Institution ID is required'),
        { status: 400 }
      )
    }

    const receivables = overdueOnly 
      ? await financialService.getOverdueReceivables(institutionId)
      : await financialService.getAccountsReceivable(institutionId)

    return NextResponse.json(createSuccessResponse(receivables))
  } catch (error) {
    console.error('Error fetching accounts receivable:', error)
    return NextResponse.json(
      createErrorResponse('FETCH_RECEIVABLES_ERROR', 'Failed to fetch accounts receivable'),
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    
    // Validate required fields
    if (!body.institution_id || !body.debtor || body.amount === undefined) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Missing required fields: institution_id, debtor, amount'),
        { status: 400 }
      )
    }

    if (body.amount <= 0) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Amount must be greater than 0'),
        { status: 400 }
      )
    }

    const receivable = await financialService.createAccountsReceivable({
      institution_id: body.institution_id,
      ref_id: body.ref_id,
      debtor: body.debtor,
      amount: parseFloat(body.amount),
      due_date: body.due_date
    })

    return NextResponse.json(createSuccessResponse(receivable), { status: 201 })
  } catch (error) {
    console.error('Error creating accounts receivable:', error)
    return NextResponse.json(
      createErrorResponse('CREATE_RECEIVABLE_ERROR', 'Failed to create accounts receivable'),
      { status: 500 }
    )
  }
}