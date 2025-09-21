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

    const payables = overdueOnly 
      ? await financialService.getOverduePayables(institutionId)
      : await financialService.getAccountsPayable(institutionId)

    return NextResponse.json(createSuccessResponse(payables))
  } catch (error) {
    console.error('Error fetching accounts payable:', error)
    return NextResponse.json(
      createErrorResponse('FETCH_PAYABLES_ERROR', 'Failed to fetch accounts payable'),
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    
    // Validate required fields
    if (!body.institution_id || !body.creditor || body.amount === undefined) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Missing required fields: institution_id, creditor, amount'),
        { status: 400 }
      )
    }

    if (body.amount <= 0) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Amount must be greater than 0'),
        { status: 400 }
      )
    }

    const payable = await financialService.createAccountsPayable({
      institution_id: body.institution_id,
      ref_id: body.ref_id,
      creditor: body.creditor,
      amount: parseFloat(body.amount),
      due_date: body.due_date
    })

    return NextResponse.json(createSuccessResponse(payable), { status: 201 })
  } catch (error) {
    console.error('Error creating accounts payable:', error)
    return NextResponse.json(
      createErrorResponse('CREATE_PAYABLE_ERROR', 'Failed to create accounts payable'),
      { status: 500 }
    )
  }
}