import { NextRequest, NextResponse } from 'next/server'
import { salesService } from '@/services/sales'
import { CreateSaleRequest } from '@/types'
import { handleApiError } from '@/lib/error-handler'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const customerId = searchParams.get('customer_id')

    if (!institutionId) {
      return NextResponse.json(
        { success: false, error: { code: 'MISSING_INSTITUTION_ID', message: 'Institution ID is required' } },
        { status: 400 }
      )
    }

    const sales = await salesService.getSales(institutionId, customerId || undefined)
    
    return NextResponse.json({
      success: true,
      data: sales,
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    return handleApiError(error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const saleData: CreateSaleRequest = body

    // Validate required fields
    if (!saleData.institution_id || !saleData.date || !saleData.items || saleData.items.length === 0) {
      return NextResponse.json(
        { 
          success: false, 
          error: { 
            code: 'VALIDATION_ERROR', 
            message: 'Institution ID, date, and items are required' 
          } 
        },
        { status: 400 }
      )
    }

    // Validate items
    for (const item of saleData.items) {
      if (!item.product_id || !item.qty || !item.unit_price || item.qty <= 0 || item.unit_price <= 0) {
        return NextResponse.json(
          { 
            success: false, 
            error: { 
              code: 'VALIDATION_ERROR', 
              message: 'All items must have valid product_id, qty, and unit_price' 
            } 
          },
          { status: 400 }
        )
      }
    }

    const sale = await salesService.createSale(saleData)
    
    return NextResponse.json({
      success: true,
      data: sale,
      timestamp: new Date().toISOString()
    }, { status: 201 })
  } catch (error) {
    return handleApiError(error)
  }
}