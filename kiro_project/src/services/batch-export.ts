import { ExportService, ExportOptions, ExportResult } from './export';
import { DatabaseService } from '../lib/database';

export interface BatchExportOptions extends ExportOptions {
  batchSize?: number;
  maxRecords?: number;
  progressCallback?: (progress: { processed: number; total: number; percentage: number }) => void;
}

export interface BatchExportResult extends ExportResult {
  totalProcessed?: number;
  batchCount?: number;
  processingTime?: number;
}

export class BatchExportService {
  private exportService: ExportService;
  private db: DatabaseService;

  constructor(db?: DatabaseService) {
    this.exportService = new ExportService();
    this.db = db || new DatabaseService();
  }

  /**
   * Export large datasets in batches to prevent memory issues
   */
  async exportLargeDataset(
    query: string,
    params: any[] = [],
    format: 'excel' | 'csv' = 'excel',
    options: BatchExportOptions = {}
  ): Promise<BatchExportResult> {
    const startTime = Date.now();
    const {
      batchSize = 1000,
      maxRecords = 100000,
      progressCallback,
      ...exportOptions
    } = options;

    try {
      // First, get total count
      const countQuery = this.buildCountQuery(query);
      const totalCount = await this.db.executeScalar<number>(countQuery, params);

      if (totalCount === 0) {
        return {
          success: false,
          error: 'No data found for export',
          recordCount: 0,
          totalProcessed: 0,
          batchCount: 0
        };
      }

      // Limit records if specified
      const recordsToProcess = Math.min(totalCount, maxRecords);
      const totalBatches = Math.ceil(recordsToProcess / batchSize);

      let allData: any[] = [];
      let processedRecords = 0;

      // Process in batches
      for (let batch = 0; batch < totalBatches; batch++) {
        const offset = batch * batchSize;
        const limit = Math.min(batchSize, recordsToProcess - processedRecords);

        // Build paginated query
        const paginatedQuery = `${query} LIMIT ${limit} OFFSET ${offset}`;
        
        // Execute batch query
        const batchData = await this.db.executeQuery<any>(paginatedQuery, params);
        allData = allData.concat(batchData);
        
        processedRecords += batchData.length;

        // Report progress
        if (progressCallback) {
          progressCallback({
            processed: processedRecords,
            total: recordsToProcess,
            percentage: Math.round((processedRecords / recordsToProcess) * 100)
          });
        }

        // Break if we've processed all available records
        if (batchData.length < limit) {
          break;
        }
      }

      // Export the collected data
      let exportResult: ExportResult;
      if (format === 'excel') {
        exportResult = await this.exportService.exportToExcel(allData, exportOptions);
      } else {
        exportResult = await this.exportService.exportToCSV(allData, exportOptions);
      }

      const processingTime = Date.now() - startTime;

      return {
        ...exportResult,
        totalProcessed: processedRecords,
        batchCount: totalBatches,
        processingTime
      };

    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred',
        recordCount: 0,
        totalProcessed: 0,
        batchCount: 0,
        processingTime: Date.now() - startTime
      };
    }
  }

  /**
   * Export multiple related datasets with foreign key relationships
   */
  async exportRelatedDatasets(
    datasets: {
      name: string;
      query: string;
      params?: any[];
      sheetName?: string;
    }[],
    filename?: string,
    options: BatchExportOptions = {}
  ): Promise<BatchExportResult> {
    const startTime = Date.now();
    const { batchSize = 1000, progressCallback } = options;

    try {
      const exportDatasets: { data: any[]; sheetName: string }[] = [];
      let totalProcessed = 0;
      let totalBatches = 0;

      for (let i = 0; i < datasets.length; i++) {
        const dataset = datasets[i];
        
        // Get total count for this dataset
        const countQuery = this.buildCountQuery(dataset.query);
        const totalCount = await this.db.executeScalar<number>(countQuery, dataset.params || []);
        
        if (totalCount > 0) {
          const batches = Math.ceil(totalCount / batchSize);
          totalBatches += batches;
          
          let allData: any[] = [];
          
          // Process this dataset in batches
          for (let batch = 0; batch < batches; batch++) {
            const offset = batch * batchSize;
            const paginatedQuery = `${dataset.query} LIMIT ${batchSize} OFFSET ${offset}`;
            
            const batchData = await this.db.executeQuery<any>(paginatedQuery, dataset.params || []);
            allData = allData.concat(batchData);
            totalProcessed += batchData.length;

            // Report progress
            if (progressCallback) {
              const overallProgress = Math.round((i + (batch + 1) / batches) / datasets.length * 100);
              progressCallback({
                processed: totalProcessed,
                total: -1, // Unknown total across all datasets
                percentage: overallProgress
              });
            }
          }

          exportDatasets.push({
            data: allData,
            sheetName: dataset.sheetName || dataset.name
          });
        }
      }

      // Export all datasets to multi-sheet Excel
      const exportResult = await this.exportService.exportMultiSheetExcel(exportDatasets, filename);

      return {
        ...exportResult,
        totalProcessed,
        batchCount: totalBatches,
        processingTime: Date.now() - startTime
      };

    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred',
        recordCount: 0,
        totalProcessed: 0,
        batchCount: 0,
        processingTime: Date.now() - startTime
      };
    }
  }

  /**
   * Export institution-specific data with all related tables
   */
  async exportInstitutionData(
    institutionId: string,
    options: BatchExportOptions = {}
  ): Promise<BatchExportResult> {
    const datasets = [
      {
        name: 'products',
        query: 'SELECT * FROM products WHERE institution_id = ? ORDER BY created_at',
        params: [institutionId],
        sheetName: 'Products'
      },
      {
        name: 'suppliers',
        query: 'SELECT * FROM suppliers WHERE institution_id = ? ORDER BY name',
        params: [institutionId],
        sheetName: 'Suppliers'
      },
      {
        name: 'purchases',
        query: `
          SELECT p.*, s.name as supplier_name 
          FROM purchases p 
          LEFT JOIN suppliers s ON p.supplier_id = s.id 
          WHERE p.institution_id = ? 
          ORDER BY p.date DESC
        `,
        params: [institutionId],
        sheetName: 'Purchases'
      },
      {
        name: 'inventory_batches',
        query: `
          SELECT ib.*, p.name as product_name 
          FROM inventory_batches ib 
          LEFT JOIN products p ON ib.product_id = p.id 
          WHERE ib.institution_id = ? 
          ORDER BY ib.received_date DESC
        `,
        params: [institutionId],
        sheetName: 'Inventory'
      },
      {
        name: 'sales',
        query: `
          SELECT s.*, c.name as customer_name 
          FROM sales s 
          LEFT JOIN customers c ON s.customer_id = c.id 
          WHERE s.institution_id = ? 
          ORDER BY s.date DESC
        `,
        params: [institutionId],
        sheetName: 'Sales'
      },
      {
        name: 'productions',
        query: `
          SELECT pr.*, p.name as product_name 
          FROM productions pr 
          LEFT JOIN products p ON pr.product_id = p.id 
          WHERE pr.institution_id = ? 
          ORDER BY pr.date DESC
        `,
        params: [institutionId],
        sheetName: 'Productions'
      },
      {
        name: 'expenses',
        query: 'SELECT * FROM expenses WHERE institution_id = ? ORDER BY date DESC',
        params: [institutionId],
        sheetName: 'Expenses'
      }
    ];

    const filename = `institution_${institutionId}_export_${new Date().toISOString().split('T')[0]}.xlsx`;
    
    return this.exportRelatedDatasets(datasets, filename, options);
  }

  /**
   * Build count query from a SELECT query
   */
  private buildCountQuery(selectQuery: string): string {
    // Simple approach: wrap the query in a COUNT(*)
    // This works for most cases but might need refinement for complex queries
    const trimmedQuery = selectQuery.trim();
    
    // Remove ORDER BY clause for count query (not needed and can cause issues)
    const queryWithoutOrderBy = trimmedQuery.replace(/\s+ORDER\s+BY\s+[^;]*$/i, '');
    
    return `SELECT COUNT(*) as count FROM (${queryWithoutOrderBy})`;
  }

  /**
   * Estimate export size and processing time
   */
  async estimateExportSize(
    query: string,
    params: any[] = []
  ): Promise<{
    recordCount: number;
    estimatedSizeKB: number;
    estimatedProcessingTimeMs: number;
  }> {
    try {
      // Get total count
      const countQuery = this.buildCountQuery(query);
      const recordCount = await this.db.executeScalar<number>(countQuery, params);

      // Sample a few records to estimate size
      const sampleQuery = `${query} LIMIT 10`;
      const sampleData = await this.db.executeQuery<any>(sampleQuery, params);

      let avgRecordSize = 0;
      if (sampleData.length > 0) {
        const sampleJson = JSON.stringify(sampleData);
        avgRecordSize = sampleJson.length / sampleData.length;
      }

      const estimatedSizeKB = Math.round((recordCount * avgRecordSize) / 1024);
      
      // Rough estimate: 1000 records per second processing
      const estimatedProcessingTimeMs = Math.round((recordCount / 1000) * 1000);

      return {
        recordCount,
        estimatedSizeKB,
        estimatedProcessingTimeMs
      };
    } catch (error) {
      return {
        recordCount: 0,
        estimatedSizeKB: 0,
        estimatedProcessingTimeMs: 0
      };
    }
  }
}

// Export singleton instance
export const batchExportService = new BatchExportService();