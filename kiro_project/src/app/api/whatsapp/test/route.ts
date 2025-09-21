/**
 * WhatsApp Test Integration API Endpoint
 * POST /api/whatsapp/test
 */

import { NextRequest, NextResponse } from 'next/server';
import { Database } from '../../../../lib/database';
import { AuditService } from '../../../../services/audit';
import { WhatsAppService } from '../../../../services/whatsapp';
import { ReceiptWhatsAppService } from '../../../../services/receipt-whatsapp';
import { MessageQueueService } from '../../../../services/message-queue';
import { withAuth } from '../../../../lib/auth-middleware';

export async function POST(request: NextRequest) {
  return withAuth(request, async (req, { user }) => {
    try {
      const body = await req.json();
      const { phone, institutionId } = body;

      // Validate required fields
      if (!phone || !institutionId) {
        return NextResponse.json(
          { error: 'Missing required fields: phone, institutionId' },
          { status: 400 }
        );
      }

      // Validate phone number format
      const phoneRegex = /^\+?[1-9]\d{1,14}$/;
      if (!phoneRegex.test(phone.replace(/\s/g, ''))) {
        return NextResponse.json(
          { error: 'Invalid phone number format' },
          { status: 400 }
        );
      }

      // Initialize services
      const db = new Database();
      const auditService = new AuditService(db);
      const whatsappService = new WhatsAppService(db, auditService);
      const queueService = new MessageQueueService(db, auditService);
      const receiptService = new ReceiptWhatsAppService(db, auditService, whatsappService, queueService);

      // Test integration
      const result = await receiptService.testIntegration(phone.replace(/\s/g, ''), institutionId);

      if (result.success) {
        // Log the test
        await auditService.log({
          action: 'whatsapp_test_integration',
          entityType: 'whatsapp_test',
          entityId: result.messageId!,
          details: { phone },
          institutionId,
          userId: user.id,
        });

        return NextResponse.json({
          success: true,
          messageId: result.messageId,
          message: 'Test message sent successfully'
        });
      } else {
        return NextResponse.json(
          { error: result.error },
          { status: 500 }
        );
      }
    } catch (error) {
      console.error('WhatsApp test API error:', error);
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      );
    }
  });
}