import { NextRequest, NextResponse } from 'next/server'
import { salesService } from '@/services/sales'
import { handleApiError } from '@/lib/error-handler'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const limit = parseInt(searchParams.get('limit') || '10')

    if (!institutionId) {
      return NextResponse.json(
        { success: false, error: { code: 'MISSING_INSTITUTION_ID', message: 'Institution ID is required' } },
        { status: 400 }
      )
    }

    const topCustomers = await salesService.getTopCustomers(institutionId, limit)
    
    return NextResponse.json({
      success: true,
      data: topCustomers,
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    return handleApiError(error)
  }
}