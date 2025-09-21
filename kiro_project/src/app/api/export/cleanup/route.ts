import { NextRequest, NextResponse } from 'next/server';
import { exportService } from '../../../../services/export';
import { withAuth } from '../../../../lib/auth-middleware';
import { z } from 'zod';

const CleanupExportSchema = z.object({
  daysOld: z.number().min(1).max(365).optional().default(30)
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
    const validatedData = CleanupExportSchema.parse(body);

    const { daysOld } = validatedData;

    // Clean up old export files
    const result = await exportService.cleanupOldExports(daysOld);

    if (result.error) {
      return NextResponse.json(
        { error: result.error },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      deletedCount: result.deletedCount,
      message: `Successfully deleted ${result.deletedCount} old export files`
    });

  } catch (error) {
    console.error('Export cleanup error:', error);
    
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