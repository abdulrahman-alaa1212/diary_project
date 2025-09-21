import { NextRequest, NextResponse } from 'next/server'
import InventoryService from '@/services/inventory'
import { createErrorResponse, createSuccessResponse } from '@/lib/utils'

// GET /api/inventory/analysis - Get inventory analysis and reports
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const analysisType = searchParams.get('type')
    const productId = searchParams.get('product_id')
    const days = parseInt(searchParams.get('days') || '30')
    const threshold = parseInt(searchParams.get('threshold') || '10')
    const daysAhead = parseInt(searchParams.get('days_ahead') || '7')

    if (!institutionId) {
      return NextResponse.json(
        createErrorResponse('MISSING_INSTITUTION_ID', 'Institution ID is required'),
        { status: 400 }
      )
    }

    switch (analysisType) {
      case 'turnover':
        const turnover = InventoryService.getInventoryTurnover(institutionId, productId || undefined, days)
        return NextResponse.json(createSuccessResponse(turnover))

      case 'low_stock':
        const lowStock = InventoryService.getLowStockProducts(institutionId, threshold)
        return NextResponse.json(createSuccessResponse(lowStock))

      case 'expiring':
        const expiring = InventoryService.getExpiringBatches(institutionId, daysAhead)
        return NextResponse.json(createSuccessResponse(expiring))

      case 'stock_analysis':
        if (!productId) {
          return NextResponse.json(
            createErrorResponse('MISSING_PRODUCT_ID', 'Product ID is required for stock analysis'),
            { status: 400 }
          )
        }
        const analysis = InventoryService.getStockAnalysis(institutionId, productId)
        return NextResponse.json(createSuccessResponse(analysis))

      default:
        // Return comprehensive analysis
        const comprehensive = {
          low_stock: InventoryService.getLowStockProducts(institutionId, threshold),
          expiring_batches: InventoryService.getExpiringBatches(institutionId, daysAhead),
          turnover_analysis: InventoryService.getInventoryTurnover(institutionId, undefined, days)
        }
        return NextResponse.json(createSuccessResponse(comprehensive))
    }
  } catch (error: any) {
    console.error('Error fetching inventory analysis:', error)
    return NextResponse.json(
      createErrorResponse('ANALYSIS_FETCH_FAILED', error.message),
      { status: 500 }
    )
  }
}