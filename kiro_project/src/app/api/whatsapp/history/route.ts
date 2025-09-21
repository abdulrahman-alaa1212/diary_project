/**
 * WhatsApp Message History API Endpoint
 * GET /api/whatsapp/history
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
      const { searchParams } = new URL(req.url);
      const institutionId = searchParams.get('institutionId');
      const type = searchParams.get('type') as 'purchase' | 'sale' | 'expense' | null;
      const limit = parseInt(searchParams.get('limit') || '50');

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

      // Get message history
      const messages = await whatsappService.getMessageHistory(institutionId, limit);
      const receiptHistory = await receiptService.getReceiptHistory(institutionId, type, limit);
      const receiptStats = await receiptService.getReceiptStats(institutionId);

      return NextResponse.json({
        success: true,
        messages,
        receiptHistory,
        stats: receiptStats,
      });
    } catch (error) {
      console.error('WhatsApp history API error:', error);
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      );
    }
  });
}