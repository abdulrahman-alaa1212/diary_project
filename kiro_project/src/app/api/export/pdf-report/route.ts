import { NextRequest, NextResponse } from 'next/server';
import { pdfReportService } from '../../../../services/pdf-report';
import { withAuth } from '../../../../lib/auth-middleware';
import { z } from 'zod';

const PDFReportSchema = z.object({
  reportType: z.enum(['kpi', 'financial', 'custom']),
  institutionId: z.string().min(1, 'Institution ID is required'),
  dateRange: z.object({
    from: z.string().transform(str => new Date(str)),
    to: z.string().transform(str => new Date(str))
  }),
  title: z.string().optional(),
  subtitle: z.string().optional(),
  orientation: z.enum(['portrait', 'landscape']).optional().default('portrait'),
  pageSize: z.enum(['A4', 'A3', 'Letter']).optional().default('A4'),
  sections: z.array(z.object({
    title: z.string(),
    data: z.array(z.any()),
    columns: z.array(z.object({
      key: z.string(),
      label: z.string(),
      width: z.string().optional(),
      align: z.enum(['left', 'center', 'right']).optional()
    })).optional(),
    summary: z.array(z.object({
      label: z.string(),
      value: z.union([z.string(), z.number()])
    })).optional()
  })).optional()
});

async function handler(request: NextRequest) {
  try {
    if (request.method !== 'POST') {
      return NextResponse.json(
        { error: 'Method not allowed' },
        { status: 405 }
      );
    }

    const body = await request.json();
    const validatedData = PDFReportSchema.parse(body);

    const {
      reportType,
      institutionId,
      dateRange,
      title,
      subtitle,
      orientation,
      pageSize,
      sections
    } = validatedData;

    // Get institution name
    const { DatabaseService } = await import('../../../../lib/database');
    const db = new DatabaseService();
    
    const institution = await db.executeQuery(
      'SELECT name FROM institutions WHERE id = ?',
      [institutionId]
    );

    const institutionName = institution[0]?.name || 'غير محدد';

    let result;

    if (reportType === 'kpi') {
      // Generate KPI report
      const kpiData = await generateKPIData(institutionId, dateRange, db);
      result = await pdfReportService.generateKPIReport(kpiData, institutionName, dateRange);
    } else if (reportType === 'financial') {
      // Generate financial report
      const financialData = await generateFinancialData(institutionId, dateRange, db);
      result = await pdfReportService.generateFinancialReport(financialData, institutionName, dateRange);
    } else if (reportType === 'custom' && sections) {
      // Generate custom report
      result = await pdfReportService.generateReport(sections, {
        title: title || 'تقرير مخصص',
        subtitle,
        institutionName,
        dateRange,
        orientation,
        pageSize
      });
    } else {
      return NextResponse.json(
        { error: 'Invalid report type or missing sections for custom report' },
        { status: 400 }
      );
    }

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || 'PDF generation failed' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      filePath: result.filePath,
      pageCount: result.pageCount
    });

  } catch (error) {
    console.error('PDF report generation error:', error);
    
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid request data', details: error.errors },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

async function generateKPIData(institutionId: string, dateRange: { from: Date; to: Date }, db: any) {
  const fromDate = dateRange.from.toISOString().split('T')[0];
  const toDate = dateRange.to.toISOString().split('T')[0];

  // Get total sales
  const salesResult = await db.executeQuery(
    'SELECT COALESCE(SUM(total), 0) as totalSales FROM sales WHERE institution_id = ? AND date BETWEEN ? AND ?',
    [institutionId, fromDate, toDate]
  );

  // Get total purchases
  const purchasesResult = await db.executeQuery(
    'SELECT COALESCE(SUM(total), 0) as totalPurchases FROM purchases WHERE institution_id = ? AND date BETWEEN ? AND ?',
    [institutionId, fromDate, toDate]
  );

  // Get total production
  const productionResult = await db.executeQuery(
    'SELECT COALESCE(SUM(output_qty), 0) as totalProduction FROM productions WHERE institution_id = ? AND date BETWEEN ? AND ?',
    [institutionId, fromDate, toDate]
  );

  // Get supplier balance
  const supplierBalanceResult = await db.executeQuery(
    'SELECT COALESCE(SUM(total - paid), 0) as supplierBalance FROM purchases WHERE institution_id = ? AND status != "paid"',
    [institutionId]
  );

  // Get customer balance
  const customerBalanceResult = await db.executeQuery(
    'SELECT COALESCE(SUM(total - paid), 0) as customerBalance FROM sales WHERE institution_id = ? AND status != "paid"',
    [institutionId]
  );

  // Get total expenses
  const expensesResult = await db.executeQuery(
    'SELECT COALESCE(SUM(amount), 0) as totalExpenses FROM expenses WHERE institution_id = ? AND date BETWEEN ? AND ?',
    [institutionId, fromDate, toDate]
  );

  // Get top products
  const topProducts = await db.executeQuery(
    `SELECT p.name, COALESCE(SUM(si.quantity), 0) as quantity, COALESCE(SUM(si.quantity * si.price), 0) as revenue
     FROM products p
     LEFT JOIN sale_items si ON p.id = si.product_id
     LEFT JOIN sales s ON si.sale_id = s.id
     WHERE p.institution_id = ? AND s.date BETWEEN ? AND ?
     GROUP BY p.id, p.name
     ORDER BY revenue DESC
     LIMIT 5`,
    [institutionId, fromDate, toDate]
  );

  // Get top suppliers
  const topSuppliers = await db.executeQuery(
    `SELECT s.name, COALESCE(SUM(p.total), 0) as totalPurchases, COALESCE(SUM(p.total - p.paid), 0) as balance
     FROM suppliers s
     LEFT JOIN purchases p ON s.id = p.supplier_id
     WHERE s.institution_id = ? AND p.date BETWEEN ? AND ?
     GROUP BY s.id, s.name
     ORDER BY totalPurchases DESC
     LIMIT 5`,
    [institutionId, fromDate, toDate]
  );

  return {
    totalSales: salesResult[0]?.totalSales || 0,
    totalPurchases: purchasesResult[0]?.totalPurchases || 0,
    totalProduction: productionResult[0]?.totalProduction || 0,
    supplierBalance: supplierBalanceResult[0]?.supplierBalance || 0,
    customerBalance: customerBalanceResult[0]?.customerBalance || 0,
    totalExpenses: expensesResult[0]?.totalExpenses || 0,
    topProducts: topProducts || [],
    topSuppliers: topSuppliers || []
  };
}

async function generateFinancialData(institutionId: string, dateRange: { from: Date; to: Date }, db: any) {
  const fromDate = dateRange.from.toISOString().split('T')[0];
  const toDate = dateRange.to.toISOString().split('T')[0];

  // Get total revenue
  const revenueResult = await db.executeQuery(
    'SELECT COALESCE(SUM(total), 0) as totalRevenue FROM sales WHERE institution_id = ? AND date BETWEEN ? AND ?',
    [institutionId, fromDate, toDate]
  );

  // Get total expenses
  const expensesResult = await db.executeQuery(
    'SELECT COALESCE(SUM(amount), 0) as totalExpenses FROM expenses WHERE institution_id = ? AND date BETWEEN ? AND ?',
    [institutionId, fromDate, toDate]
  );

  // Get expenses by category
  const expensesByCategory = await db.executeQuery(
    `SELECT category, COALESCE(SUM(amount), 0) as amount,
            ROUND((SUM(amount) * 100.0 / (SELECT SUM(amount) FROM expenses WHERE institution_id = ? AND date BETWEEN ? AND ?)), 2) as percentage
     FROM expenses 
     WHERE institution_id = ? AND date BETWEEN ? AND ?
     GROUP BY category
     ORDER BY amount DESC`,
    [institutionId, fromDate, toDate, institutionId, fromDate, toDate]
  );

  const totalRevenue = revenueResult[0]?.totalRevenue || 0;
  const totalExpenses = expensesResult[0]?.totalExpenses || 0;
  const profitMargin = totalRevenue > 0 ? ((totalRevenue - totalExpenses) / totalRevenue * 100).toFixed(2) : 0;

  return {
    totalRevenue,
    totalExpenses,
    profitMargin,
    expensesByCategory: expensesByCategory || []
  };
}

export const POST = withAuth(handler);