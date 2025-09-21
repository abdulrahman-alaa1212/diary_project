import { NextRequest, NextResponse } from 'next/server';
import { exportService } from '../../../../services/export';
import { batchExportService } from '../../../../services/batch-export';
import { withAuth } from '../../../../lib/auth-middleware';
import { z } from 'zod';

const ExportExcelSchema = z.object({
  query: z.string().min(1, 'Query is required'),
  params: z.array(z.any()).optional().default([]),
  filename: z.string().optional(),
  sheetName: z.string().optional(),
  includeHeaders: z.boolean().optional().default(true),
  batchSize: z.number().min(1).max(10000).optional().default(1000),
  maxRecords: z.number().min(1).max(1000000).optional().default(100000),
  useBatchExport: z.boolean().optional().default(false)
});

async function handler(request: NextRequest) {
  try {
    if (request.method !== 'POST') {
      return NextResponse.json(
        { error: 'Method not allowed' },
        { status: 405 }
      );
    }

    const body = await request.json();
    const validatedData = ExportExcelSchema.parse(body);

    const {
      query,
      params,
      filename,
      sheetName,
      includeHeaders,
      batchSize,
      maxRecords,
      useBatchExport
    } = validatedData;

    let result;

    if (useBatchExport) {
      // Use batch export for large datasets
      result = await batchExportService.exportLargeDataset(
        query,
        params,
        'excel',
        {
          filename,
          sheetName,
          includeHeaders,
          batchSize,
          maxRecords
        }
      );
    } else {
      // Use regular export for smaller datasets
      const { DatabaseService } = await import('../../../../lib/database');
      const db = new DatabaseService();
      
      const data = await db.executeQuery(query, params);
      
      result = await exportService.exportToExcel(data, {
        filename,
        sheetName,
        includeHeaders
      });
    }

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || 'Export failed' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      filePath: result.filePath,
      recordCount: result.recordCount,
      totalProcessed: result.totalProcessed,
      batchCount: result.batchCount,
      processingTime: result.processingTime
    });

  } catch (error) {
    console.error('Excel export error:', error);
    
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid request data', details: error.errors },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export const POST = withAuth(handler);