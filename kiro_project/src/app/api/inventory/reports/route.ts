import { NextRequest, NextResponse } from 'next/server'
import InventoryService from '@/services/inventory'
import { createErrorResponse, createSuccessResponse } from '@/lib/utils'

// GET /api/inventory/reports - Generate inventory reports
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institution_id')
    const reportType = searchParams.get('type')
    const format = searchParams.get('format') || 'json'

    if (!institutionId) {
      return NextResponse.json(
        createErrorResponse('MISSING_INSTITUTION_ID', 'Institution ID is required'),
        { status: 400 }
      )
    }

    let reportData: any = {}

    switch (reportType) {
      case 'stock_summary':
        reportData = {
          title: 'تقرير ملخص المخزون',
          data: InventoryService.getStockLevels(institutionId),
          generated_at: new Date().toISOString()
        }
        break

      case 'low_stock':
        const threshold = parseInt(searchParams.get('threshold') || '10')
        reportData = {
          title: 'تقرير المخزون المنخفض',
          threshold,
          data: InventoryService.getLowStockProducts(institutionId, threshold),
          generated_at: new Date().toISOString()
        }
        break

      case 'expiring_products':
        const daysAhead = parseInt(searchParams.get('days_ahead') || '7')
        reportData = {
          title: 'تقرير المنتجات قاربة الانتهاء',
          days_ahead: daysAhead,
          data: InventoryService.getExpiringBatches(institutionId, daysAhead),
          generated_at: new Date().toISOString()
        }
        break

      case 'turnover_analysis':
        const days = parseInt(searchParams.get('days') || '30')
        reportData = {
          title: 'تحليل دوران المخزون',
          period_days: days,
          data: InventoryService.getInventoryTurnover(institutionId, undefined, days),
          generated_at: new Date().toISOString()
        }
        break

      case 'movements_summary':
        const dateFrom = searchParams.get('date_from')
        const dateTo = searchParams.get('date_to')
        const movementType = searchParams.get('movement_type') as 'in' | 'out' | undefined
        
        const movements = InventoryService.getMovementsWithFilters(institutionId, {
          movement_type: movementType,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          limit: 1000
        })

        reportData = {
          title: 'تقرير ملخص حركات المخزون',
          filters: {
            date_from: dateFrom,
            date_to: dateTo,
            movement_type: movementType
          },
          data: movements.movements,
          total_movements: movements.total,
          generated_at: new Date().toISOString()
        }
        break

      case 'comprehensive':
        // Comprehensive inventory report
        const lowStockThreshold = parseInt(searchParams.get('threshold') || '10')
        const expiringDays = parseInt(searchParams.get('days_ahead') || '7')
        const turnoverDays = parseInt(searchParams.get('turnover_days') || '30')

        reportData = {
          title: 'التقرير الشامل للمخزون',
          summary: {
            stock_levels: InventoryService.getStockLevels(institutionId),
            low_stock: InventoryService.getLowStockProducts(institutionId, lowStockThreshold),
            expiring_batches: InventoryService.getExpiringBatches(institutionId, expiringDays),
            turnover_analysis: InventoryService.getInventoryTurnover(institutionId, undefined, turnoverDays)
          },
          parameters: {
            low_stock_threshold: lowStockThreshold,
            expiring_days: expiringDays,
            turnover_days: turnoverDays
          },
          generated_at: new Date().toISOString()
        }
        break

      default:
        return NextResponse.json(
          createErrorResponse('INVALID_REPORT_TYPE', 'Invalid report type specified'),
          { status: 400 }
        )
    }

    // Handle different output formats
    if (format === 'csv') {
      // Convert to CSV format
      const csvData = convertToCSV(reportData)
      return new NextResponse(csvData, {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': `attachment; filename="inventory_report_${reportType}_${new Date().toISOString().split('T')[0]}.csv"`
        }
      })
    } else if (format === 'excel') {
      // For Excel format, return structured data that can be processed by export service
      return NextResponse.json(createSuccessResponse({
        ...reportData,
        export_format: 'excel',
        filename: `inventory_report_${reportType}_${new Date().toISOString().split('T')[0]}.xlsx`
      }))
    }

    return NextResponse.json(createSuccessResponse(reportData))
  } catch (error: any) {
    console.error('Error generating inventory report:', error)
    return NextResponse.json(
      createErrorResponse('REPORT_GENERATION_FAILED', error.message),
      { status: 500 }
    )
  }
}

// Helper function to convert report data to CSV
function convertToCSV(reportData: any): string {
  const { title, data } = reportData
  
  if (!Array.isArray(data) || data.length === 0) {
    return `${title}\nNo data available`
  }

  // Get headers from first data item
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

  return [
    title,
    '',
    csvHeaders,
    ...csvRows
  ].join('\n')
}