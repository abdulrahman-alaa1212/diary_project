import { NextRequest, NextResponse } from 'next/server'
import { createSuccessResponse, createErrorResponse, getWeekRange } from '@/lib/utils'
import ReportsService from '@/services/reports'
import { dbService } from '@/lib/database'
import { authService } from '@/services/auth'

export async function GET(
  request: NextRequest,
  { params }: { params: { institutionId: string } }
) {
  try {
    const institutionId = params.institutionId
    
    if (!institutionId) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Institution ID is required'),
        { status: 400 }
      )
    }

    // Verify institution exists
    const institution = dbService.findById('institutions', institutionId)
    if (!institution) {
      return NextResponse.json(
        createErrorResponse('NOT_FOUND', 'Institution not found'),
        { status: 404 }
      )
    }

    // Get current week range
    const weekRange = getWeekRange()

    // Get KPI data for current week
    const kpis = ReportsService.getAllKPIs(institutionId, {
      from: weekRange.start,
      to: weekRange.end
    })

    // Get quick stats
    const quickStats = await getQuickStats(institutionId)

    // Get recent activities
    const recentActivities = await getRecentActivities(institutionId)

    // Get low stock alerts
    const lowStockAlerts = await getLowStockAlerts(institutionId)

    // Get pending actions
    const pendingActions = await getPendingActions(institutionId)

    const dashboardData = {
      institution,
      period: `${weekRange.start} إلى ${weekRange.end}`,
      kpis,
      quickStats,
      recentActivities,
      lowStockAlerts,
      pendingActions,
      lastUpdated: new Date().toISOString()
    }

    return NextResponse.json(createSuccessResponse(dashboardData))
  } catch (error) {
    console.error('Error fetching dashboard data:', error)
    return NextResponse.json(
      createErrorResponse('DASHBOARD_ERROR', 'Failed to fetch dashboard data'),
      { status: 500 }
    )
  }
}

async function getQuickStats(institutionId: string) {
  try {
    // Get total products
    const totalProducts = dbService.count('products', { institution_id: institutionId })

    // Get total suppliers
    const totalSuppliers = dbService.count('suppliers', { institution_id: institutionId })

    // Get total customers
    const totalCustomers = dbService.count('customers', { institution_id: institutionId })

    // Get active inventory batches
    const activeBatches = dbService.executeQuery(
      'SELECT COUNT(*) as count FROM inventory_batches WHERE institution_id = ? AND qty_on_hand > 0',
      [institutionId]
    )[0]?.count || 0

    // Get pending purchases
    const pendingPurchases = dbService.count('purchases', { 
      institution_id: institutionId, 
      status: 'pending' 
    })

    // Get pending productions
    const pendingProductions = dbService.count('productions', { 
      institution_id: institutionId, 
      status: 'planned' 
    })

    return {
      totalProducts,
      totalSuppliers,
      totalCustomers,
      activeBatches,
      pendingPurchases,
      pendingProductions
    }
  } catch (error) {
    console.error('Error getting quick stats:', error)
    return {
      totalProducts: 0,
      totalSuppliers: 0,
      totalCustomers: 0,
      activeBatches: 0,
      pendingPurchases: 0,
      pendingProductions: 0
    }
  }
}

async function getRecentActivities(institutionId: string) {
  try {
    const activities = []

    // Recent purchases
    const recentPurchases = dbService.executeQuery(`
      SELECT p.id, p.date, p.total, s.name as supplier_name, 'purchase' as type
      FROM purchases p
      JOIN suppliers s ON p.supplier_id = s.id
      WHERE p.institution_id = ?
      ORDER BY p.created_at DESC
      LIMIT 5
    `, [institutionId])

    recentPurchases.forEach(purchase => {
      activities.push({
        id: purchase.id,
        type: 'purchase',
        title: `مشتريات من ${purchase.supplier_name}`,
        amount: purchase.total,
        date: purchase.date,
        icon: '🛒'
      })
    })

    // Recent sales
    const recentSales = dbService.executeQuery(`
      SELECT s.id, s.date, s.total, c.name as customer_name, 'sale' as type
      FROM sales s
      LEFT JOIN customers c ON s.customer_id = c.id
      WHERE s.institution_id = ?
      ORDER BY s.created_at DESC
      LIMIT 5
    `, [institutionId])

    recentSales.forEach(sale => {
      activities.push({
        id: sale.id,
        type: 'sale',
        title: `مبيعات ${sale.customer_name ? `لـ ${sale.customer_name}` : 'نقدية'}`,
        amount: sale.total,
        date: sale.date,
        icon: '💰'
      })
    })

    // Recent productions
    const recentProductions = dbService.executeQuery(`
      SELECT pr.id, pr.date, pr.output_qty, p.name as product_name, 'production' as type
      FROM productions pr
      JOIN products p ON pr.product_id = p.id
      WHERE pr.institution_id = ?
      ORDER BY pr.created_at DESC
      LIMIT 5
    `, [institutionId])

    recentProductions.forEach(production => {
      activities.push({
        id: production.id,
        type: 'production',
        title: `إنتاج ${production.product_name}`,
        quantity: production.output_qty,
        date: production.date,
        icon: '🏭'
      })
    })

    // Sort by date and return top 10
    return activities
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 10)
  } catch (error) {
    console.error('Error getting recent activities:', error)
    return []
  }
}

async function getLowStockAlerts(institutionId: string) {
  try {
    const lowStockItems = dbService.executeQuery(`
      SELECT 
        p.id,
        p.name,
        p.category,
        COALESCE(SUM(ib.qty_on_hand), 0) as total_stock,
        p.unit
      FROM products p
      LEFT JOIN inventory_batches ib ON p.id = ib.product_id AND ib.qty_on_hand > 0
      WHERE p.institution_id = ?
      GROUP BY p.id, p.name, p.category, p.unit
      HAVING total_stock < 10
      ORDER BY total_stock ASC
      LIMIT 10
    `, [institutionId])

    return lowStockItems.map(item => ({
      id: item.id,
      name: item.name,
      category: item.category,
      currentStock: item.total_stock,
      unit: item.unit,
      severity: item.total_stock === 0 ? 'critical' : item.total_stock < 5 ? 'high' : 'medium'
    }))
  } catch (error) {
    console.error('Error getting low stock alerts:', error)
    return []
  }
}

async function getPendingActions(institutionId: string) {
  try {
    const actions = []

    // Pending purchase receipts
    const pendingReceipts = dbService.count('purchases', {
      institution_id: institutionId,
      status: 'pending'
    })

    if (pendingReceipts > 0) {
      actions.push({
        type: 'pending_receipts',
        title: 'مشتريات في انتظار الاستلام',
        count: pendingReceipts,
        priority: 'high',
        link: `/dashboard/${institutionId}/purchases?status=pending`
      })
    }

    // Overdue payments to suppliers
    const overduePayments = dbService.executeQuery(`
      SELECT COUNT(*) as count
      FROM purchases p
      WHERE p.institution_id = ? 
      AND p.status IN ('received', 'partially_paid')
      AND p.total > p.paid
      AND DATE(p.date) < DATE('now', '-30 days')
    `, [institutionId])[0]?.count || 0

    if (overduePayments > 0) {
      actions.push({
        type: 'overdue_payments',
        title: 'مدفوعات متأخرة للموردين',
        count: overduePayments,
        priority: 'high',
        link: `/dashboard/${institutionId}/suppliers?filter=overdue`
      })
    }

    // Planned productions
    const plannedProductions = dbService.count('productions', {
      institution_id: institutionId,
      status: 'planned'
    })

    if (plannedProductions > 0) {
      actions.push({
        type: 'planned_productions',
        title: 'عمليات إنتاج مخططة',
        count: plannedProductions,
        priority: 'medium',
        link: `/dashboard/${institutionId}/production?status=planned`
      })
    }

    // Unpaid sales
    const unpaidSales = dbService.executeQuery(`
      SELECT COUNT(*) as count
      FROM sales s
      WHERE s.institution_id = ? 
      AND s.total > s.paid
      AND DATE(s.date) < DATE('now', '-7 days')
    `, [institutionId])[0]?.count || 0

    if (unpaidSales > 0) {
      actions.push({
        type: 'unpaid_sales',
        title: 'مبيعات غير مدفوعة',
        count: unpaidSales,
        priority: 'medium',
        link: `/dashboard/${institutionId}/sales?filter=unpaid`
      })
    }

    return actions
  } catch (error) {
    console.error('Error getting pending actions:', error)
    return []
  }
}