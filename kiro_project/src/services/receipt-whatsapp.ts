/**
 * Receipt WhatsApp Integration Service
 * Handles receipt generation and WhatsApp sending workflow
 */

import { Database } from '../lib/database';
import { AuditService } from './audit';
import { WhatsAppService } from './whatsapp';
import { MessageQueueService } from './message-queue';

export interface ReceiptWhatsAppConfig {
  enabled: boolean;
  autoSendOnPurchase: boolean;
  autoSendOnSale: boolean;
  messageTemplates: {
    purchase: string;
    sale: string;
    expense: string;
  };
  defaultLanguage: 'ar' | 'en';
}

export interface ReceiptSendRequest {
  type: 'purchase' | 'sale' | 'expense';
  entityId: string;
  recipientPhone: string;
  institutionId: string;
  mediaId?: string;
  customMessage?: string;
  templateId?: string;
}

export class ReceiptWhatsAppService {
  private db: Database;
  private auditService: AuditService;
  private whatsappService: WhatsAppService;
  private queueService: MessageQueueService;
  private config: ReceiptWhatsAppConfig;

  constructor(
    db: Database, 
    auditService: AuditService,
    whatsappService: WhatsAppService,
    queueService: MessageQueueService
  ) {
    this.db = db;
    this.auditService = auditService;
    this.whatsappService = whatsappService;
    this.queueService = queueService;
    this.config = this.loadConfig();
  }

  private loadConfig(): ReceiptWhatsAppConfig {
    return {
      enabled: process.env.RECEIPT_WHATSAPP_ENABLED === 'true',
      autoSendOnPurchase: process.env.AUTO_SEND_PURCHASE_RECEIPTS === 'true',
      autoSendOnSale: process.env.AUTO_SEND_SALE_RECEIPTS === 'true',
      messageTemplates: {
        purchase: process.env.PURCHASE_RECEIPT_TEMPLATE || 
          'إثبات استلام: فاتورة رقم {id} بتاريخ {date} - الرجاء الاحتفاظ بالإيصال',
        sale: process.env.SALE_RECEIPT_TEMPLATE || 
          'إيصال بيع رقم {id} بتاريخ {date} - شكراً لتعاملكم معنا',
        expense: process.env.EXPENSE_RECEIPT_TEMPLATE || 
          'إيصال مصروف رقم {id} بتاريخ {date} - تم التسجيل بنجاح',
      },
      defaultLanguage: (process.env.DEFAULT_LANGUAGE as 'ar' | 'en') || 'ar',
    };
  }

  /**
   * Send receipt via WhatsApp
   */
  async sendReceipt(request: ReceiptSendRequest): Promise<{ success: boolean; messageId?: string; error?: string }> {
    try {
      if (!this.config.enabled) {
        return { success: false, error: 'Receipt WhatsApp integration is disabled' };
      }

      // Get entity details
      const entityDetails = await this.getEntityDetails(request.type, request.entityId);
      if (!entityDetails) {
        return { success: false, error: `${request.type} not found` };
      }

      // Generate message
      const message = request.customMessage || this.generateMessage(request.type, entityDetails);

      // Queue WhatsApp message
      const result = await this.whatsappService.queueMessage({
        to: request.recipientPhone,
        message,
        mediaId: request.mediaId,
        templateId: request.templateId,
        institutionId: request.institutionId,
        relatedType: request.type,
        relatedId: request.entityId,
      });

      if (result.success) {
        // Update entity with receipt sent status
        await this.updateReceiptSentStatus(request.type, request.entityId, result.messageId!);

        // Log the action
        await this.auditService.log({
          action: 'receipt_sent_whatsapp',
          entityType: request.type,
          entityId: request.entityId,
          details: { 
            phone: request.recipientPhone, 
            messageId: result.messageId,
            mediaId: request.mediaId 
          },
          institutionId: request.institutionId,
        });
      }

      return result;
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Failed to send receipt' 
      };
    }
  }

  /**
   * Auto-send receipt for purchase (called when purchase is received)
   */
  async autoSendPurchaseReceipt(purchaseId: string, institutionId: string): Promise<{ success: boolean; messageId?: string; error?: string }> {
    try {
      if (!this.config.enabled || !this.config.autoSendOnPurchase) {
        return { success: false, error: 'Auto-send for purchases is disabled' };
      }

      // Get purchase details
      const purchase = await this.getPurchaseDetails(purchaseId);
      if (!purchase) {
        return { success: false, error: 'Purchase not found' };
      }

      // Check if supplier has WhatsApp number
      if (!purchase.supplier_phone) {
        return { success: false, error: 'Supplier phone number not available' };
      }

      // Generate receipt PDF if not exists
      let mediaId = purchase.receipt_pdf_id;
      if (!mediaId) {
        mediaId = await this.generateReceiptPDF(purchaseId, 'purchase');
      }

      // Send receipt
      return await this.sendReceipt({
        type: 'purchase',
        entityId: purchaseId,
        recipientPhone: purchase.supplier_phone,
        institutionId,
        mediaId,
      });
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Failed to auto-send purchase receipt' 
      };
    }
  }

  /**
   * Auto-send receipt for sale (called when sale is completed)
   */
  async autoSendSaleReceipt(saleId: string, institutionId: string): Promise<{ success: boolean; messageId?: string; error?: string }> {
    try {
      if (!this.config.enabled || !this.config.autoSendOnSale) {
        return { success: false, error: 'Auto-send for sales is disabled' };
      }

      // Get sale details
      const sale = await this.getSaleDetails(saleId);
      if (!sale) {
        return { success: false, error: 'Sale not found' };
      }

      // Check if customer has WhatsApp number
      if (!sale.customer_phone) {
        return { success: false, error: 'Customer phone number not available' };
      }

      // Generate receipt PDF if not exists
      let mediaId = sale.receipt_pdf_id;
      if (!mediaId) {
        mediaId = await this.generateReceiptPDF(saleId, 'sale');
      }

      // Send receipt
      return await this.sendReceipt({
        type: 'sale',
        entityId: saleId,
        recipientPhone: sale.customer_phone,
        institutionId,
        mediaId,
      });
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Failed to auto-send sale receipt' 
      };
    }
  }

  /**
   * Generate receipt PDF and return media ID
   */
  private async generateReceiptPDF(entityId: string, type: 'purchase' | 'sale' | 'expense'): Promise<string> {
    try {
      // Import PDF generator service
      const { PDFGeneratorService } = await import('./pdf-generator');
      const pdfService = new PDFGeneratorService(this.db);

      let pdfResult;
      switch (type) {
        case 'purchase':
          pdfResult = await pdfService.generatePurchaseReceipt(entityId);
          break;
        case 'sale':
          pdfResult = await pdfService.generateSaleReceipt(entityId);
          break;
        case 'expense':
          pdfResult = await pdfService.generateExpenseReceipt(entityId);
          break;
        default:
          throw new Error(`Unsupported receipt type: ${type}`);
      }

      if (!pdfResult.success || !pdfResult.mediaId) {
        throw new Error(pdfResult.error || 'Failed to generate PDF');
      }

      return pdfResult.mediaId;
    } catch (error) {
      throw new Error(`Failed to generate receipt PDF: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Generate message from template
   */
  private generateMessage(type: 'purchase' | 'sale' | 'expense', entityDetails: any): string {
    const template = this.config.messageTemplates[type];
    
    return template
      .replace('{id}', entityDetails.id)
      .replace('{date}', new Date(entityDetails.created_at).toLocaleDateString('ar-EG'))
      .replace('{amount}', entityDetails.total_amount?.toFixed(2) || '0.00')
      .replace('{supplier}', entityDetails.supplier_name || '')
      .replace('{customer}', entityDetails.customer_name || '');
  }

  /**
   * Get entity details based on type
   */
  private async getEntityDetails(type: 'purchase' | 'sale' | 'expense', entityId: string): Promise<any> {
    switch (type) {
      case 'purchase':
        return await this.getPurchaseDetails(entityId);
      case 'sale':
        return await this.getSaleDetails(entityId);
      case 'expense':
        return await this.getExpenseDetails(entityId);
      default:
        return null;
    }
  }

  /**
   * Get purchase details
   */
  private async getPurchaseDetails(purchaseId: string): Promise<any> {
    const stmt = this.db.prepare(`
      SELECT p.*, s.name as supplier_name, s.phone as supplier_phone
      FROM purchases p
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      WHERE p.id = ?
    `);
    
    return stmt.get(purchaseId);
  }

  /**
   * Get sale details
   */
  private async getSaleDetails(saleId: string): Promise<any> {
    const stmt = this.db.prepare(`
      SELECT s.*, c.name as customer_name, c.phone as customer_phone
      FROM sales s
      LEFT JOIN customers c ON s.customer_id = c.id
      WHERE s.id = ?
    `);
    
    return stmt.get(saleId);
  }

  /**
   * Get expense details
   */
  private async getExpenseDetails(expenseId: string): Promise<any> {
    const stmt = this.db.prepare(`
      SELECT * FROM expenses WHERE id = ?
    `);
    
    return stmt.get(expenseId);
  }

  /**
   * Update receipt sent status
   */
  private async updateReceiptSentStatus(type: 'purchase' | 'sale' | 'expense', entityId: string, messageId: string): Promise<void> {
    const now = new Date().toISOString();
    
    switch (type) {
      case 'purchase':
        const purchaseStmt = this.db.prepare(`
          UPDATE purchases 
          SET receipt_sent = 1, receipt_sent_at = ?, whatsapp_message_id = ?
          WHERE id = ?
        `);
        purchaseStmt.run(now, messageId, entityId);
        break;
        
      case 'sale':
        const saleStmt = this.db.prepare(`
          UPDATE sales 
          SET receipt_sent = 1, receipt_sent_at = ?, whatsapp_message_id = ?
          WHERE id = ?
        `);
        saleStmt.run(now, messageId, entityId);
        break;
        
      case 'expense':
        const expenseStmt = this.db.prepare(`
          UPDATE expenses 
          SET receipt_sent = 1, receipt_sent_at = ?, whatsapp_message_id = ?
          WHERE id = ?
        `);
        expenseStmt.run(now, messageId, entityId);
        break;
    }
  }

  /**
   * Get receipt sending history
   */
  async getReceiptHistory(institutionId: string, type?: 'purchase' | 'sale' | 'expense', limit = 50): Promise<any[]> {
    let query = `
      SELECT wm.*, 
        CASE 
          WHEN wm.related_type = 'purchase' THEN (SELECT supplier_name FROM purchases p LEFT JOIN suppliers s ON p.supplier_id = s.id WHERE p.id = wm.related_id)
          WHEN wm.related_type = 'sale' THEN (SELECT customer_name FROM sales s LEFT JOIN customers c ON s.customer_id = c.id WHERE s.id = wm.related_id)
          ELSE NULL
        END as recipient_name
      FROM whatsapp_messages wm
      WHERE wm.institution_id = ?
    `;
    
    const params: any[] = [institutionId];

    if (type) {
      query += ` AND wm.related_type = ?`;
      params.push(type);
    }

    query += ` ORDER BY wm.created_at DESC LIMIT ?`;
    params.push(limit);

    const stmt = this.db.prepare(query);
    return stmt.all(...params);
  }

  /**
   * Get receipt sending statistics
   */
  async getReceiptStats(institutionId: string): Promise<{
    total: number;
    sent: number;
    delivered: number;
    failed: number;
    byType: { purchase: number; sale: number; expense: number };
  }> {
    const stmt = this.db.prepare(`
      SELECT 
        related_type,
        status,
        COUNT(*) as count
      FROM whatsapp_messages 
      WHERE institution_id = ? AND related_type IS NOT NULL
      GROUP BY related_type, status
    `);
    
    const rows = stmt.all(institutionId) as any[];
    
    const stats = {
      total: 0,
      sent: 0,
      delivered: 0,
      failed: 0,
      byType: { purchase: 0, sale: 0, expense: 0 },
    };

    for (const row of rows) {
      stats.total += row.count;
      
      if (row.status === 'sent') stats.sent += row.count;
      if (row.status === 'delivered') stats.delivered += row.count;
      if (row.status === 'failed') stats.failed += row.count;
      
      if (row.related_type in stats.byType) {
        stats.byType[row.related_type as keyof typeof stats.byType] += row.count;
      }
    }

    return stats;
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<ReceiptWhatsAppConfig>): void {
    this.config = { ...this.config, ...newConfig };
  }

  /**
   * Get current configuration
   */
  getConfig(): ReceiptWhatsAppConfig {
    return { ...this.config };
  }

  /**
   * Test WhatsApp integration with a sample message
   */
  async testIntegration(phone: string, institutionId: string): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const testMessage = this.config.defaultLanguage === 'ar' 
      ? 'رسالة تجريبية من نظام إدارة المصنع - تم تفعيل خدمة الواتساب بنجاح'
      : 'Test message from Dairy ERP System - WhatsApp integration is working';

    return await this.whatsappService.queueMessage({
      to: phone,
      message: testMessage,
      institutionId,
      relatedType: 'expense', // Use expense as test type
      relatedId: 'test',
    });
  }
}