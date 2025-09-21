import { BatchExportService } from '../batch-export';
import { DatabaseService } from '../../lib/database';

// Mock the export service
jest.mock('../export', () => ({
  ExportService: jest.fn().mockImplementation(() => ({
    exportToExcel: jest.fn().mockResolvedValue({
      success: true,
      filePath: 'test.xlsx',
      recordCount: 100
    }),
    exportToCSV: jest.fn().mockResolvedValue({
      success: true,
      filePath: 'test.csv',
      recordCount: 100
    }),
    exportMultiSheetExcel: jest.fn().mockResolvedValue({
      success: true,
      filePath: 'test.xlsx',
      recordCount: 100
    })
  }))
}));

describe('BatchExportService', () => {
  let batchExportService: BatchExportService;
  let mockDb: jest.Mocked<DatabaseService>;

  beforeEach(() => {
    // Create mock database
    mockDb = {
      executeScalar: jest.fn(),
      executeQuery: jest.fn(),
      executeNonQuery: jest.fn(),
      beginTransaction: jest.fn(),
      commitTransaction: jest.fn(),
      rollbackTransaction: jest.fn(),
      prepare: jest.fn()
    } as any;
    
    batchExportService = new BatchExportService(mockDb);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('exportLargeDataset', () => {
    it('should export large dataset in batches', async () => {
      const query = 'SELECT * FROM products WHERE institution_id = ?';
      const params = ['inst-1'];

      // Mock total count
      mockDb.executeScalar.mockResolvedValue(2500);

      // Mock batch queries
      mockDb.executeQuery
        .mockResolvedValueOnce(generateMockData(1000)) // First batch
        .mockResolvedValueOnce(generateMockData(1000)) // Second batch
        .mockResolvedValueOnce(generateMockData(500)); // Third batch

      const progressCallback = jest.fn();

      const result = await batchExportService.exportLargeDataset(
        query,
        params,
        'excel',
        {
          batchSize: 1000,
          progressCallback
        }
      );

      expect(result.success).toBe(true);
      expect(result.totalProcessed).toBe(2500);
      expect(result.batchCount).toBe(3);
      expect(progressCallback).toHaveBeenCalledTimes(3);
      expect(mockDb.executeScalar).toHaveBeenCalledWith(
        expect.stringContaining('SELECT COUNT(*)'),
        params
      );
    });

    it('should handle empty dataset gracefully', async () => {
      const query = 'SELECT * FROM products WHERE institution_id = ?';
      const params = ['inst-1'];

      mockDb.executeScalar.mockResolvedValue(0);

      const result = await batchExportService.exportLargeDataset(query, params);

      expect(result.success).toBe(false);
      expect(result.error).toBe('No data found for export');
      expect(result.totalProcessed).toBe(0);
    });

    it('should respect maxRecords limit', async () => {
      const query = 'SELECT * FROM products WHERE institution_id = ?';
      const params = ['inst-1'];

      mockDb.executeScalar.mockResolvedValue(10000);
      mockDb.executeQuery.mockResolvedValue(generateMockData(1000));

      const result = await batchExportService.exportLargeDataset(
        query,
        params,
        'excel',
        {
          batchSize: 1000,
          maxRecords: 5000
        }
      );

      expect(result.success).toBe(true);
      expect(result.totalProcessed).toBeLessThanOrEqual(5000);
    });

    it('should handle database errors gracefully', async () => {
      const query = 'SELECT * FROM products WHERE institution_id = ?';
      const params = ['inst-1'];

      mockDb.executeScalar.mockRejectedValue(new Error('Database connection failed'));

      const result = await batchExportService.exportLargeDataset(query, params);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Database connection failed');
    });

    it('should report progress correctly', async () => {
      const query = 'SELECT * FROM products WHERE institution_id = ?';
      const params = ['inst-1'];

      mockDb.executeScalar.mockResolvedValue(3000);
      mockDb.executeQuery
        .mockResolvedValueOnce(generateMockData(1000))
        .mockResolvedValueOnce(generateMockData(1000))
        .mockResolvedValueOnce(generateMockData(1000));

      const progressCallback = jest.fn();

      await batchExportService.exportLargeDataset(
        query,
        params,
        'excel',
        {
          batchSize: 1000,
          progressCallback
        }
      );

      expect(progressCallback).toHaveBeenNthCalledWith(1, {
        processed: 1000,
        total: 3000,
        percentage: 33
      });

      expect(progressCallback).toHaveBeenNthCalledWith(2, {
        processed: 2000,
        total: 3000,
        percentage: 67
      });

      expect(progressCallback).toHaveBeenNthCalledWith(3, {
        processed: 3000,
        total: 3000,
        percentage: 100
      });
    });
  });

  describe('exportRelatedDatasets', () => {
    it('should export multiple related datasets', async () => {
      const datasets = [
        {
          name: 'products',
          query: 'SELECT * FROM products WHERE institution_id = ?',
          params: ['inst-1'],
          sheetName: 'Products'
        },
        {
          name: 'suppliers',
          query: 'SELECT * FROM suppliers WHERE institution_id = ?',
          params: ['inst-1'],
          sheetName: 'Suppliers'
        }
      ];

      // Mock counts for each dataset
      mockDb.executeScalar
        .mockResolvedValueOnce(1500) // Products count
        .mockResolvedValueOnce(500); // Suppliers count

      // Mock data queries
      mockDb.executeQuery
        .mockResolvedValueOnce(generateMockData(1000)) // Products batch 1
        .mockResolvedValueOnce(generateMockData(500))  // Products batch 2
        .mockResolvedValueOnce(generateMockData(500)); // Suppliers batch 1

      const result = await batchExportService.exportRelatedDatasets(
        datasets,
        'multi_dataset_export.xlsx'
      );

      expect(result.success).toBe(true);
      expect(result.totalProcessed).toBe(2000);
      expect(result.batchCount).toBe(3);
    });

    it('should handle datasets with no data', async () => {
      const datasets = [
        {
          name: 'products',
          query: 'SELECT * FROM products WHERE institution_id = ?',
          params: ['inst-1']
        }
      ];

      mockDb.executeScalar.mockResolvedValue(0);

      const result = await batchExportService.exportRelatedDatasets(datasets);

      expect(result.success).toBe(true);
      expect(result.totalProcessed).toBe(0);
    });
  });

  describe('exportInstitutionData', () => {
    it('should export all institution data', async () => {
      const institutionId = 'inst-1';

      // Mock counts for all tables
      mockDb.executeScalar
        .mockResolvedValueOnce(100) // Products
        .mockResolvedValueOnce(50)  // Suppliers
        .mockResolvedValueOnce(200) // Purchases
        .mockResolvedValueOnce(300) // Inventory
        .mockResolvedValueOnce(150) // Sales
        .mockResolvedValueOnce(75)  // Productions
        .mockResolvedValueOnce(125); // Expenses

      // Mock data queries (simplified - just return small batches)
      mockDb.executeQuery.mockResolvedValue(generateMockData(10));

      const result = await batchExportService.exportInstitutionData(institutionId);

      expect(result.success).toBe(true);
      expect(result.totalProcessed).toBeGreaterThan(0);
      expect(mockDb.executeScalar).toHaveBeenCalledTimes(7); // One for each table
    });
  });

  describe('estimateExportSize', () => {
    it('should estimate export size correctly', async () => {
      const query = 'SELECT * FROM products WHERE institution_id = ?';
      const params = ['inst-1'];

      mockDb.executeScalar.mockResolvedValue(5000);
      mockDb.executeQuery.mockResolvedValue([
        { id: 1, name: 'Product 1', price: 100, description: 'Test product' },
        { id: 2, name: 'Product 2', price: 200, description: 'Another test product' }
      ]);

      const estimation = await batchExportService.estimateExportSize(query, params);

      expect(estimation.recordCount).toBe(5000);
      expect(estimation.estimatedSizeKB).toBeGreaterThan(0);
      expect(estimation.estimatedProcessingTimeMs).toBeGreaterThan(0);
    });

    it('should handle estimation errors gracefully', async () => {
      const query = 'INVALID SQL';
      const params: any[] = [];

      mockDb.executeScalar.mockRejectedValue(new Error('SQL syntax error'));

      const estimation = await batchExportService.estimateExportSize(query, params);

      expect(estimation.recordCount).toBe(0);
      expect(estimation.estimatedSizeKB).toBe(0);
      expect(estimation.estimatedProcessingTimeMs).toBe(0);
    });
  });

  describe('buildCountQuery', () => {
    it('should build count query correctly', () => {
      const batchExportServiceAny = batchExportService as any;
      
      const originalQuery = 'SELECT * FROM products WHERE institution_id = ? ORDER BY created_at DESC';
      const countQuery = batchExportServiceAny.buildCountQuery(originalQuery);

      expect(countQuery).toBe('SELECT COUNT(*) as count FROM (SELECT * FROM products WHERE institution_id = ?)');
    });

    it('should handle queries without ORDER BY', () => {
      const batchExportServiceAny = batchExportService as any;
      
      const originalQuery = 'SELECT * FROM products WHERE institution_id = ?';
      const countQuery = batchExportServiceAny.buildCountQuery(originalQuery);

      expect(countQuery).toBe('SELECT COUNT(*) as count FROM (SELECT * FROM products WHERE institution_id = ?)');
    });
  });
});

// Helper function to generate mock data
function generateMockData(count: number): any[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `Item ${i + 1}`,
    value: Math.random() * 1000,
    created_at: new Date().toISOString()
  }));
}