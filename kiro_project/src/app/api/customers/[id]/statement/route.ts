import { NextRequest, NextResponse } from 'next/server'
import { salesService } from '@/services/sales'
import { handleApiError } from '@/lib/error-handler'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const statement = await salesService.generateCustomerStatement(params.id)
    
    return NextResponse.json({
      success: true,
      data: statement,
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    return handleApiError(error)
  }
}