import * as XLSX from 'xlsx';
import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';
import { format } from 'date-fns';

export interface ExportOptions {
  filename?: string;
  sheetName?: string;
  includeHeaders?: boolean;
  dateFormat?: string;
}

export interface ExportResult {
  success: boolean;
  filePath?: string;
  error?: string;
  recordCount?: number;
}

export class ExportService {
  private static readonly EXPORT_DIR = 'data/exports';

  constructor() {
    this.ensureExportDirectory();
  }

  private ensureExportDirectory(): void {
    if (!existsSync(ExportService.EXPORT_DIR)) {
      mkdirSync(ExportService.EXPORT_DIR, { recursive: true });
    }
  }

  /**
   * Export data to Excel format using SheetJS
   */
  async exportToExcel(
    data: any[],
    options: ExportOptions = {}
  ): Promise<ExportResult> {
    try {
      if (!data || data.length === 0) {
        return {
          success: false,
          error: 'No data provided for export',
          recordCount: 0
        };
      }

      const {
        filename = `export_${format(new Date(), 'yyyy-MM-dd_HH-mm-ss')}.xlsx`,
        sheetName = 'Data',
        includeHeaders = true,
        dateFormat = 'yyyy-MM-dd HH:mm:ss'
      } = options;

      // Process data to handle dates and format properly
      const processedData = this.processDataForExport(data, dateFormat);

      // Create workbook and worksheet
      const workbook = XLSX.utils.book_new();
      const worksheet = XLSX.utils.json_to_sheet(processedData, {
        header: includeHeaders ? undefined : [],
        skipHeader: !includeHeaders
      });

      // Auto-size columns
      const columnWidths = this.calculateColumnWidths(processedData);
      worksheet['!cols'] = columnWidths;

      // Add worksheet to workbook
      XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

      // Generate file path
      const filePath = join(ExportService.EXPORT_DIR, filename);

      // Write file
      XLSX.writeFile(workbook, filePath);

      return {
        success: true,
        filePath,
        recordCount: data.length
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred',
        recordCount: 0
      };
    }
  }

  /**
   * Export data to CSV format
   */
  async exportToCSV(
    data: any[],
    options: ExportOptions = {}
  ): Promise<ExportResult> {
    try {
      if (!data || data.length === 0) {
        return {
          success: false,
          error: 'No data provided for export',
          recordCount: 0
        };
      }

      const {
        filename = `export_${format(new Date(), 'yyyy-MM-dd_HH-mm-ss')}.csv`,
        includeHeaders = true,
        dateFormat = 'yyyy-MM-dd HH:mm:ss'
      } = options;

      // Process data to handle dates and format properly
      const processedData = this.processDataForExport(data, dateFormat);

      // Convert to CSV using SheetJS
      const worksheet = XLSX.utils.json_to_sheet(processedData, {
        skipHeader: !includeHeaders
      });
      
      const csvContent = XLSX.utils.sheet_to_csv(worksheet);

      // Generate file path
      const filePath = join(ExportService.EXPORT_DIR, filename);

      // Write file
      writeFileSync(filePath, csvContent, 'utf8');

      return {
        success: true,
        filePath,
        recordCount: data.length
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred',
        recordCount: 0
      };
    }
  }

  /**
   * Export multiple datasets to Excel with multiple sheets
   */
  async exportMultiSheetExcel(
    datasets: { data: any[]; sheetName: string }[],
    filename?: string
  ): Promise<ExportResult> {
    try {
      if (!datasets || datasets.length === 0) {
        return {
          success: false,
          error: 'No datasets provided for export',
          recordCount: 0
        };
      }

      const exportFilename = filename || `multi_export_${format(new Date(), 'yyyy-MM-dd_HH-mm-ss')}.xlsx`;
      
      // Create workbook
      const workbook = XLSX.utils.book_new();
      let totalRecords = 0;

      // Add each dataset as a separate sheet
      for (const dataset of datasets) {
        if (dataset.data && dataset.data.length > 0) {
          const processedData = this.processDataForExport(dataset.data);
          const worksheet = XLSX.utils.json_to_sheet(processedData);
          
          // Auto-size columns
          const columnWidths = this.calculateColumnWidths(processedData);
          worksheet['!cols'] = columnWidths;
          
          XLSX.utils.book_append_sheet(workbook, worksheet, dataset.sheetName);
          totalRecords += dataset.data.length;
        }
      }

      // Generate file path
      const filePath = join(ExportService.EXPORT_DIR, exportFilename);

      // Write file
      XLSX.writeFile(workbook, filePath);

      return {
        success: true,
        filePath,
        recordCount: totalRecords
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred',
        recordCount: 0
      };
    }
  }

  /**
   * Process data for export - handle dates, nulls, and formatting
   */
  private processDataForExport(data: any[], dateFormat = 'yyyy-MM-dd HH:mm:ss'): any[] {
    return data.map(row => {
      const processedRow: any = {};
      
      for (const [key, value] of Object.entries(row)) {
        if (value === null || value === undefined) {
          processedRow[key] = '';
        } else if (value instanceof Date) {
          processedRow[key] = format(value, dateFormat);
        } else if (typeof value === 'string' && this.isDateString(value)) {
          try {
            const date = new Date(value);
            processedRow[key] = format(date, dateFormat);
          } catch {
            processedRow[key] = value;
          }
        } else if (typeof value === 'object') {
          processedRow[key] = JSON.stringify(value);
        } else {
          processedRow[key] = value;
        }
      }
      
      return processedRow;
    });
  }

  /**
   * Calculate optimal column widths for Excel export
   */
  private calculateColumnWidths(data: any[]): any[] {
    if (!data || data.length === 0) return [];

    const keys = Object.keys(data[0]);
    const widths = keys.map(key => {
      // Start with header width
      let maxWidth = key.length;

      // Check data values
      data.forEach(row => {
        const value = row[key];
        const valueLength = value ? String(value).length : 0;
        maxWidth = Math.max(maxWidth, valueLength);
      });

      // Set reasonable limits
      return { wch: Math.min(Math.max(maxWidth, 10), 50) };
    });

    return widths;
  }

  /**
   * Check if a string represents a date
   */
  private isDateString(value: string): boolean {
    // Check for common date patterns
    const datePatterns = [
      /^\d{4}-\d{2}-\d{2}/, // YYYY-MM-DD
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/, // ISO format
      /^\d{2}\/\d{2}\/\d{4}/, // MM/DD/YYYY
    ];

    return datePatterns.some(pattern => pattern.test(value)) && !isNaN(Date.parse(value));
  }

  /**
   * Get export directory path
   */
  getExportDirectory(): string {
    return ExportService.EXPORT_DIR;
  }

  /**
   * Clean up old export files (older than specified days)
   */
  async cleanupOldExports(daysOld = 30): Promise<{ deletedCount: number; error?: string }> {
    try {
      const fs = require('fs').promises;
      const path = require('path');
      
      const files = await fs.readdir(ExportService.EXPORT_DIR);
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOld);
      
      let deletedCount = 0;
      
      for (const file of files) {
        const filePath = path.join(ExportService.EXPORT_DIR, file);
        const stats = await fs.stat(filePath);
        
        if (stats.mtime < cutoffDate) {
          await fs.unlink(filePath);
          deletedCount++;
        }
      }
      
      return { deletedCount };
    } catch (error) {
      return {
        deletedCount: 0,
        error: error instanceof Error ? error.message : 'Unknown error occurred'
      };
    }
  }
}

// Export singleton instance
export const exportService = new ExportService();