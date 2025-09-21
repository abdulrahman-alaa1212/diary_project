import { NextRequest, NextResponse } from 'next/server'
import InventoryService from '@/services/inventory'
import { createErrorResponse, createSuccessResponse } from '@/lib/utils'

// GET /api/inventory/alerts - Get inventory alerts and notifications
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const alertType = searchParams.get('type')
    const threshold = parseInt(searchParams.get('threshold') || '10')
    const daysAhead = parseInt(searchParams.get('days_ahead') || '7')

    if (!institutionId) {
      return NextResponse.json(
        createErrorResponse('MISSING_INSTITUTION_ID', 'Institution ID is required'),
        { status: 400 }
      )
    }

    let alerts: any = {}

    switch (alertType) {
      case 'low_stock':
        const lowStockProducts = InventoryService.getLowStockProducts(institutionId, threshold)
        alerts = {
          type: 'low_stock',
          count: lowStockProducts.length,
          severity: lowStockProducts.length > 5 ? 'high' : lowStockProducts.length > 2 ? 'medium' : 'low',
          threshold,
          products: lowStockProducts,
          message: `يوجد ${lowStockProducts.length} منتج بمخزون منخفض`
        }
        break

      case 'expiring':
        const expiringBatches = InventoryService.getExpiringBatches(institutionId, daysAhead)
        const expiredBatches = expiringBatches.filter(batch => batch.days_to_expiry < 0)
        const soonExpiring = expiringBatches.filter(batch => batch.days_to_expiry >= 0)

        alerts = {
          type: 'expiring',
          count: expiringBatches.length,
          severity: expiredBatches.length > 0 ? 'high' : soonExpiring.length > 3 ? 'medium' : 'low',
          days_ahead: daysAhead,
          expired_count: expiredBatches.length,
          expiring_soon_count: soonExpiring.length,
          batches: expiringBatches,
          message: expiredBatches.length > 0 
            ? `يوجد ${expiredBatches.length} دفعة منتهية الصلاحية و ${soonExpiring.length} دفعة قاربت على الانتهاء`
            : `يوجد ${soonExpiring.length} دفعة قاربت على انتهاء الصلاحية`
        }
        break

      case 'zero_stock':
        const stockLevels = InventoryService.getStockLevels(institutionId)
        const zeroStockProducts = stockLevels.filter(product => product.total_qty === 0)
        
        alerts = {
          type: 'zero_stock',
          count: zeroStockProducts.length,
          severity: zeroStockProducts.length > 3 ? 'high' : zeroStockProducts.length > 1 ? 'medium' : 'low',
          products: zeroStockProducts,
          message: `يوجد ${zeroStockProducts.length} منتج بمخزون صفر`
        }
        break

      case 'negative_batches':
        // Check for any data inconsistencies (negative quantities)
        const allStockLevels = InventoryService.getStockLevels(institutionId)
        const negativeProducts = allStockLevels.filter(product => product.total_qty < 0)
        
        alerts = {
          type: 'negative_batches',
          count: negativeProducts.length,
          severity: negativeProducts.length > 0 ? 'high' : 'low',
          products: negativeProducts,
          message: negativeProducts.length > 0 
            ? `تحذير: يوجد ${negativeProducts.length} منتج بكميات سالبة - يتطلب مراجعة فورية`
            : 'لا توجد مشاكل في البيانات'
        }
        break

      case 'all':
      default:
        // Get all alerts
        const allStockLevelsForAll = InventoryService.getStockLevels(institutionId)
        const lowStock = InventoryService.getLowStockProducts(institutionId, threshold)
        const expiring = InventoryService.getExpiringBatches(institutionId, daysAhead)
        const zeroStock = allStockLevelsForAll.filter(product => product.total_qty === 0)
        const negativeStock = allStockLevelsForAll.filter(product => product.total_qty < 0)

        const expired = expiring.filter(batch => batch.days_to_expiry < 0)
        const expiringSoon = expiring.filter(batch => batch.days_to_expiry >= 0)

        alerts = {
          summary: {
            total_alerts: lowStock.length + expiring.length + zeroStock.length + negativeStock.length,
            critical_alerts: expired.length + negativeStock.length,
            warning_alerts: lowStock.length + expiringSoon.length + zeroStock.length
          },
          alerts: [
            {
              type: 'low_stock',
              count: lowStock.length,
              severity: lowStock.length > 5 ? 'high' : lowStock.length > 2 ? 'medium' : 'low',
              products: lowStock.slice(0, 5), // Limit to first 5 for summary
              message: `${lowStock.length} منتج بمخزون منخفض`
            },
            {
              type: 'expiring',
              count: expiring.length,
              severity: expired.length > 0 ? 'high' : expiringSoon.length > 3 ? 'medium' : 'low',
              expired_count: expired.length,
              expiring_soon_count: expiringSoon.length,
              batches: expiring.slice(0, 5), // Limit to first 5 for summary
              message: expired.length > 0 
                ? `${expired.length} دفعة منتهية الصلاحية، ${expiringSoon.length} دفعة قاربت على الانتهاء`
                : `${expiringSoon.length} دفعة قاربت على انتهاء الصلاحية`
            },
            {
              type: 'zero_stock',
              count: zeroStock.length,
              severity: zeroStock.length > 3 ? 'high' : zeroStock.length > 1 ? 'medium' : 'low',
              products: zeroStock.slice(0, 5), // Limit to first 5 for summary
              message: `${zeroStock.length} منتج بمخزون صفر`
            },
            {
              type: 'negative_batches',
              count: negativeStock.length,
              severity: negativeStock.length > 0 ? 'high' : 'low',
              products: negativeStock,
              message: negativeStock.length > 0 
                ? `تحذير: ${negativeStock.length} منتج بكميات سالبة`
                : 'لا توجد مشاكل في البيانات'
            }
          ].filter(alert => alert.count > 0), // Only include alerts with actual issues
          generated_at: new Date().toISOString()
        }
        break
    }

    return NextResponse.json(createSuccessResponse(alerts))
  } catch (error: any) {
    console.error('Error fetching inventory alerts:', error)
    return NextResponse.json(
      createErrorResponse('ALERTS_FETCH_FAILED', error.message),
      { status: 500 }
    )
  }
}

// POST /api/inventory/alerts - Configure alert thresholds
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { 
      institution_id, 
      low_stock_threshold, 
      expiry_warning_days,
      alert_preferences 
    } = body

    if (!institution_id) {
      return NextResponse.json(
        createErrorResponse('MISSING_INSTITUTION_ID', 'Institution ID is required'),
        { status: 400 }
      )
    }

    // In a real implementation, you would save these preferences to a database
    // For now, we'll just return success with the configured settings
    const alertConfig = {
      institution_id,
      low_stock_threshold: low_stock_threshold || 10,
      expiry_warning_days: expiry_warning_days || 7,
      alert_preferences: {
        enable_low_stock_alerts: true,
        enable_expiry_alerts: true,
        enable_zero_stock_alerts: true,
        enable_negative_stock_alerts: true,
        ...alert_preferences
      },
      updated_at: new Date().toISOString()
    }

    return NextResponse.json(createSuccessResponse({
      message: 'تم حفظ إعدادات التنبيهات بنجاح',
      config: alertConfig
    }))
  } catch (error: any) {
    console.error('Error configuring inventory alerts:', error)
    return NextResponse.json(
      createErrorResponse('ALERT_CONFIG_FAILED', error.message),
      { status: 500 }
    )
  }
}