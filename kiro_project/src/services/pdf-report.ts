import puppeteer from 'puppeteer';
import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';
import { format } from 'date-fns';

export interface PDFReportOptions {
  title?: string;
  subtitle?: string;
  institutionName?: string;
  dateRange?: { from: Date; to: Date };
  orientation?: 'portrait' | 'landscape';
  pageSize?: 'A4' | 'A3' | 'Letter';
  includeHeader?: boolean;
  includeFooter?: boolean;
  customCSS?: string;
}

export interface ReportSection {
  title: string;
  data: any[];
  columns?: { key: string; label: string; width?: string; align?: 'left' | 'center' | 'right' }[];
  summary?: { label: string; value: string | number }[];
  chartData?: any; // For future chart integration
}

export interface PDFReportResult {
  success: boolean;
  filePath?: string;
  error?: string;
  pageCount?: number;
}

export class PDFReportService {
  private static readonly REPORTS_DIR = 'data/reports';

  constructor() {
    this.ensureReportsDirectory();
  }

  private ensureReportsDirectory(): void {
    if (!existsSync(PDFReportService.REPORTS_DIR)) {
      mkdirSync(PDFReportService.REPORTS_DIR, { recursive: true });
    }
  }

  /**
   * Generate a comprehensive PDF report with multiple sections
   */
  async generateReport(
    sections: ReportSection[],
    options: PDFReportOptions = {}
  ): Promise<PDFReportResult> {
    let browser;
    
    try {
      const {
        title = 'تقرير النظام',
        subtitle,
        institutionName,
        dateRange,
        orientation = 'portrait',
        pageSize = 'A4',
        includeHeader = true,
        includeFooter = true,
        customCSS = ''
      } = options;

      // Generate HTML content
      const htmlContent = this.generateReportHTML(sections, {
        title,
        subtitle,
        institutionName,
        dateRange,
        includeHeader,
        includeFooter,
        customCSS
      });

      // Launch browser
      browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      });

      const page = await browser.newPage();
      
      // Set content
      await page.setContent(htmlContent, { waitUntil: 'networkidle0' });

      // Generate filename
      const timestamp = format(new Date(), 'yyyy-MM-dd_HH-mm-ss');
      const filename = `report_${timestamp}.pdf`;
      const filePath = join(PDFReportService.REPORTS_DIR, filename);

      // Generate PDF
      const pdfBuffer = await page.pdf({
        path: filePath,
        format: pageSize,
        landscape: orientation === 'landscape',
        printBackground: true,
        margin: {
          top: '20mm',
          right: '15mm',
          bottom: '20mm',
          left: '15mm'
        },
        displayHeaderFooter: includeHeader || includeFooter,
        headerTemplate: includeHeader ? this.getHeaderTemplate(title, institutionName) : '',
        footerTemplate: includeFooter ? this.getFooterTemplate() : ''
      });

      await browser.close();

      return {
        success: true,
        filePath,
        pageCount: await this.getPDFPageCount(filePath)
      };

    } catch (error) {
      if (browser) {
        await browser.close();
      }
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred'
      };
    }
  }

  /**
   * Generate KPI report PDF
   */
  async generateKPIReport(
    kpiData: any,
    institutionName: string,
    dateRange: { from: Date; to: Date }
  ): Promise<PDFReportResult> {
    const sections: ReportSection[] = [
      {
        title: 'مؤشرات الأداء الرئيسية',
        data: [
          { metric: 'إجمالي المبيعات', value: kpiData.totalSales || 0, unit: 'ج.م' },
          { metric: 'إجمالي المشتريات', value: kpiData.totalPurchases || 0, unit: 'ج.م' },
          { metric: 'إجمالي الإنتاج', value: kpiData.totalProduction || 0, unit: 'كجم' },
          { metric: 'رصيد الموردين', value: kpiData.supplierBalance || 0, unit: 'ج.م' },
          { metric: 'رصيد العملاء', value: kpiData.customerBalance || 0, unit: 'ج.م' },
          { metric: 'إجمالي المصروفات', value: kpiData.totalExpenses || 0, unit: 'ج.م' }
        ],
        columns: [
          { key: 'metric', label: 'المؤشر', width: '50%' },
          { key: 'value', label: 'القيمة', width: '30%', align: 'right' },
          { key: 'unit', label: 'الوحدة', width: '20%', align: 'center' }
        ]
      }
    ];

    if (kpiData.topProducts && kpiData.topProducts.length > 0) {
      sections.push({
        title: 'أفضل المنتجات مبيعاً',
        data: kpiData.topProducts,
        columns: [
          { key: 'name', label: 'اسم المنتج', width: '40%' },
          { key: 'quantity', label: 'الكمية المباعة', width: '30%', align: 'right' },
          { key: 'revenue', label: 'الإيراد', width: '30%', align: 'right' }
        ]
      });
    }

    if (kpiData.topSuppliers && kpiData.topSuppliers.length > 0) {
      sections.push({
        title: 'أكبر الموردين',
        data: kpiData.topSuppliers,
        columns: [
          { key: 'name', label: 'اسم المورد', width: '40%' },
          { key: 'totalPurchases', label: 'إجمالي المشتريات', width: '30%', align: 'right' },
          { key: 'balance', label: 'الرصيد المستحق', width: '30%', align: 'right' }
        ]
      });
    }

    return this.generateReport(sections, {
      title: 'تقرير مؤشرات الأداء الرئيسية',
      institutionName,
      dateRange,
      orientation: 'portrait'
    });
  }

  /**
   * Generate financial summary report
   */
  async generateFinancialReport(
    financialData: any,
    institutionName: string,
    dateRange: { from: Date; to: Date }
  ): Promise<PDFReportResult> {
    const sections: ReportSection[] = [
      {
        title: 'الملخص المالي',
        data: [
          { item: 'إجمالي الإيرادات', amount: financialData.totalRevenue || 0 },
          { item: 'إجمالي المصروفات', amount: financialData.totalExpenses || 0 },
          { item: 'صافي الربح', amount: (financialData.totalRevenue || 0) - (financialData.totalExpenses || 0) }
        ],
        columns: [
          { key: 'item', label: 'البند', width: '60%' },
          { key: 'amount', label: 'المبلغ (ج.م)', width: '40%', align: 'right' }
        ],
        summary: [
          { label: 'هامش الربح', value: `${financialData.profitMargin || 0}%` }
        ]
      }
    ];

    if (financialData.expensesByCategory && financialData.expensesByCategory.length > 0) {
      sections.push({
        title: 'المصروفات حسب الفئة',
        data: financialData.expensesByCategory,
        columns: [
          { key: 'category', label: 'الفئة', width: '50%' },
          { key: 'amount', label: 'المبلغ', width: '30%', align: 'right' },
          { key: 'percentage', label: 'النسبة', width: '20%', align: 'center' }
        ]
      });
    }

    return this.generateReport(sections, {
      title: 'التقرير المالي',
      institutionName,
      dateRange,
      orientation: 'portrait'
    });
  }

  /**
   * Generate HTML content for the report
   */
  private generateReportHTML(
    sections: ReportSection[],
    options: {
      title: string;
      subtitle?: string;
      institutionName?: string;
      dateRange?: { from: Date; to: Date };
      includeHeader: boolean;
      includeFooter: boolean;
      customCSS: string;
    }
  ): string {
    const { title, subtitle, institutionName, dateRange, customCSS } = options;

    const dateRangeText = dateRange 
      ? `من ${format(dateRange.from, 'yyyy/MM/dd')} إلى ${format(dateRange.to, 'yyyy/MM/dd')}`
      : '';

    return `
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${title}</title>
    <style>
        ${this.getDefaultCSS()}
        ${customCSS}
    </style>
</head>
<body>
    <div class="report-container">
        <div class="report-header">
            <h1 class="report-title">${title}</h1>
            ${subtitle ? `<h2 class="report-subtitle">${subtitle}</h2>` : ''}
            ${institutionName ? `<div class="institution-name">${institutionName}</div>` : ''}
            ${dateRangeText ? `<div class="date-range">${dateRangeText}</div>` : ''}
            <div class="generation-date">تاريخ إنشاء التقرير: ${format(new Date(), 'yyyy/MM/dd HH:mm')}</div>
        </div>

        ${sections.map(section => this.generateSectionHTML(section)).join('')}
    </div>
</body>
</html>`;
  }

  /**
   * Generate HTML for a report section
   */
  private generateSectionHTML(section: ReportSection): string {
    const { title, data, columns, summary } = section;

    let tableHTML = '';
    if (data && data.length > 0) {
      const cols = columns || this.inferColumns(data[0]);
      
      tableHTML = `
        <table class="data-table">
            <thead>
                <tr>
                    ${cols.map(col => `<th style="width: ${col.width || 'auto'}; text-align: ${col.align || 'right'}">${col.label}</th>`).join('')}
                </tr>
            </thead>
            <tbody>
                ${data.map(row => `
                    <tr>
                        ${cols.map(col => `<td style="text-align: ${col.align || 'right'}">${this.formatCellValue(row[col.key])}</td>`).join('')}
                    </tr>
                `).join('')}
            </tbody>
        </table>
      `;
    }

    let summaryHTML = '';
    if (summary && summary.length > 0) {
      summaryHTML = `
        <div class="section-summary">
            ${summary.map(item => `
                <div class="summary-item">
                    <span class="summary-label">${item.label}:</span>
                    <span class="summary-value">${item.value}</span>
                </div>
            `).join('')}
        </div>
      `;
    }

    return `
        <div class="report-section">
            <h3 class="section-title">${title}</h3>
            ${tableHTML}
            ${summaryHTML}
        </div>
    `;
  }

  /**
   * Infer columns from data object
   */
  private inferColumns(dataRow: any): { key: string; label: string; width?: string; align?: 'left' | 'center' | 'right' }[] {
    return Object.keys(dataRow).map(key => ({
      key,
      label: key,
      align: typeof dataRow[key] === 'number' ? 'right' : 'right'
    }));
  }

  /**
   * Format cell value for display
   */
  private formatCellValue(value: any): string {
    if (value === null || value === undefined) {
      return '';
    }
    
    if (typeof value === 'number') {
      return value.toLocaleString('ar-EG');
    }
    
    if (value instanceof Date) {
      return format(value, 'yyyy/MM/dd');
    }
    
    return String(value);
  }

  /**
   * Get default CSS styles for reports
   */
  private getDefaultCSS(): string {
    return `
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }

        body {
            font-family: 'Arial', sans-serif;
            font-size: 12px;
            line-height: 1.4;
            color: #333;
            direction: rtl;
        }

        .report-container {
            max-width: 100%;
            margin: 0 auto;
            padding: 20px;
        }

        .report-header {
            text-align: center;
            margin-bottom: 30px;
            border-bottom: 2px solid #333;
            padding-bottom: 20px;
        }

        .report-title {
            font-size: 24px;
            font-weight: bold;
            margin-bottom: 10px;
            color: #2c3e50;
        }

        .report-subtitle {
            font-size: 18px;
            color: #34495e;
            margin-bottom: 10px;
        }

        .institution-name {
            font-size: 16px;
            font-weight: bold;
            color: #27ae60;
            margin-bottom: 5px;
        }

        .date-range {
            font-size: 14px;
            color: #7f8c8d;
            margin-bottom: 5px;
        }

        .generation-date {
            font-size: 12px;
            color: #95a5a6;
        }

        .report-section {
            margin-bottom: 30px;
            page-break-inside: avoid;
        }

        .section-title {
            font-size: 18px;
            font-weight: bold;
            color: #2c3e50;
            margin-bottom: 15px;
            border-bottom: 1px solid #bdc3c7;
            padding-bottom: 5px;
        }

        .data-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 15px;
        }

        .data-table th,
        .data-table td {
            border: 1px solid #bdc3c7;
            padding: 8px;
            text-align: right;
        }

        .data-table th {
            background-color: #ecf0f1;
            font-weight: bold;
            color: #2c3e50;
        }

        .data-table tbody tr:nth-child(even) {
            background-color: #f8f9fa;
        }

        .data-table tbody tr:hover {
            background-color: #e8f4f8;
        }

        .section-summary {
            background-color: #f8f9fa;
            padding: 15px;
            border-radius: 5px;
            border-left: 4px solid #3498db;
        }

        .summary-item {
            display: flex;
            justify-content: space-between;
            margin-bottom: 5px;
        }

        .summary-label {
            font-weight: bold;
            color: #2c3e50;
        }

        .summary-value {
            color: #27ae60;
            font-weight: bold;
        }

        @media print {
            .report-container {
                padding: 0;
            }
            
            .report-section {
                page-break-inside: avoid;
            }
        }
    `;
  }

  /**
   * Get header template for PDF
   */
  private getHeaderTemplate(title: string, institutionName?: string): string {
    return `
        <div style="font-size: 10px; padding: 5px 15px; width: 100%; text-align: center; border-bottom: 1px solid #ccc;">
            <span style="font-weight: bold;">${title}</span>
            ${institutionName ? ` - ${institutionName}` : ''}
        </div>
    `;
  }

  /**
   * Get footer template for PDF
   */
  private getFooterTemplate(): string {
    return `
        <div style="font-size: 10px; padding: 5px 15px; width: 100%; text-align: center; border-top: 1px solid #ccc;">
            <span>صفحة <span class="pageNumber"></span> من <span class="totalPages"></span></span>
            <span style="float: left;">تم إنشاؤه بواسطة نظام إدارة مزارع الألبان</span>
        </div>
    `;
  }

  /**
   * Get PDF page count (simplified implementation)
   */
  private async getPDFPageCount(filePath: string): Promise<number> {
    // This is a simplified implementation
    // In a real scenario, you might want to use a PDF parsing library
    return 1;
  }

  /**
   * Get reports directory path
   */
  getReportsDirectory(): string {
    return PDFReportService.REPORTS_DIR;
  }
}

// Export singleton instance
export const pdfReportService = new PDFReportService();