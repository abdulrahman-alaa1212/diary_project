/**
 * WhatsApp Message Status API Endpoint
 * GET /api/whatsapp/status/[messageId]
 */

import { NextRequest, NextResponse } from 'next/server';
import { Database } from '../../../../../lib/database';
import { AuditService } from '../../../../../services/audit';
import { WhatsAppService } from '../../../../../services/whatsapp';
import { withAuth } from '../../../../../lib/auth-middleware';

export async function GET(
  request: NextRequest,
  { params }: { params: { messageId: string } }
) {
  return withAuth(request, async (req, { user }) => {
    try {
      const { messageId } = params;

      if (!messageId) {
        return NextResponse.json(
          { error: 'Message ID is required' },
          { status: 400 }
        );
      }

      // Initialize services
      const db = new Database();
      const auditService = new AuditService(db);
      const whatsappService = new WhatsAppService(db, auditService);

      // Get delivery status
      const status = await whatsappService.getDeliveryStatus(messageId);

      return NextResponse.json({
        success: true,
        messageId,
        status: status.status,
        deliveredAt: status.deliveredAt,
      });
    } catch (error) {
      console.error('WhatsApp status API error:', error);
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      );
    }
  });
}