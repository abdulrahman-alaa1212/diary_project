# Data Export Functionality Documentation

## Overview

The Dairy ERP System includes comprehensive data export functionality that supports Excel (XLSX), CSV, and PDF report generation. This system is designed to handle large datasets efficiently while maintaining data integrity and supporting Arabic text.

## Features

### ✅ Excel Export (XLSX)
- **Single Sheet Export**: Export data to a single Excel worksheet
- **Multi-Sheet Export**: Export multiple datasets to separate worksheets in one file
- **Auto-sizing Columns**: Automatically adjusts column widths based on content
- **Date Formatting**: Configurable date formats for different locales
- **Arabic Text Support**: Full support for Arabic text and RTL layout

### ✅ CSV Export
- **Standard CSV**: Export data in comma-separated values format
- **Header Control**: Option to include or exclude headers
- **UTF-8 Encoding**: Proper encoding for Arabic text
- **Large Dataset Support**: Efficient handling of large datasets

### ✅ PDF Report Generation
- **KPI Reports**: Automated Key Performance Indicator reports
- **Financial Reports**: Comprehensive financial summaries
- **Custom Reports**: Flexible report generation with custom sections
- **Arabic Layout**: Right-to-left layout with Arabic fonts
- **Professional Formatting**: Clean, printable layouts

### ✅ Batch Export
- **Large Dataset Handling**: Process datasets in configurable batches
- **Progress Tracking**: Real-time progress callbacks
- **Memory Optimization**: Prevents memory issues with large exports
- **Institution Data Export**: Complete data export for entire institutions

## API Endpoints

### Excel Export
```
POST /api/export/excel
```

**Request Body:**
```json
{
  "query": "SELECT * FROM products WHERE institution_id = ?",
  "params": ["inst-1"],
  "filename": "products_export.xlsx",
  "sheetName": "Products",
  "includeHeaders": true,
  "useBatchExport": false,
  "batchSize": 1000,
  "maxRecords": 100000
}
```

**Response:**
```json
{
  "success": true,
  "filePath": "data/exports/products_export.xlsx",
  "recordCount": 1500,
  "totalProcessed": 1500,
  "batchCount": 2,
  "processingTime": 2500
}
```

### CSV Export
```
POST /api/export/csv
```

**Request Body:**
```json
{
  "query": "SELECT * FROM suppliers WHERE institution_id = ?",
  "params": ["inst-1"],
  "filename": "suppliers_export.csv",
  "includeHeaders": true,
  "useBatchExport": false
}
```

### PDF Report Generation
```
POST /api/export/pdf-report
```

**Request Body:**
```json
{
  "reportType": "kpi",
  "institutionId": "inst-1",
  "dateRange": {
    "from": "2024-01-01",
    "to": "2024-01-31"
  },
  "orientation": "portrait",
  "pageSize": "A4"
}
```

### Institution Data Export
```
POST /api/export/institution
```

**Request Body:**
```json
{
  "institutionId": "inst-1",
  "format": "excel",
  "batchSize": 1000,
  "includeHeaders": true
}
```

### Export Size Estimation
```
POST /api/export/estimate
```

**Request Body:**
```json
{
  "query": "SELECT * FROM sales WHERE institution_id = ?",
  "params": ["inst-1"]
}
```

**Response:**
```json
{
  "success": true,
  "estimation": {
    "recordCount": 10000,
    "estimatedSizeKB": 5120,
    "estimatedSizeMB": 5,
    "estimatedProcessingTimeMs": 10000,
    "estimatedProcessingTimeSeconds": 10,
    "recommendBatchExport": true,
    "recommendedBatchSize": 500
  }
}
```

### Export Cleanup
```
POST /api/export/cleanup
```

**Request Body:**
```json
{
  "daysOld": 30
}
```

## Service Classes

### ExportService

Main service for handling Excel and CSV exports.

```typescript
import { exportService } from '../services/export';

// Excel export
const result = await exportService.exportToExcel(data, {
  filename: 'my_export.xlsx',
  sheetName: 'Data',
  includeHeaders: true,
  dateFormat: 'yyyy-MM-dd HH:mm:ss'
});

// CSV export
const csvResult = await exportService.exportToCSV(data, {
  filename: 'my_export.csv',
  includeHeaders: true
});

// Multi-sheet Excel
const multiResult = await exportService.exportMultiSheetExcel([
  { data: products, sheetName: 'Products' },
  { data: suppliers, sheetName: 'Suppliers' }
], 'multi_sheet_export.xlsx');
```

### BatchExportService

Service for handling large dataset exports with batching.

```typescript
import { batchExportService } from '../services/batch-export';

// Large dataset export
const result = await batchExportService.exportLargeDataset(
  'SELECT * FROM transactions WHERE institution_id = ?',
  ['inst-1'],
  'excel',
  {
    batchSize: 1000,
    maxRecords: 50000,
    progressCallback: (progress) => {
      console.log(`Progress: ${progress.percentage}%`);
    }
  }
);

// Institution data export
const instResult = await batchExportService.exportInstitutionData('inst-1', {
  batchSize: 500,
  includeHeaders: true
});
```

### PDFReportService

Service for generating PDF reports.

```typescript
import { pdfReportService } from '../services/pdf-report';

// KPI Report
const kpiResult = await pdfReportService.generateKPIReport(
  kpiData,
  'Institution Name',
  { from: new Date('2024-01-01'), to: new Date('2024-01-31') }
);

// Financial Report
const finResult = await pdfReportService.generateFinancialReport(
  financialData,
  'Institution Name',
  { from: new Date('2024-01-01'), to: new Date('2024-03-31') }
);

// Custom Report
const customResult = await pdfReportService.generateReport(sections, {
  title: 'Custom Report',
  institutionName: 'My Institution',
  orientation: 'landscape',
  pageSize: 'A3'
});
```

## Data Types and Interfaces

### ExportOptions
```typescript
interface ExportOptions {
  filename?: string;
  sheetName?: string;
  includeHeaders?: boolean;
  dateFormat?: string;
}
```

### ExportResult
```typescript
interface ExportResult {
  success: boolean;
  filePath?: string;
  error?: string;
  recordCount?: number;
}
```

### BatchExportOptions
```typescript
interface BatchExportOptions extends ExportOptions {
  batchSize?: number;
  maxRecords?: number;
  progressCallback?: (progress: { processed: number; total: number; percentage: number }) => void;
}
```

### PDFReportOptions
```typescript
interface PDFReportOptions {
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
```

## Usage Examples

### Basic Excel Export
```typescript
// Export products data
const productsData = [
  { id: 1, name: 'حليب طازج', price: 25, category: 'dairy' },
  { id: 2, name: 'جبن أبيض', price: 60, category: 'cheese' }
];

const result = await exportService.exportToExcel(productsData, {
  filename: 'products_report.xlsx',
  sheetName: 'المنتجات',
  dateFormat: 'yyyy/MM/dd'
});

if (result.success) {
  console.log(`Export successful: ${result.filePath}`);
  console.log(`Records exported: ${result.recordCount}`);
}
```

### Multi-Sheet Financial Report
```typescript
const datasets = [
  {
    data: monthlyRevenue,
    sheetName: 'الإيرادات الشهرية'
  },
  {
    data: expensesByCategory,
    sheetName: 'المصروفات حسب الفئة'
  },
  {
    data: profitAnalysis,
    sheetName: 'تحليل الأرباح'
  }
];

const result = await exportService.exportMultiSheetExcel(
  datasets,
  'financial_report_2024.xlsx'
);
```

### Large Dataset with Progress Tracking
```typescript
const result = await batchExportService.exportLargeDataset(
  'SELECT * FROM sales WHERE date BETWEEN ? AND ?',
  ['2024-01-01', '2024-12-31'],
  'excel',
  {
    batchSize: 1000,
    maxRecords: 100000,
    progressCallback: (progress) => {
      updateProgressBar(progress.percentage);
    }
  }
);
```

### PDF KPI Report
```typescript
const kpiData = {
  totalSales: 500000,
  totalPurchases: 300000,
  totalProduction: 10000,
  supplierBalance: 50000,
  customerBalance: 25000,
  totalExpenses: 150000,
  topProducts: [
    { name: 'حليب طازج', quantity: 5000, revenue: 125000 },
    { name: 'جبن أبيض', quantity: 2000, revenue: 120000 }
  ]
};

const result = await pdfReportService.generateKPIReport(
  kpiData,
  'مصنع الألبان الرئيسي',
  { from: new Date('2024-01-01'), to: new Date('2024-01-31') }
);
```

## Performance Considerations

### Memory Management
- Use batch export for datasets larger than 5,000 records
- Configure appropriate batch sizes (500-2000 records per batch)
- Monitor memory usage during large exports

### Processing Time
- Excel exports: ~1ms per record for simple data
- CSV exports: ~0.5ms per record
- PDF reports: ~2-5 seconds for typical reports

### File Size Estimates
- Excel: ~1KB per record (varies by data complexity)
- CSV: ~0.5KB per record
- PDF: ~50-200KB per page

## Error Handling

### Common Error Scenarios
1. **Insufficient Disk Space**: Check available space before large exports
2. **Invalid Data Types**: Service handles type conversion automatically
3. **Database Connection Issues**: Implement retry logic for database queries
4. **File Permission Issues**: Ensure write permissions to export directories

### Error Response Format
```json
{
  "success": false,
  "error": "Detailed error message",
  "recordCount": 0
}
```

## File Management

### Export Directory Structure
```
data/
├── exports/           # Excel and CSV files
│   ├── *.xlsx
│   └── *.csv
└── reports/           # PDF reports
    └── *.pdf
```

### Automatic Cleanup
- Old export files are automatically cleaned up after 30 days
- Manual cleanup available via `/api/export/cleanup` endpoint
- Configure cleanup frequency in system settings

## Security Considerations

### Access Control
- All export endpoints require authentication
- Role-based access control enforced
- Institution-specific data isolation

### Data Sanitization
- Automatic handling of null/undefined values
- SQL injection prevention through parameterized queries
- File path validation to prevent directory traversal

## Testing

### Test Coverage
- ✅ Unit tests for all service methods
- ✅ Integration tests for complete workflows
- ✅ Performance tests for large datasets
- ✅ Error handling tests
- ✅ Arabic text handling tests

### Running Tests
```bash
# Run all export tests
npm test -- --testPathPatterns="export"

# Run specific test files
npm test -- src/services/__tests__/export.test.ts
npm test -- src/services/__tests__/export-integration.test.ts
npm test -- src/services/__tests__/export-examples.test.ts
```

## Requirements Fulfilled

This implementation fulfills the following requirements from the specification:

- **Requirement 11.1**: ✅ Excel (XLSX) export support
- **Requirement 11.2**: ✅ CSV export functionality  
- **Requirement 11.3**: ✅ PDF report generation with proper formatting
- **Requirement 11.5**: ✅ Batch export capabilities for large datasets

## Future Enhancements

### Planned Features
- [ ] Real-time export progress via WebSockets
- [ ] Scheduled export jobs
- [ ] Export templates and saved configurations
- [ ] Cloud storage integration (Google Drive, OneDrive)
- [ ] Email delivery of export files
- [ ] Advanced filtering and sorting options
- [ ] Chart and graph generation in PDF reports

### Performance Optimizations
- [ ] Streaming exports for very large datasets
- [ ] Compression for large files
- [ ] Parallel processing for multi-sheet exports
- [ ] Caching for frequently requested exports