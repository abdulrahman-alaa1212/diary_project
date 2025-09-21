import { NextRequest, NextResponse } from 'next/server'
import { salesService } from '@/services/sales'
import { handleApiError } from '@/lib/error-handler'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const sale = await salesService.getSale(params.id)
    
    if (!sale) {
      return NextResponse.json(
        { success: false, error: { code: 'SALE_NOT_FOUND', message: 'Sale not found' } },
        { status: 404 }
      )
    }
    
    return NextResponse.json({
      success: true,
      data: sale,
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    return handleApiError(error)
  }
}