/**
 * WhatsApp Queue Management API Endpoint
 * GET /api/whatsapp/queue - Get queue statistics
 * POST /api/whatsapp/queue/process - Process pending jobs
 * POST /api/whatsapp/queue/retry - Retry failed messages
 */

import { NextRequest, NextResponse } from 'next/server';
import { Database } from '../../../../lib/database';
import { AuditService } from '../../../../services/audit';
import { WhatsAppService } from '../../../../services/whatsapp';
import { MessageQueueService } from '../../../../services/message-queue';
import { withAuth } from '../../../../lib/auth-middleware';

export async function GET(request: NextRequest) {
  return withAuth(request, async (req, { user }) => {
    try {
      const { searchParams } = new URL(req.url);
      const institutionId = searchParams.get('institutionId');

      // Initialize services
      const db = new Database();
      const auditService = new AuditService(db);
      const queueService = new MessageQueueService(db, auditService);

      // Get queue statistics
      const stats = await queueService.getQueueStats(institutionId || undefined);

      return NextResponse.json({
        success: true,
        stats,
      });
    } catch (error) {
      console.error('WhatsApp queue GET API error:', error);
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      );
    }
  });
}

export async function POST(request: NextRequest) {
  return withAuth(request, async (req, { user }) => {
    try {
      const body = await req.json();
      const { action, institutionId } = body;

      if (!action) {
        return NextResponse.json(
          { error: 'Action is required' },
          { status: 400 }
        );
      }

      // Initialize services
      const db = new Database();
      const auditService = new AuditService(db);
      const queueService = new MessageQueueService(db, auditService);
      const whatsappService = new WhatsAppService(db, auditService);

      let result;

      switch (action) {
        case 'process':
          result = await queueService.processJobs();
          
          // Log the action
          if (institutionId) {
            await auditService.log({
              action: 'whatsapp_queue_processed',
              entityType: 'queue_job',
              entityId: 'batch',
              details: result,
              institutionId,
              userId: user.id,
            });
          }
          
          return NextResponse.json({
            success: true,
            message: 'Queue processing completed',
            result,
          });

        case 'retry':
          if (!institutionId) {
            return NextResponse.json(
              { error: 'Institution ID is required for retry action' },
              { status: 400 }
            );
          }

          result = await whatsappService.retryFailedMessages(institutionId);
          
          // Log the action
          await auditService.log({
            action: 'whatsapp_messages_retried',
            entityType: 'whatsapp_message',
            entityId: 'batch',
            details: result,
            institutionId,
            userId: user.id,
          });
          
          return NextResponse.json({
            success: true,
            message: 'Failed messages retry completed',
            result,
          });

        case 'cleanup':
          const olderThanDays = body.olderThanDays || 7;
          const cleanedCount = await queueService.cleanupJobs(olderThanDays);
          
          return NextResponse.json({
            success: true,
            message: `Cleaned up ${cleanedCount} old jobs`,
            cleanedCount,
          });

        default:
          return NextResponse.json(
            { error: 'Invalid action. Supported actions: process, retry, cleanup' },
            { status: 400 }
          );
      }
    } catch (error) {
      console.error('WhatsApp queue POST API error:', error);
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      );
    }
  });
}