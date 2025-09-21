import { PDFReportService, ReportSection } from '../pdf-report';
import { existsSync } from 'fs';

// Mock puppeteer
jest.mock('puppeteer', () => ({
  launch: jest.fn(() => Promise.resolve({
    newPage: jest.fn(() => Promise.resolve({
      setContent: jest.fn(() => Promise.resolve()),
      pdf: jest.fn(() => Promise.resolve(Buffer.from('fake pdf content'))),
    })),
    close: jest.fn(() => Promise.resolve()),
  })),
}));

describe('PDFReportService', () => {
  let pdfReportService: PDFReportService;

  beforeEach(() => {
    pdfReportService = new PDFReportService();
  });

  describe('generateReport', () => {
    it('should generate a PDF report with multiple sections', async () => {
      const sections: ReportSection[] = [
        {
          title: 'مؤشرات الأداء الرئيسية',
          data: [
            { metric: 'إجمالي المبيعات', value: 50000, unit: 'ج.م' },
            { metric: 'إجمالي المشتريات', value: 30000, unit: 'ج.م' }
          ],
          columns: [
            { key: 'metric', label: 'المؤشر', width: '50%' },
            { key: 'value', label: 'القيمة', width: '30%', align: 'right' },
            { key: 'unit', label: 'الوحدة', width: '20%', align: 'center' }
          ]
        },
        {
          title: 'أفضل المنتجات',
          data: [
            { name: 'حليب طازج', quantity: 1000, revenue: 25000 },
            { name: 'جبن أبيض', quantity: 500, revenue: 15000 }
          ],
          summary: [
            { label: 'إجمالي الإيراد', value: '40000 ج.م' }
          ]
        }
      ];

      const result = await pdfReportService.generateReport(sections, {
        title: 'تقرير اختبار',
        institutionName: 'مصنع الألبان التجريبي',
        dateRange: {
          from: new Date('2024-01-01'),
          to: new Date('2024-01-31')
        }
      });

      expect(result.success).toBe(true);
      expect(result.filePath).toBeDefined();
      expect(result.pageCount).toBeDefined();
    });

    it('should handle empty sections gracefully', async () => {
      const sections: ReportSection[] = [];

      const result = await pdfReportService.generateReport(sections, {
        title: 'تقرير فارغ'
      });

      expect(result.success).toBe(true);
    });

    it('should handle sections with no data', async () => {
      const sections: ReportSection[] = [
        {
          title: 'قسم فارغ',
          data: []
        }
      ];

      const result = await pdfReportService.generateReport(sections, {
        title: 'تقرير مع قسم فارغ'
      });

      expect(result.success).toBe(true);
    });

    it('should apply custom CSS when provided', async () => {
      const sections: ReportSection[] = [
        {
          title: 'اختبار CSS',
          data: [{ test: 'value' }]
        }
      ];

      const customCSS = `
        .report-title {
          color: red;
          font-size: 30px;
        }
      `;

      const result = await pdfReportService.generateReport(sections, {
        title: 'تقرير مع CSS مخصص',
        customCSS
      });

      expect(result.success).toBe(true);
    });

    it('should handle different orientations and page sizes', async () => {
      const sections: ReportSection[] = [
        {
          title: 'اختبار التخطيط',
          data: [{ test: 'value' }]
        }
      ];

      const result = await pdfReportService.generateReport(sections, {
        title: 'تقرير أفقي',
        orientation: 'landscape',
        pageSize: 'A3'
      });

      expect(result.success).toBe(true);
    });
  });

  describe('generateKPIReport', () => {
    it('should generate KPI report with proper data', async () => {
      const kpiData = {
        totalSales: 100000,
        totalPurchases: 60000,
        totalProduction: 5000,
        supplierBalance: 15000,
        customerBalance: 8000,
        totalExpenses: 25000,
        topProducts: [
          { name: 'حليب طازج', quantity: 2000, revenue: 50000 },
          { name: 'جبن أبيض', quantity: 1000, revenue: 30000 }
        ],
        topSuppliers: [
          { name: 'مزرعة الأمل', totalPurchases: 40000, balance: 10000 },
          { name: 'مزرعة النور', totalPurchases: 20000, balance: 5000 }
        ]
      };

      const result = await pdfReportService.generateKPIReport(
        kpiData,
        'مصنع الألبان الرئيسي',
        {
          from: new Date('2024-01-01'),
          to: new Date('2024-01-31')
        }
      );

      expect(result.success).toBe(true);
      expect(result.filePath).toBeDefined();
    });

    it('should handle KPI data with missing optional fields', async () => {
      const kpiData = {
        totalSales: 50000,
        totalPurchases: 30000,
        totalProduction: 2000
        // Missing optional fields like topProducts, topSuppliers
      };

      const result = await pdfReportService.generateKPIReport(
        kpiData,
        'مصنع صغير',
        {
          from: new Date('2024-01-01'),
          to: new Date('2024-01-31')
        }
      );

      expect(result.success).toBe(true);
    });
  });

  describe('generateFinancialReport', () => {
    it('should generate financial report with complete data', async () => {
      const financialData = {
        totalRevenue: 150000,
        totalExpenses: 100000,
        profitMargin: 33.33,
        expensesByCategory: [
          { category: 'مواد خام', amount: 60000, percentage: 60 },
          { category: 'رواتب', amount: 25000, percentage: 25 },
          { category: 'مصروفات عامة', amount: 15000, percentage: 15 }
        ]
      };

      const result = await pdfReportService.generateFinancialReport(
        financialData,
        'مصنع الألبان المتقدم',
        {
          from: new Date('2024-01-01'),
          to: new Date('2024-03-31')
        }
      );

      expect(result.success).toBe(true);
      expect(result.filePath).toBeDefined();
    });

    it('should handle financial data with zero values', async () => {
      const financialData = {
        totalRevenue: 0,
        totalExpenses: 0,
        profitMargin: 0,
        expensesByCategory: []
      };

      const result = await pdfReportService.generateFinancialReport(
        financialData,
        'مصنع جديد',
        {
          from: new Date('2024-01-01'),
          to: new Date('2024-01-31')
        }
      );

      expect(result.success).toBe(true);
    });
  });

  describe('HTML generation', () => {
    it('should generate proper HTML structure', () => {
      const pdfReportServiceAny = pdfReportService as any;
      
      const sections: ReportSection[] = [
        {
          title: 'اختبار HTML',
          data: [
            { name: 'منتج 1', price: 100 },
            { name: 'منتج 2', price: 200 }
          ]
        }
      ];

      const html = pdfReportServiceAny.generateReportHTML(sections, {
        title: 'تقرير اختبار',
        institutionName: 'مؤسسة تجريبية',
        includeHeader: true,
        includeFooter: true,
        customCSS: ''
      });

      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('dir="rtl"');
      expect(html).toContain('lang="ar"');
      expect(html).toContain('تقرير اختبار');
      expect(html).toContain('مؤسسة تجريبية');
      expect(html).toContain('اختبار HTML');
    });

    it('should handle sections without columns', () => {
      const pdfReportServiceAny = pdfReportService as any;
      
      const section: ReportSection = {
        title: 'قسم بسيط',
        data: [{ field1: 'value1', field2: 'value2' }]
      };

      const html = pdfReportServiceAny.generateSectionHTML(section);

      expect(html).toContain('قسم بسيط');
      expect(html).toContain('value1');
      expect(html).toContain('value2');
    });

    it('should format cell values correctly', () => {
      const pdfReportServiceAny = pdfReportService as any;
      
      expect(pdfReportServiceAny.formatCellValue(null)).toBe('');
      expect(pdfReportServiceAny.formatCellValue(undefined)).toBe('');
      expect(pdfReportServiceAny.formatCellValue(1234.56)).toBe('1,234.56');
      expect(pdfReportServiceAny.formatCellValue(new Date('2024-01-01'))).toContain('2024');
      expect(pdfReportServiceAny.formatCellValue('test string')).toBe('test string');
    });
  });

  describe('error handling', () => {
    it('should handle puppeteer launch errors', async () => {
      // Mock puppeteer to throw an error
      const puppeteer = require('puppeteer');
      puppeteer.launch.mockRejectedValueOnce(new Error('Failed to launch browser'));

      const sections: ReportSection[] = [
        { title: 'Test', data: [{ test: 'value' }] }
      ];

      const result = await pdfReportService.generateReport(sections);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Failed to launch browser');
    });

    it('should handle PDF generation errors', async () => {
      // Mock puppeteer page.pdf to throw an error
      const puppeteer = require('puppeteer');
      const mockPage = {
        setContent: jest.fn(() => Promise.resolve()),
        pdf: jest.fn(() => Promise.reject(new Error('PDF generation failed')))
      };
      const mockBrowser = {
        newPage: jest.fn(() => Promise.resolve(mockPage)),
        close: jest.fn(() => Promise.resolve())
      };
      puppeteer.launch.mockResolvedValueOnce(mockBrowser);

      const sections: ReportSection[] = [
        { title: 'Test', data: [{ test: 'value' }] }
      ];

      const result = await pdfReportService.generateReport(sections);

      expect(result.success).toBe(false);
      expect(result.error).toBe('PDF generation failed');
      expect(mockBrowser.close).toHaveBeenCalled();
    });
  });

  describe('utility methods', () => {
    it('should infer columns from data correctly', () => {
      const pdfReportServiceAny = pdfReportService as any;
      
      const dataRow = {
        name: 'Product Name',
        price: 100,
        quantity: 50
      };

      const columns = pdfReportServiceAny.inferColumns(dataRow);

      expect(columns).toHaveLength(3);
      expect(columns[0]).toEqual({ key: 'name', label: 'name', align: 'right' });
      expect(columns[1]).toEqual({ key: 'price', label: 'price', align: 'right' });
      expect(columns[2]).toEqual({ key: 'quantity', label: 'quantity', align: 'right' });
    });

    it('should get reports directory path', () => {
      const reportsDir = pdfReportService.getReportsDirectory();
      expect(reportsDir).toBe('data/reports');
    });
  });
});