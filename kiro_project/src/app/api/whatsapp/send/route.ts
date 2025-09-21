/**
 * WhatsApp Send API Endpoint
 * POST /api/whatsapp/send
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
        to, 
        message, 
        mediaId, 
        templateId, 
        type, 
        entityId, 
        institutionId 
      } = body;

      // Validate required fields
      if (!to || !message || !institutionId) {
        return NextResponse.json(
          { error: 'Missing required fields: to, message, institutionId' },
          { status: 400 }
        );
      }

      // Validate phone number format
      const phoneRegex = /^\+?[1-9]\d{1,14}$/;
      if (!phoneRegex.test(to.replace(/\s/g, ''))) {
        return NextResponse.json(
          { error: 'Invalid phone number format' },
          { status: 400 }
        );
      }

      // Initialize services
      const db = new Database();
      const auditService = new AuditService(db);
      const whatsappService = new WhatsAppService(db, auditService);

      // Queue message for sending
      const result = await whatsappService.queueMessage({
        to: to.replace(/\s/g, ''), // Remove spaces
        message,
        mediaId,
        templateId,
        institutionId,
        relatedType: type,
        relatedId: entityId,
      });

      if (result.success) {
        // Log the API call
        await auditService.log({
          action: 'whatsapp_api_send',
          entityType: 'whatsapp_message',
          entityId: result.messageId!,
          details: { to, type, entityId },
          institutionId,
          userId: user.id,
        });

        return NextResponse.json({
          success: true,
          messageId: result.messageId,
          message: 'WhatsApp message queued successfully'
        });
      } else {
        return NextResponse.json(
          { error: result.error },
          { status: 500 }
        );
      }
    } catch (error) {
      console.error('WhatsApp send API error:', error);
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      );
    }
  });
}