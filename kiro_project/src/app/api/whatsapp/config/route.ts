/**
 * WhatsApp Configuration API Endpoint
 * GET /api/whatsapp/config - Get configuration
 * PUT /api/whatsapp/config - Update configuration
 */

import { NextRequest, NextResponse } from 'next/server';
import { Database } from '../../../../lib/database';
import { AuditService } from '../../../../services/audit';
import { WhatsAppService } from '../../../../services/whatsapp';
import { ReceiptWhatsAppService } from '../../../../services/receipt-whatsapp';
import { MessageQueueService } from '../../../../services/message-queue';
import { withAuth } from '../../../../lib/auth-middleware';

export async function GET(request: NextRequest) {
  return withAuth(request, async (req, { user }) => {
    try {
      // Initialize services
      const db = new Database();
      const auditService = new AuditService(db);
      const whatsappService = new WhatsAppService(db, auditService);
      const queueService = new MessageQueueService(db, auditService);
      const receiptService = new ReceiptWhatsAppService(db, auditService, whatsappService, queueService);

      // Get configurations
      const whatsappConfig = whatsappService.getConfig();
      const receiptConfig = receiptService.getConfig();

      return NextResponse.json({
        success: true,
        whatsapp: whatsappConfig,
        receipt: receiptConfig,
      });
    } catch (error) {
      console.error('WhatsApp config GET API error:', error);
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      );
    }
  });
}

export async function PUT(request: NextRequest) {
  return withAuth(request, async (req, { user }) => {
    try {
      const body = await req.json();
      const { whatsapp, receipt, institutionId } = body;

      if (!institutionId) {
        return NextResponse.json(
          { error: 'Institution ID is required' },
          { status: 400 }
        );
      }

      // Initialize services
      const db = new Database();
      const auditService = new AuditService(db);
      const whatsappService = new WhatsAppService(db, auditService);
      const queueService = new MessageQueueService(db, auditService);
      const receiptService = new ReceiptWhatsAppService(db, auditService, whatsappService, queueService);

      // Update configurations
      if (whatsapp) {
        whatsappService.updateConfig(whatsapp);
      }

      if (receipt) {
        receiptService.updateConfig(receipt);
      }

      // Log configuration update
      await auditService.log({
        action: 'whatsapp_config_updated',
        entityType: 'whatsapp_config',
        entityId: 'config',
        details: { whatsapp: !!whatsapp, receipt: !!receipt },
        institutionId,
        userId: user.id,
      });

      return NextResponse.json({
        success: true,
        message: 'Configuration updated successfully'
      });
    } catch (error) {
      console.error('WhatsApp config PUT API error:', error);
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      );
    }
  });
}