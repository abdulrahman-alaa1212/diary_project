import { NextRequest, NextResponse } from 'next/server';
import { batchExportService } from '../../../../services/batch-export';
import { withAuth } from '../../../../lib/auth-middleware';
import { z } from 'zod';

const EstimateExportSchema = z.object({
  query: z.string().min(1, 'Query is required'),
  params: z.array(z.any()).optional().default([])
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
    const validatedData = EstimateExportSchema.parse(body);

    const { query, params } = validatedData;

    // Get export size estimation
    const estimation = await batchExportService.estimateExportSize(query, params);

    return NextResponse.json({
      success: true,
      estimation: {
        recordCount: estimation.recordCount,
        estimatedSizeKB: estimation.estimatedSizeKB,
        estimatedSizeMB: Math.round(estimation.estimatedSizeKB / 1024 * 100) / 100,
        estimatedProcessingTimeMs: estimation.estimatedProcessingTimeMs,
        estimatedProcessingTimeSeconds: Math.round(estimation.estimatedProcessingTimeMs / 1000),
        recommendBatchExport: estimation.recordCount > 5000 || estimation.estimatedSizeKB > 10240, // > 10MB
        recommendedBatchSize: estimation.recordCount > 10000 ? 500 : 1000
      }
    });

  } catch (error) {
    console.error('Export estimation error:', error);
    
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