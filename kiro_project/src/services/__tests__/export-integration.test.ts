import { ExportService } from '../export';
import { PDFReportService } from '../pdf-report';
import { existsSync, unlinkSync } from 'fs';

describe('Export Integration Tests', () => {
  let exportService: ExportService;
  let pdfReportService: PDFReportService;

  beforeAll(() => {
    exportService = new ExportService();
    pdfReportService = new PDFReportService();
  });

  afterEach(() => {
    // Clean up test files
    const testFiles = [
      'data/exports/integration_test.xlsx',
      'data/exports/integration_test.csv',
      'data/reports/integration_test.pdf'
    ];

    testFiles.forEach(file => {
      if (existsSync(file)) {
        try {
          unlinkSync(file);
        } catch (error) {
          console.warn(`Failed to delete test file ${file}:`, error);
        }
      }
    });
  });

  describe('Complete Export Workflow', () => {
    it('should export sample dairy data to Excel', async () => {
      const sampleData = [
        {
          id: 1,
          product_name: 'حليب طازج',
          category: 'raw_milk',
          quantity: 1000,
          unit: 'لتر',
          price_per_unit: 25,
          total_value: 25000,
          supplier: 'مزرعة الأمل',
          date: new Date('2024-01-15'),
          status: 'received'
        },
        {
          id: 2,
          product_name: 'جبن أبيض',
          category: 'cheese',
          quantity: 500,
          unit: 'كجم',
          price_per_unit: 60,
          total_value: 30000,
          supplier: 'مصنع الجبن المحلي',
          date: new Date('2024-01-16'),
          status: 'produced'
        },
        {
          id: 3,
          product_name: 'زبدة طبيعية',
          category: 'butter',
          quantity: 200,
          unit: 'كجم',
          price_per_unit: 80,
          total_value: 16000,
          supplier: 'مزرعة النور',
          date: new Date('2024-01-17'),
          status: 'sold'
        }
      ];

      const result = await exportService.exportToExcel(sampleData, {
        filename: 'integration_test.xlsx',
        sheetName: 'منتجات الألبان',
        includeHeaders: true,
        dateFormat: 'yyyy/MM/dd'
      });

      expect(result.success).toBe(true);
      expect(result.recordCount).toBe(3);
      expect(result.filePath).toBeDefined();
      expect(existsSync(result.filePath!)).toBe(true);
    });

    it('should export sample dairy data to CSV', async () => {
      const sampleData = [
        {
          supplier_name: 'مزرعة الأمل',
          total_purchases: 150000,
          total_paid: 120000,
          balance: 30000,
          last_purchase_date: new Date('2024-01-20')
        },
        {
          supplier_name: 'مزرعة النور',
          total_purchases: 80000,
          total_paid: 80000,
          balance: 0,
          last_purchase_date: new Date('2024-01-18')
        }
      ];

      const result = await exportService.exportToCSV(sampleData, {
        filename: 'integration_test.csv',
        includeHeaders: true
      });

      expect(result.success).toBe(true);
      expect(result.recordCount).toBe(2);
      expect(result.filePath).toBeDefined();
      expect(existsSync(result.filePath!)).toBe(true);
    });

    it('should export multi-sheet Excel with different data types', async () => {
      const datasets = [
        {
          data: [
            { product: 'حليب', quantity: 1000, price: 25 },
            { product: 'جبن', quantity: 500, price: 60 }
          ],
          sheetName: 'المنتجات'
        },
        {
          data: [
            { supplier: 'مزرعة الأمل', balance: 30000 },
            { supplier: 'مزرعة النور', balance: 0 }
          ],
          sheetName: 'الموردين'
        },
        {
          data: [
            { expense_type: 'رواتب', amount: 50000, date: new Date('2024-01-01') },
            { expense_type: 'كهرباء', amount: 15000, date: new Date('2024-01-02') }
          ],
          sheetName: 'المصروفات'
        }
      ];

      const result = await exportService.exportMultiSheetExcel(
        datasets,
        'integration_test_multi.xlsx'
      );

      expect(result.success).toBe(true);
      expect(result.recordCount).toBe(6); // Total across all sheets
      expect(result.filePath).toBeDefined();
      expect(existsSync(result.filePath!)).toBe(true);

      // Clean up
      if (result.filePath && existsSync(result.filePath)) {
        unlinkSync(result.filePath);
      }
    });

    it('should handle Arabic text correctly in exports', async () => {
      const arabicData = [
        {
          اسم_المنتج: 'حليب طازج كامل الدسم',
          الفئة: 'منتجات الألبان الطازجة',
          الكمية: 1500,
          الوحدة: 'لتر',
          السعر: 28.50,
          المورد: 'مزرعة الأمل للألبان الطبيعية',
          التاريخ: new Date('2024-01-20'),
          الملاحظات: 'منتج عالي الجودة - تم فحصه معملياً'
        },
        {
          اسم_المنتج: 'جبن أبيض طري',
          الفئة: 'منتجات الجبن المحلية',
          الكمية: 750,
          الوحدة: 'كيلوجرام',
          السعر: 65.00,
          المورد: 'مصنع الجبن التقليدي',
          التاريخ: new Date('2024-01-21'),
          الملاحظات: 'مصنوع من حليب طبيعي 100%'
        }
      ];

      const result = await exportService.exportToExcel(arabicData, {
        filename: 'arabic_test.xlsx',
        sheetName: 'البيانات العربية'
      });

      expect(result.success).toBe(true);
      expect(result.recordCount).toBe(2);

      // Clean up
      if (result.filePath && existsSync(result.filePath)) {
        unlinkSync(result.filePath);
      }
    });

    it('should handle large dataset efficiently', async () => {
      // Generate a realistic dairy dataset
      const largeDataset = Array.from({ length: 2000 }, (_, i) => ({
        transaction_id: `TXN-${String(i + 1).padStart(6, '0')}`,
        date: new Date(2024, 0, 1 + (i % 365)),
        product_name: `منتج ${i % 10 + 1}`,
        category: ['raw_milk', 'cheese', 'butter', 'cream'][i % 4],
        quantity: Math.floor(Math.random() * 1000) + 100,
        unit: ['لتر', 'كجم', 'جرام'][i % 3],
        unit_price: Math.round((Math.random() * 100 + 10) * 100) / 100,
        total_amount: 0, // Will be calculated
        supplier_id: `SUP-${String((i % 20) + 1).padStart(3, '0')}`,
        supplier_name: `مورد ${(i % 20) + 1}`,
        status: ['pending', 'received', 'processed', 'sold'][i % 4],
        notes: i % 5 === 0 ? `ملاحظة خاصة للمعاملة ${i + 1}` : null
      }));

      // Calculate total amounts
      largeDataset.forEach(item => {
        item.total_amount = Math.round(item.quantity * item.unit_price * 100) / 100;
      });

      const startTime = Date.now();
      const result = await exportService.exportToExcel(largeDataset, {
        filename: 'large_dataset_test.xlsx',
        sheetName: 'معاملات كبيرة'
      });
      const processingTime = Date.now() - startTime;

      expect(result.success).toBe(true);
      expect(result.recordCount).toBe(2000);
      expect(processingTime).toBeLessThan(15000); // Should complete within 15 seconds

      // Clean up
      if (result.filePath && existsSync(result.filePath)) {
        unlinkSync(result.filePath);
      }
    });
  });

  describe('Error Scenarios', () => {
    it('should handle mixed data types gracefully', async () => {
      const mixedData = [
        {
          id: 1,
          name: 'Valid Product',
          price: 100,
          metadata: { category: 'dairy', fresh: true },
          tags: ['milk', 'organic'],
          created_at: new Date(),
          updated_at: null
        },
        {
          id: 2,
          name: 'Another Product',
          price: 'invalid_price', // Invalid price type
          metadata: null,
          tags: undefined,
          created_at: 'invalid_date',
          updated_at: new Date()
        }
      ];

      const result = await exportService.exportToExcel(mixedData, {
        filename: 'mixed_data_test.xlsx'
      });

      expect(result.success).toBe(true);
      expect(result.recordCount).toBe(2);

      // Clean up
      if (result.filePath && existsSync(result.filePath)) {
        unlinkSync(result.filePath);
      }
    });

    it('should handle empty and null datasets', async () => {
      const emptyResult = await exportService.exportToExcel([]);
      expect(emptyResult.success).toBe(false);
      expect(emptyResult.error).toBe('No data provided for export');

      const nullResult = await exportService.exportToExcel(null as any);
      expect(nullResult.success).toBe(false);
    });
  });

  describe('Performance Tests', () => {
    it('should export data within acceptable time limits', async () => {
      const testSizes = [100, 500, 1000];

      for (const size of testSizes) {
        const data = Array.from({ length: size }, (_, i) => ({
          id: i + 1,
          name: `Product ${i + 1}`,
          price: Math.random() * 100,
          date: new Date()
        }));

        const startTime = Date.now();
        const result = await exportService.exportToExcel(data, {
          filename: `performance_test_${size}.xlsx`
        });
        const processingTime = Date.now() - startTime;

        expect(result.success).toBe(true);
        expect(result.recordCount).toBe(size);
        expect(processingTime).toBeLessThan(size * 10); // Max 10ms per record

        // Clean up
        if (result.filePath && existsSync(result.filePath)) {
          unlinkSync(result.filePath);
        }
      }
    });
  });
});