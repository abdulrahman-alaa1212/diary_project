import { NextRequest, NextResponse } from 'next/server'
import SupplierService from '@/services/supplier'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const balanceDetails = SupplierService.getBalanceDetails(params.id)

    return NextResponse.json(createSuccessResponse(balanceDetails))
  } catch (error) {
    console.error('Error fetching supplier balance:', error)
    
    if (error instanceof Error && error.message === 'Supplier not found') {
      return NextResponse.json(
        createErrorResponse('SUPPLIER_NOT_FOUND', 'Supplier not found'),
        { status: 404 }
      )
    }

    return NextResponse.json(
      createErrorResponse('FETCH_BALANCE_ERROR', 'Failed to fetch supplier balance'),
      { status: 500 }
    )
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const actualBalance = await SupplierService.recalculateBalance(params.id)

    return NextResponse.json(createSuccessResponse({ 
      balance: actualBalance,
      recalculated: true 
    }))
  } catch (error) {
    console.error('Error recalculating supplier balance:', error)
    
    if (error instanceof Error && error.message === 'Supplier not found') {
      return NextResponse.json(
        createErrorResponse('SUPPLIER_NOT_FOUND', 'Supplier not found'),
        { status: 404 }
      )
    }

    return NextResponse.json(
      createErrorResponse('RECALCULATE_BALANCE_ERROR', 'Failed to recalculate supplier balance'),
      { status: 500 }
    )
  }
}