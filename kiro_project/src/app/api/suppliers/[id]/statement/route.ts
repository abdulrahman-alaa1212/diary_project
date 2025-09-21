import { NextRequest, NextResponse } from 'next/server'
import SupplierService from '@/services/supplier'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { searchParams } = new URL(request.url)
    const from = searchParams.get('from')
    const to = searchParams.get('to')
    const format = searchParams.get('format') || 'json'

    let dateRange: { from: string; to: string } | undefined
    if (from && to) {
      dateRange = { from, to }
    }

    const statement = SupplierService.getStatement(params.id, dateRange)

    if (format === 'pdf') {
      // TODO: Generate PDF statement
      return NextResponse.json(
        createErrorResponse('NOT_IMPLEMENTED', 'PDF generation not yet implemented'),
        { status: 501 }
      )
    }

    return NextResponse.json(createSuccessResponse(statement))
  } catch (error) {
    console.error('Error generating supplier statement:', error)
    
    if (error instanceof Error && error.message === 'Supplier not found') {
      return NextResponse.json(
        createErrorResponse('SUPPLIER_NOT_FOUND', 'Supplier not found'),
        { status: 404 }
      )
    }

    return NextResponse.json(
      createErrorResponse('STATEMENT_ERROR', 'Failed to generate supplier statement'),
      { status: 500 }
    )
  }
}