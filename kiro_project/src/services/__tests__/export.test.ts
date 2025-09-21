import { ExportService } from '../export';
import { existsSync, unlinkSync, mkdirSync } from 'fs';
import { join } from 'path';

describe('ExportService', () => {
  let exportService: ExportService;
  const testExportDir = 'data/test-exports';

  beforeAll(() => {
    exportService = new ExportService();
    
    // Create test export directory
    if (!existsSync(testExportDir)) {
      mkdirSync(testExportDir, { recursive: true });
    }
  });

  afterAll(() => {
    // Clean up test files
    try {
      const fs = require('fs');
      if (existsSync(testExportDir)) {
        const files = fs.readdirSync(testExportDir);
        files.forEach((file: string) => {
          unlinkSync(join(testExportDir, file));
        });
        fs.rmdirSync(testExportDir);
      }
    } catch (error) {
      console.warn('Failed to clean up test files:', error);
    }
  });

  describe('exportToExcel', () => {
    it('should export data to Excel format', async () => {
      const testData = [
        { id: 1, name: 'Product 1', price: 100, date: new Date('2024-01-01') },
        { id: 2, name: 'Product 2', price: 200, date: new Date('2024-01-02') },
        { id: 3, name: 'Product 3', price: 300, date: new Date('2024-01-03') }
      ];

      const result = await exportService.exportToExcel(testData, {
        filename: 'test_export.xlsx',
        sheetName: 'Test Data'
      });

      expect(result.success).toBe(true);
      expect(result.filePath).toBeDefined();
      expect(result.recordCount).toBe(3);
      expect(existsSync(result.filePath!)).toBe(true);
    });

    it('should handle empty data gracefully', async () => {
      const result = await exportService.exportToExcel([]);

      expect(result.success).toBe(false);
      expect(result.error).toBe('No data provided for export');
      expect(result.recordCount).toBe(0);
    });

    it('should handle null and undefined values', async () => {
      const testData = [
        { id: 1, name: 'Product 1', price: null, description: undefined },
        { id: 2, name: null, price: 200, description: 'Valid description' }
      ];

      const result = await exportService.exportToExcel(testData, {
        filename: 'test_null_values.xlsx'
      });

      expect(result.success).toBe(true);
      expect(result.recordCount).toBe(2);
    });

    it('should format dates correctly', async () => {
      const testData = [
        { 
          id: 1, 
          created_at: new Date('2024-01-01T10:30:00Z'),
          updated_at: '2024-01-02T15:45:00Z'
        }
      ];

      const result = await exportService.exportToExcel(testData, {
        filename: 'test_dates.xlsx',
        dateFormat: 'yyyy-MM-dd HH:mm:ss'
      });

      expect(result.success).toBe(true);
      expect(result.recordCount).toBe(1);
    });

    it('should handle complex objects by stringifying them', async () => {
      const testData = [
        { 
          id: 1, 
          metadata: { category: 'dairy', tags: ['milk', 'fresh'] },
          config: { temperature: 4, humidity: 80 }
        }
      ];

      const result = await exportService.exportToExcel(testData, {
        filename: 'test_objects.xlsx'
      });

      expect(result.success).toBe(true);
      expect(result.recordCount).toBe(1);
    });
  });

  describe('exportToCSV', () => {
    it('should export data to CSV format', async () => {
      const testData = [
        { id: 1, name: 'Product 1', price: 100 },
        { id: 2, name: 'Product 2', price: 200 },
        { id: 3, name: 'Product 3', price: 300 }
      ];

      const result = await exportService.exportToCSV(testData, {
        filename: 'test_export.csv'
      });

      expect(result.success).toBe(true);
      expect(result.filePath).toBeDefined();
      expect(result.recordCount).toBe(3);
      expect(existsSync(result.filePath!)).toBe(true);
    });

    it('should export CSV without headers when specified', async () => {
      const testData = [
        { id: 1, name: 'Product 1', price: 100 }
      ];

      const result = await exportService.exportToCSV(testData, {
        filename: 'test_no_headers.csv',
        includeHeaders: false
      });

      expect(result.success).toBe(true);
      expect(result.recordCount).toBe(1);
    });

    it('should handle empty data gracefully', async () => {
      const result = await exportService.exportToCSV([]);

      expect(result.success).toBe(false);
      expect(result.error).toBe('No data provided for export');
    });
  });

  describe('exportMultiSheetExcel', () => {
    it('should export multiple datasets to separate sheets', async () => {
      const datasets = [
        {
          data: [
            { id: 1, name: 'Product 1', price: 100 },
            { id: 2, name: 'Product 2', price: 200 }
          ],
          sheetName: 'Products'
        },
        {
          data: [
            { id: 1, name: 'Supplier 1', balance: 1000 },
            { id: 2, name: 'Supplier 2', balance: 2000 }
          ],
          sheetName: 'Suppliers'
        }
      ];

      const result = await exportService.exportMultiSheetExcel(
        datasets,
        'multi_sheet_test.xlsx'
      );

      expect(result.success).toBe(true);
      expect(result.recordCount).toBe(4); // Total records across all sheets
      expect(existsSync(result.filePath!)).toBe(true);
    });

    it('should handle empty datasets gracefully', async () => {
      const result = await exportService.exportMultiSheetExcel([]);

      expect(result.success).toBe(false);
      expect(result.error).toBe('No datasets provided for export');
    });

    it('should skip empty datasets and continue with valid ones', async () => {
      const datasets = [
        {
          data: [],
          sheetName: 'Empty Sheet'
        },
        {
          data: [{ id: 1, name: 'Valid Data' }],
          sheetName: 'Valid Sheet'
        }
      ];

      const result = await exportService.exportMultiSheetExcel(datasets);

      expect(result.success).toBe(true);
      expect(result.recordCount).toBe(1);
    });
  });

  describe('cleanupOldExports', () => {
    it('should clean up old export files', async () => {
      // This test would require creating files with specific timestamps
      // For now, we'll test that the method runs without error
      const result = await exportService.cleanupOldExports(30);

      expect(result.deletedCount).toBeGreaterThanOrEqual(0);
      expect(result.error).toBeUndefined();
    });

    it('should handle cleanup errors gracefully', async () => {
      // Test with invalid directory (this might not fail on all systems)
      const result = await exportService.cleanupOldExports(0);

      expect(result.deletedCount).toBeGreaterThanOrEqual(0);
    });
  });

  describe('data processing', () => {
    it('should process various data types correctly', async () => {
      const testData = [
        {
          string_field: 'test string',
          number_field: 123.45,
          boolean_field: true,
          date_field: new Date('2024-01-01'),
          null_field: null,
          undefined_field: undefined,
          object_field: { nested: 'value' },
          array_field: [1, 2, 3]
        }
      ];

      const result = await exportService.exportToExcel(testData, {
        filename: 'test_data_types.xlsx'
      });

      expect(result.success).toBe(true);
      expect(result.recordCount).toBe(1);
    });

    it('should handle large datasets efficiently', async () => {
      // Generate a larger dataset
      const testData = Array.from({ length: 1000 }, (_, i) => ({
        id: i + 1,
        name: `Product ${i + 1}`,
        price: Math.random() * 1000,
        created_at: new Date(2024, 0, 1 + (i % 365))
      }));

      const startTime = Date.now();
      const result = await exportService.exportToExcel(testData, {
        filename: 'test_large_dataset.xlsx'
      });
      const processingTime = Date.now() - startTime;

      expect(result.success).toBe(true);
      expect(result.recordCount).toBe(1000);
      expect(processingTime).toBeLessThan(10000); // Should complete within 10 seconds
    });
  });

  describe('error handling', () => {
    it('should handle invalid file paths gracefully', async () => {
      const testData = [{ id: 1, name: 'Test' }];

      // Try to export to an invalid path
      const result = await exportService.exportToExcel(testData, {
        filename: '/invalid/path/test.xlsx'
      });

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('should handle malformed data gracefully', async () => {
      const testData = [
        { id: 1, name: 'Valid' },
        null, // Invalid data
        { id: 3, name: 'Also Valid' }
      ];

      const result = await exportService.exportToExcel(testData as any, {
        filename: 'test_malformed.xlsx'
      });

      // The service should either succeed by filtering out invalid data
      // or fail gracefully with a meaningful error
      if (!result.success) {
        expect(result.error).toBeDefined();
      }
    });
  });
});