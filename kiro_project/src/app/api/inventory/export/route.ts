import { NextRequest, NextResponse } from 'next/server'
import InventoryService from '@/services/inventory'
import ExportService from '@/services/export'
import { createErrorResponse, createSuccessResponse } from '@/lib/utils'

// GET /api/inventory/export - Export inventory data
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const exportType = searchParams.get('type') || 'stock_levels'
    const format = searchParams.get('format') || 'excel'

    if (!institutionId) {
      return NextResponse.json(
        createErrorResponse('MISSING_INSTITUTION_ID', 'Institution ID is required'),
        { status: 400 }
      )
    }

    let data: any[] = []
    let filename = ''

    switch (exportType) {
      case 'stock_levels':
        data = InventoryService.getStockLevels(institutionId)
        filename = `inventory_stock_levels_${new Date().toISOString().split('T')[0]}`
        break

      case 'movements':
        const dateFrom = searchParams.get('date_from')
        const dateTo = searchParams.get('date_to')
        const movementType = searchParams.get('movement_type') as 'in' | 'out' | undefined
        
        const movements = InventoryService.getMovementsWithFilters(institutionId, {
          movement_type: movementType,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          limit: 10000 // Large limit for export
        })
        
        data = movements.movements.map(movement => ({
          تاريخ_الحركة: new Date(movement.created_at).toLocaleDateString('ar-EG'),
          اسم_المنتج: movement.product_name,
          نوع_الحركة: movement.movement_type === 'in' ? 'وارد' : 'صادر',
          الكمية: movement.qty,
          الوحدة: movement.unit,
          السبب: movement.related_type || '-',
          معرف_المرجع: movement.related_id || '-'
        }))
        filename = `inventory_movements_${new Date().toISOString().split('T')[0]}`
        break

      case 'low_stock':
        const threshold = parseInt(searchParams.get('threshold') || '10')
        const lowStockProducts = InventoryService.getLowStockProducts(institutionId, threshold)
        
        data = lowStockProducts.map(product => ({
          اسم_المنتج: product.product_name,
          الفئة: getCategoryLabel(product.category),
          الكمية_الحالية: product.current_qty,
          الحد_الأدنى: product.threshold,
          النقص: product.threshold - product.current_qty
        }))
        filename = `inventory_low_stock_${new Date().toISOString().split('T')[0]}`
        break

      case 'expiring':
        const daysAhead = parseInt(searchParams.get('days_ahead') || '7')
        const expiringBatches = InventoryService.getExpiringBatches(institutionId, daysAhead)
        
        data = expiringBatches.map(batch => ({
          اسم_المنتج: batch.product_name,
          الكمية_المتبقية: batch.qty_on_hand,
          تاريخ_الانتهاء: new Date(batch.expiry_date).toLocaleDateString('ar-EG'),
          الأيام_المتبقية: batch.days_to_expiry,
          الحالة: batch.days_to_expiry < 0 ? 'منتهي الصلاحية' : 
                   batch.days_to_expiry <= 3 ? 'خطر' : 'تحذير'
        }))
        filename = `inventory_expiring_${new Date().toISOString().split('T')[0]}`
        break

      case 'turnover':
        const days = parseInt(searchParams.get('days') || '30')
        const turnoverData = InventoryService.getInventoryTurnover(institutionId, undefined, days)
        
        data = turnoverData.map(item => ({
          اسم_المنتج: item.product_name,
          المخزون_الحالي: item.current_stock,
          إجمالي_الاستهلاك: item.total_consumed,
          إجمالي_الوارد: item.total_received,
          معدل_الدوران: item.turnover_ratio.toFixed(2),
          أيام_التوريد: item.days_of_supply.toFixed(0)
        }))
        filename = `inventory_turnover_${new Date().toISOString().split('T')[0]}`
        break

      default:
        return NextResponse.json(
          createErrorResponse('INVALID_EXPORT_TYPE', 'Invalid export type specified'),
          { status: 400 }
        )
    }

    if (data.length === 0) {
      return NextResponse.json(
        createErrorResponse('NO_DATA_TO_EXPORT', 'No data available for export'),
        { status: 404 }
      )
    }

    // Export data based on format
    if (format === 'excel') {
      const filePath = await ExportService.exportToExcel(data, filename)
      
      return NextResponse.json(createSuccessResponse({
        message: 'تم تصدير البيانات بنجاح',
        file_path: filePath,
        filename: `${filename}.xlsx`,
        record_count: data.length
      }))
    } else if (format === 'csv') {
      const csvContent = convertToCSV(data)
      
      return new NextResponse(csvContent, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}.csv"`
        }
      })
    } else {
      return NextResponse.json(
        createErrorResponse('INVALID_FORMAT', 'Invalid export format. Use "excel" or "csv"'),
        { status: 400 }
      )
    }

  } catch (error: any) {
    console.error('Error exporting inventory data:', error)
    return NextResponse.json(
      createErrorResponse('EXPORT_FAILED', error.message),
      { status: 500 }
    )
  }
}

// Helper function to get category label in Arabic
function getCategoryLabel(category: string): string {
  const labels: Record<string, string> = {
    raw_milk: 'لبن خام',
    cream: 'قشطة',
    butter: 'زبدة',
    cheese: 'جبن',
    byproduct: 'منتجات ثانوية',
    input: 'مواد خام'
  }
  return labels[category] || category
}

// Helper function to convert data to CSV
function convertToCSV(data: any[]): string {
  if (data.length === 0) return ''

  // Add BOM for proper Arabic display in Excel
  const BOM = '\uFEFF'
  
  // Get headers
  const headers = Object.keys(data[0])
  const csvHeaders = headers.join(',')
  
  // Convert data rows
  const csvRows = data.map(item => 
    headers.map(header => {
      const value = item[header]
      // Handle values that might contain commas or quotes
      if (typeof value === 'string' && (value.includes(',') || value.includes('"'))) {
        return `"${value.replace(/"/g, '""')}"`
      }
      return value || ''
    }).join(',')
  )

  return BOM + [csvHeaders, ...csvRows].join('\n')
}