import { NextRequest, NextResponse } from 'next/server';
import { batchExportService } from '../../../../services/batch-export';
import { withAuth } from '../../../../lib/auth-middleware';
import { z } from 'zod';

const InstitutionExportSchema = z.object({
  institutionId: z.string().min(1, 'Institution ID is required'),
  format: z.enum(['excel', 'csv']).optional().default('excel'),
  batchSize: z.number().min(1).max(10000).optional().default(1000),
  includeHeaders: z.boolean().optional().default(true)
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
    const validatedData = InstitutionExportSchema.parse(body);

    const { institutionId, format, batchSize, includeHeaders } = validatedData;

    // Verify institution exists
    const { DatabaseService } = await import('../../../../lib/database');
    const db = new DatabaseService();
    
    const institution = await db.executeQuery(
      'SELECT name FROM institutions WHERE id = ?',
      [institutionId]
    );

    if (!institution || institution.length === 0) {
      return NextResponse.json(
        { error: 'Institution not found' },
        { status: 404 }
      );
    }

    // Export all institution data
    const result = await batchExportService.exportInstitutionData(institutionId, {
      batchSize,
      includeHeaders,
      progressCallback: (progress) => {
        // In a real implementation, you might want to use WebSockets or Server-Sent Events
        // to send progress updates to the client
        console.log(`Export progress: ${progress.percentage}%`);
      }
    });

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
      processingTime: result.processingTime,
      institutionName: institution[0].name
    });

  } catch (error) {
    console.error('Institution export error:', error);
    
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