import { NextRequest, NextResponse } from 'next/server'
import { salesService } from '@/services/sales'
import { CreateCustomerRequest } from '@/types'
import { handleApiError } from '@/lib/error-handler'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')

    if (!institutionId) {
      return NextResponse.json(
        { success: false, error: { code: 'MISSING_INSTITUTION_ID', message: 'Institution ID is required' } },
        { status: 400 }
      )
    }

    const customers = await salesService.getCustomers(institutionId)
    
    return NextResponse.json({
      success: true,
      data: customers,
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    return handleApiError(error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const customerData: CreateCustomerRequest = body

    // Validate required fields
    if (!customerData.institution_id || !customerData.name) {
      return NextResponse.json(
        { 
          success: false, 
          error: { 
            code: 'VALIDATION_ERROR', 
            message: 'Institution ID and name are required' 
          } 
        },
        { status: 400 }
      )
    }

    const customer = await salesService.createCustomer(customerData)
    
    return NextResponse.json({
      success: true,
      data: customer,
      timestamp: new Date().toISOString()
    }, { status: 201 })
  } catch (error) {
    return handleApiError(error)
  }
}