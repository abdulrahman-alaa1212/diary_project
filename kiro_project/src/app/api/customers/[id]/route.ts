import { NextRequest, NextResponse } from 'next/server'
import { salesService } from '@/services/sales'
import { CreateCustomerRequest } from '@/types'
import { handleApiError } from '@/lib/error-handler'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const customer = await salesService.getCustomer(params.id)
    
    if (!customer) {
      return NextResponse.json(
        { success: false, error: { code: 'CUSTOMER_NOT_FOUND', message: 'Customer not found' } },
        { status: 404 }
      )
    }
    
    return NextResponse.json({
      success: true,
      data: customer,
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    return handleApiError(error)
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await request.json()
    const updates: Partial<CreateCustomerRequest> = body

    const customer = await salesService.updateCustomer(params.id, updates)
    
    return NextResponse.json({
      success: true,
      data: customer,
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    return handleApiError(error)
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await salesService.deleteCustomer(params.id)
    
    return NextResponse.json({
      success: true,
      data: { message: 'Customer deleted successfully' },
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    return handleApiError(error)
  }
}