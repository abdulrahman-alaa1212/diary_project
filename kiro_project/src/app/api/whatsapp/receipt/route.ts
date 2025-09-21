/**
 * WhatsApp Receipt Send API Endpoint
 * POST /api/whatsapp/receipt
 */

import { NextRequest, NextResponse } from 'next/server';
import { Database } from '../../../../lib/database';
import { AuditService } from '../../../../services/audit';
import { WhatsAppService } from '../../../../services/whatsapp';
import { MessageQueueService } from '../../../../services/message-queue';
import { ReceiptWhatsAppService } from '../../../../services/receipt-whatsapp';
import { withAuth } from '../../../../lib/auth-middleware';

export async function POST(request: NextRequest) {
  return withAuth(request, async (req, { user }) => {
    try {
      const body = await req.json();
      const { 
        type, 
        entityId, 
        recipientPhone, 
        institutionId,
        mediaId,
        customMessage,
        templateId
      } = body;

      // Validate required fields
      if (!type || !entityId || !recipientPhone || !institutionId) {
        return NextResponse.json(
          { error: 'Missing required fields: type, entityId, recipientPhone, institutionId' },
          { status: 400 }
        );
      }

      // Validate type
      if (!['purchase', 'sale', 'expense'].includes(type)) {
        return NextResponse.json(
          { error: 'Invalid type. Must be: purchase, sale, or expense' },
          { status: 400 }
        );
      }

      // Validate phone number format
      const phoneRegex = /^\+?[1-9]\d{1,14}$/;
      if (!phoneRegex.test(recipientPhone.replace(/\s/g, ''))) {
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

      // Send receipt
      const result = await receiptService.sendReceipt({
        type,
        entityId,
        recipientPhone: recipientPhone.replace(/\s/g, ''), // Remove spaces
        institutionId,
        mediaId,
        customMessage,
        templateId,
      });

      if (result.success) {
        // Log the API call
        await auditService.log({
          action: 'whatsapp_receipt_api_send',
          entityType: type,
          entityId,
          details: { recipientPhone, messageId: result.messageId },
          institutionId,
          userId: user.id,
        });

        return NextResponse.json({
          success: true,
          messageId: result.messageId,
          message: 'Receipt sent via WhatsApp successfully'
        });
      } else {
        return NextResponse.json(
          { error: result.error },
          { status: 500 }
        );
      }
    } catch (error) {
      console.error('WhatsApp receipt API error:', error);
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      );
    }
  });
}