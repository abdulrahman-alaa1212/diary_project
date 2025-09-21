import { NextRequest } from 'next/server';
import { POST as ExcelPOST } from '../excel/route';
import { POST as CSVPOST } from '../csv/route';
import { POST as PDFReportPOST } from '../pdf-report/route';
import { POST as InstitutionPOST } from '../institution/route';
import { POST as EstimatePOST } from '../estimate/route';
import { POST as CleanupPOST } from '../cleanup/route';

// Mock the services
jest.mock('../../../../services/export');
jest.mock('../../../../services/batch-export');
jest.mock('../../../../services/pdf-report');
jest.mock('../../../../lib/database');
jest.mock('../../../../lib/auth-middleware', () => ({
  withAuth: (handler: any) => handler
}));

describe('Export API Endpoints', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Excel Export API', () => {
    it('should export data to Excel successfully', async () => {
      const { exportService } = require('../../../../services/export');
      exportService.exportToExcel.mockResolvedValue({
        success: true,
        filePath: 'data/exports/test.xlsx',
        recordCount: 100
      });

      const { DatabaseService } = require('../../../../lib/database');
      const mockDb = {
        executeQuery: jest.fn().mockResolvedValue([
          { id: 1, name: 'Product 1', price: 100 },
          { id: 2, name: 'Product 2', price: 200 }
        ])
      };
      DatabaseService.mockImplementation(() => mockDb);

      const request = new NextRequest('http://localhost:3000/api/export/excel', {
        method: 'POST',
        body: JSON.stringify({
          query: 'SELECT * FROM products',
          params: [],
          filename: 'test.xlsx'
        })
      });

      const response = await ExcelPOST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.filePath).toBe('data/exports/test.xlsx');
      expect(data.recordCount).toBe(100);
    });

    it('should use batch export for large datasets', async () => {
      const { batchExportService } = require('../../../../services/batch-export');
      batchExportService.exportLargeDataset.mockResolvedValue({
        success: true,
        filePath: 'data/exports/large.xlsx',
        recordCount: 5000,
        totalProcessed: 5000,
        batchCount: 5,
        processingTime: 2000
      });

      const request = new NextRequest('http://localhost:3000/api/export/excel', {
        method: 'POST',
        body: JSON.stringify({
          query: 'SELECT * FROM products',
          params: [],
          useBatchExport: true,
          batchSize: 1000
        })
      });

      const response = await ExcelPOST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.batchCount).toBe(5);
      expect(data.totalProcessed).toBe(5000);
    });

    it('should handle validation errors', async () => {
      const request = new NextRequest('http://localhost:3000/api/export/excel', {
        method: 'POST',
        body: JSON.stringify({
          // Missing required query field
          params: []
        })
      });

      const response = await ExcelPOST(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toBe('Invalid request data');
    });

    it('should handle export service errors', async () => {
      const { exportService } = require('../../../../services/export');
      exportService.exportToExcel.mockResolvedValue({
        success: false,
        error: 'Export failed due to disk space'
      });

      const { DatabaseService } = require('../../../../lib/database');
      const mockDb = {
        executeQuery: jest.fn().mockResolvedValue([])
      };
      DatabaseService.mockImplementation(() => mockDb);

      const request = new NextRequest('http://localhost:3000/api/export/excel', {
        method: 'POST',
        body: JSON.stringify({
          query: 'SELECT * FROM products',
          params: []
        })
      });

      const response = await ExcelPOST(request);
      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.error).toBe('Export failed due to disk space');
    });

    it('should reject non-POST requests', async () => {
      const request = new NextRequest('http://localhost:3000/api/export/excel', {
        method: 'GET'
      });

      const response = await ExcelPOST(request);
      const data = await response.json();

      expect(response.status).toBe(405);
      expect(data.error).toBe('Method not allowed');
    });
  });

  describe('CSV Export API', () => {
    it('should export data to CSV successfully', async () => {
      const { exportService } = require('../../../../services/export');
      exportService.exportToCSV.mockResolvedValue({
        success: true,
        filePath: 'data/exports/test.csv',
        recordCount: 50
      });

      const { DatabaseService } = require('../../../../lib/database');
      const mockDb = {
        executeQuery: jest.fn().mockResolvedValue([
          { id: 1, name: 'Product 1' },
          { id: 2, name: 'Product 2' }
        ])
      };
      DatabaseService.mockImplementation(() => mockDb);

      const request = new NextRequest('http://localhost:3000/api/export/csv', {
        method: 'POST',
        body: JSON.stringify({
          query: 'SELECT * FROM products',
          params: [],
          includeHeaders: false
        })
      });

      const response = await CSVPOST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.filePath).toBe('data/exports/test.csv');
    });
  });

  describe('PDF Report API', () => {
    it('should generate KPI report successfully', async () => {
      const { pdfReportService } = require('../../../../services/pdf-report');
      pdfReportService.generateKPIReport.mockResolvedValue({
        success: true,
        filePath: 'data/reports/kpi_report.pdf',
        pageCount: 3
      });

      const { DatabaseService } = require('../../../../lib/database');
      const mockDb = {
        executeQuery: jest.fn()
          .mockResolvedValueOnce([{ name: 'Test Institution' }]) // Institution query
          .mockResolvedValue([{ totalSales: 100000 }]) // KPI queries
      };
      DatabaseService.mockImplementation(() => mockDb);

      const request = new NextRequest('http://localhost:3000/api/export/pdf-report', {
        method: 'POST',
        body: JSON.stringify({
          reportType: 'kpi',
          institutionId: 'inst-1',
          dateRange: {
            from: '2024-01-01',
            to: '2024-01-31'
          }
        })
      });

      const response = await PDFReportPOST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.filePath).toBe('data/reports/kpi_report.pdf');
      expect(data.pageCount).toBe(3);
    });

    it('should generate financial report successfully', async () => {
      const { pdfReportService } = require('../../../../services/pdf-report');
      pdfReportService.generateFinancialReport.mockResolvedValue({
        success: true,
        filePath: 'data/reports/financial_report.pdf',
        pageCount: 2
      });

      const { DatabaseService } = require('../../../../lib/database');
      const mockDb = {
        executeQuery: jest.fn()
          .mockResolvedValueOnce([{ name: 'Test Institution' }])
          .mockResolvedValue([{ totalRevenue: 150000 }])
      };
      DatabaseService.mockImplementation(() => mockDb);

      const request = new NextRequest('http://localhost:3000/api/export/pdf-report', {
        method: 'POST',
        body: JSON.stringify({
          reportType: 'financial',
          institutionId: 'inst-1',
          dateRange: {
            from: '2024-01-01',
            to: '2024-03-31'
          }
        })
      });

      const response = await PDFReportPOST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
    });

    it('should generate custom report successfully', async () => {
      const { pdfReportService } = require('../../../../services/pdf-report');
      pdfReportService.generateReport.mockResolvedValue({
        success: true,
        filePath: 'data/reports/custom_report.pdf',
        pageCount: 1
      });

      const { DatabaseService } = require('../../../../lib/database');
      const mockDb = {
        executeQuery: jest.fn().mockResolvedValue([{ name: 'Test Institution' }])
      };
      DatabaseService.mockImplementation(() => mockDb);

      const request = new NextRequest('http://localhost:3000/api/export/pdf-report', {
        method: 'POST',
        body: JSON.stringify({
          reportType: 'custom',
          institutionId: 'inst-1',
          dateRange: {
            from: '2024-01-01',
            to: '2024-01-31'
          },
          title: 'Custom Report',
          sections: [
            {
              title: 'Test Section',
              data: [{ metric: 'Test', value: 100 }]
            }
          ]
        })
      });

      const response = await PDFReportPOST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
    });

    it('should handle invalid report type', async () => {
      const request = new NextRequest('http://localhost:3000/api/export/pdf-report', {
        method: 'POST',
        body: JSON.stringify({
          reportType: 'invalid',
          institutionId: 'inst-1',
          dateRange: {
            from: '2024-01-01',
            to: '2024-01-31'
          }
        })
      });

      const response = await PDFReportPOST(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toBe('Invalid request data');
    });
  });

  describe('Institution Export API', () => {
    it('should export institution data successfully', async () => {
      const { batchExportService } = require('../../../../services/batch-export');
      batchExportService.exportInstitutionData.mockResolvedValue({
        success: true,
        filePath: 'data/exports/institution_inst-1_export.xlsx',
        recordCount: 1500,
        totalProcessed: 1500,
        batchCount: 2,
        processingTime: 3000
      });

      const { DatabaseService } = require('../../../../lib/database');
      const mockDb = {
        executeQuery: jest.fn().mockResolvedValue([{ name: 'Test Institution' }])
      };
      DatabaseService.mockImplementation(() => mockDb);

      const request = new NextRequest('http://localhost:3000/api/export/institution', {
        method: 'POST',
        body: JSON.stringify({
          institutionId: 'inst-1',
          format: 'excel'
        })
      });

      const response = await InstitutionPOST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.totalProcessed).toBe(1500);
      expect(data.institutionName).toBe('Test Institution');
    });

    it('should handle non-existent institution', async () => {
      const { DatabaseService } = require('../../../../lib/database');
      const mockDb = {
        executeQuery: jest.fn().mockResolvedValue([]) // No institution found
      };
      DatabaseService.mockImplementation(() => mockDb);

      const request = new NextRequest('http://localhost:3000/api/export/institution', {
        method: 'POST',
        body: JSON.stringify({
          institutionId: 'non-existent',
          format: 'excel'
        })
      });

      const response = await InstitutionPOST(request);
      const data = await response.json();

      expect(response.status).toBe(404);
      expect(data.error).toBe('Institution not found');
    });
  });

  describe('Export Estimation API', () => {
    it('should provide export size estimation', async () => {
      const { batchExportService } = require('../../../../services/batch-export');
      batchExportService.estimateExportSize.mockResolvedValue({
        recordCount: 10000,
        estimatedSizeKB: 5120,
        estimatedProcessingTimeMs: 10000
      });

      const request = new NextRequest('http://localhost:3000/api/export/estimate', {
        method: 'POST',
        body: JSON.stringify({
          query: 'SELECT * FROM products WHERE institution_id = ?',
          params: ['inst-1']
        })
      });

      const response = await EstimatePOST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.estimation.recordCount).toBe(10000);
      expect(data.estimation.estimatedSizeMB).toBe(5);
      expect(data.estimation.recommendBatchExport).toBe(true);
    });
  });

  describe('Export Cleanup API', () => {
    it('should clean up old export files', async () => {
      const { exportService } = require('../../../../services/export');
      exportService.cleanupOldExports.mockResolvedValue({
        deletedCount: 5
      });

      const request = new NextRequest('http://localhost:3000/api/export/cleanup', {
        method: 'POST',
        body: JSON.stringify({
          daysOld: 30
        })
      });

      const response = await CleanupPOST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.deletedCount).toBe(5);
    });

    it('should handle cleanup errors', async () => {
      const { exportService } = require('../../../../services/export');
      exportService.cleanupOldExports.mockResolvedValue({
        deletedCount: 0,
        error: 'Permission denied'
      });

      const request = new NextRequest('http://localhost:3000/api/export/cleanup', {
        method: 'POST',
        body: JSON.stringify({
          daysOld: 30
        })
      });

      const response = await CleanupPOST(request);
      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.error).toBe('Permission denied');
    });
  });

  describe('Error Handling', () => {
    it('should handle JSON parsing errors', async () => {
      const request = new NextRequest('http://localhost:3000/api/export/excel', {
        method: 'POST',
        body: 'invalid json'
      });

      const response = await ExcelPOST(request);
      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.error).toBe('Internal server error');
    });

    it('should handle database connection errors', async () => {
      const { DatabaseService } = require('../../../../lib/database');
      const mockDb = {
        executeQuery: jest.fn().mockRejectedValue(new Error('Database connection failed'))
      };
      DatabaseService.mockImplementation(() => mockDb);

      const request = new NextRequest('http://localhost:3000/api/export/excel', {
        method: 'POST',
        body: JSON.stringify({
          query: 'SELECT * FROM products',
          params: []
        })
      });

      const response = await ExcelPOST(request);
      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.error).toBe('Internal server error');
    });
  });
});