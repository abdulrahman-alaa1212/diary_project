import { ExportService } from '../export';
import { existsSync, unlinkSync } from 'fs';

describe('Export Examples and Documentation', () => {
  let exportService: ExportService;

  beforeAll(() => {
    exportService = new ExportService();
  });

  afterEach(() => {
    // Clean up example files
    const exampleFiles = [
      'data/exports/dairy_products_example.xlsx',
      'data/exports/supplier_statement_example.csv',
      'data/exports/financial_summary_example.xlsx'
    ];

    exampleFiles.forEach(file => {
      if (existsSync(file)) {
        try {
          unlinkSync(file);
        } catch (error) {
          console.warn(`Failed to delete example file ${file}:`, error);
        }
      }
    });
  });

  describe('Dairy ERP Export Examples', () => {
    it('should export dairy products inventory report', async () => {
      // Example: Exporting current inventory of dairy products
      const inventoryData = [
        {
          product_id: 'PRD-001',
          product_name: 'حليب طازج كامل الدسم',
          category: 'منتجات الألبان الطازجة',
          current_stock: 2500,
          unit: 'لتر',
          cost_per_unit: 22.50,
          total_value: 56250,
          expiry_date: new Date('2024-02-15'),
          supplier: 'مزرعة الأمل',
          location: 'مخزن التبريد الرئيسي',
          batch_number: 'BTH-20240115-001',
          quality_grade: 'ممتاز'
        },
        {
          product_id: 'PRD-002',
          product_name: 'جبن أبيض طري',
          category: 'منتجات الجبن',
          current_stock: 180,
          unit: 'كجم',
          cost_per_unit: 55.00,
          total_value: 9900,
          expiry_date: new Date('2024-03-01'),
          supplier: 'مصنع الجبن التقليدي',
          location: 'مخزن الجبن',
          batch_number: 'BTH-20240118-002',
          quality_grade: 'جيد جداً'
        },
        {
          product_id: 'PRD-003',
          product_name: 'زبدة طبيعية',
          category: 'منتجات الزبدة',
          current_stock: 95,
          unit: 'كجم',
          cost_per_unit: 75.00,
          total_value: 7125,
          expiry_date: new Date('2024-04-10'),
          supplier: 'مزرعة النور',
          location: 'مخزن المنتجات المصنعة',
          batch_number: 'BTH-20240120-003',
          quality_grade: 'ممتاز'
        }
      ];

      const result = await exportService.exportToExcel(inventoryData, {
        filename: 'dairy_products_example.xlsx',
        sheetName: 'جرد المنتجات',
        includeHeaders: true,
        dateFormat: 'yyyy/MM/dd'
      });

      expect(result.success).toBe(true);
      expect(result.recordCount).toBe(3);
      
      console.log('✅ Dairy Products Inventory Export Example:');
      console.log(`   File: ${result.filePath}`);
      console.log(`   Records: ${result.recordCount}`);
      console.log(`   Contains: Product inventory with Arabic names, expiry dates, and quality grades`);
    });

    it('should export supplier financial statement', async () => {
      // Example: Exporting supplier account statement
      const supplierStatement = [
        {
          transaction_date: new Date('2024-01-05'),
          transaction_type: 'مشتريات',
          invoice_number: 'INV-2024-001',
          description: 'حليب طازج - 1000 لتر',
          debit_amount: 25000,
          credit_amount: 0,
          balance: 25000,
          payment_status: 'مستحق',
          due_date: new Date('2024-02-05')
        },
        {
          transaction_date: new Date('2024-01-10'),
          transaction_type: 'دفع',
          invoice_number: 'PAY-2024-001',
          description: 'دفعة جزئية',
          debit_amount: 0,
          credit_amount: 15000,
          balance: 10000,
          payment_status: 'مدفوع جزئياً',
          due_date: null
        },
        {
          transaction_date: new Date('2024-01-15'),
          transaction_type: 'مشتريات',
          invoice_number: 'INV-2024-002',
          description: 'كريمة طبيعية - 200 كجم',
          debit_amount: 18000,
          credit_amount: 0,
          balance: 28000,
          payment_status: 'مستحق',
          due_date: new Date('2024-02-15')
        }
      ];

      const result = await exportService.exportToCSV(supplierStatement, {
        filename: 'supplier_statement_example.csv',
        includeHeaders: true,
        dateFormat: 'yyyy/MM/dd'
      });

      expect(result.success).toBe(true);
      expect(result.recordCount).toBe(3);
      
      console.log('✅ Supplier Statement Export Example:');
      console.log(`   File: ${result.filePath}`);
      console.log(`   Records: ${result.recordCount}`);
      console.log(`   Contains: Supplier transactions with Arabic descriptions and payment status`);
    });

    it('should export comprehensive financial summary', async () => {
      // Example: Multi-sheet financial summary export
      const datasets = [
        {
          data: [
            { month: 'يناير 2024', revenue: 150000, expenses: 120000, profit: 30000, margin: '20%' },
            { month: 'فبراير 2024', revenue: 180000, expenses: 140000, profit: 40000, margin: '22.2%' },
            { month: 'مارس 2024', revenue: 165000, expenses: 130000, profit: 35000, margin: '21.2%' }
          ],
          sheetName: 'الملخص الشهري'
        },
        {
          data: [
            { category: 'مواد خام', amount: 180000, percentage: '45%', budget: 200000, variance: -20000 },
            { category: 'رواتب وأجور', amount: 120000, percentage: '30%', budget: 115000, variance: 5000 },
            { category: 'مصروفات تشغيلية', amount: 60000, percentage: '15%', budget: 65000, variance: -5000 },
            { category: 'مصروفات إدارية', amount: 40000, percentage: '10%', budget: 45000, variance: -5000 }
          ],
          sheetName: 'تحليل المصروفات'
        },
        {
          data: [
            { product: 'حليب طازج', sales_volume: 15000, revenue: 375000, cost: 300000, profit: 75000 },
            { product: 'جبن أبيض', sales_volume: 2500, revenue: 150000, cost: 100000, profit: 50000 },
            { product: 'زبدة طبيعية', sales_volume: 800, revenue: 64000, cost: 40000, profit: 24000 },
            { product: 'كريمة طازجة', sales_volume: 1200, revenue: 48000, cost: 30000, profit: 18000 }
          ],
          sheetName: 'أداء المنتجات'
        }
      ];

      const result = await exportService.exportMultiSheetExcel(
        datasets,
        'financial_summary_example.xlsx'
      );

      expect(result.success).toBe(true);
      expect(result.recordCount).toBe(11); // Total across all sheets (3+4+4)
      
      console.log('✅ Financial Summary Export Example:');
      console.log(`   File: ${result.filePath}`);
      console.log(`   Total Records: ${result.recordCount}`);
      console.log(`   Sheets: 3 (Monthly Summary, Expense Analysis, Product Performance)`);
      console.log(`   Contains: Comprehensive financial data with Arabic labels and calculations`);
    });
  });

  describe('Export Best Practices Examples', () => {
    it('should demonstrate proper date formatting for Arabic reports', async () => {
      const dateFormattingExample = [
        {
          transaction_id: 'TXN-001',
          hijri_date: 'محرم 1445',
          gregorian_date: new Date('2024-01-15'),
          description: 'مثال على تنسيق التواريخ',
          amount: 1500
        }
      ];

      const result = await exportService.exportToExcel(dateFormattingExample, {
        filename: 'date_formatting_example.xlsx',
        dateFormat: 'yyyy/MM/dd'
      });

      expect(result.success).toBe(true);
      
      // Clean up
      if (result.filePath && existsSync(result.filePath)) {
        unlinkSync(result.filePath);
      }
    });

    it('should demonstrate handling of large numeric values', async () => {
      const largeNumbersExample = [
        {
          description: 'إجمالي المبيعات السنوية',
          amount: 2500000.75,
          formatted_amount: '2,500,000.75 ج.م'
        },
        {
          description: 'إجمالي المشتريات',
          amount: 1800000.50,
          formatted_amount: '1,800,000.50 ج.م'
        }
      ];

      const result = await exportService.exportToExcel(largeNumbersExample, {
        filename: 'large_numbers_example.xlsx'
      });

      expect(result.success).toBe(true);
      
      // Clean up
      if (result.filePath && existsSync(result.filePath)) {
        unlinkSync(result.filePath);
      }
    });
  });
});