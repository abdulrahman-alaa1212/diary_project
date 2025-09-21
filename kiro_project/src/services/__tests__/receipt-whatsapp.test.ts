/**
 * Receipt WhatsApp Service Tests
 */

import { Database } from '../../lib/database';
import { AuditService } from '../audit';
import { WhatsAppService } from '../whatsapp';
import { MessageQueueService } from '../message-queue';
import { ReceiptWhatsAppService } from '../receipt-whatsapp';
import fs from 'fs';
import path from 'path';

// Test database path
const TEST_DB_PATH = path.join(__dirname, 'test_receipt_whatsapp.db');

describe('ReceiptWhatsAppService', () => {
  let db: Database;
  let auditService: AuditService;
  let whatsappService: WhatsAppService;
  let queueService: MessageQueueService;
  let receiptService: ReceiptWhatsAppService;

  beforeEach(() => {
    // Remove test database if it exists
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH);
    }

    // Create test database
    db = new Database(TEST_DB_PATH);
    
    // Create required tables
    db.exec(`
      CREATE TABLE institutions (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    db.exec(`
      CREATE TABLE suppliers (
        id TEXT PRIMARY KEY,
        institution_id TEXT NOT NULL,
        name TEXT NOT NULL,
        phone TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    db.exec(`
      CREATE TABLE customers (
        id TEXT PRIMARY KEY,
        institution_id TEXT NOT NULL,
        name TEXT NOT NULL,
        phone TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    db.exec(`
      CREATE TABLE purchases (
        id TEXT PRIMARY KEY,
        institution_id TEXT NOT NULL,
        supplier_id TEXT NOT NULL,
        date DATE NOT NULL,
        total REAL NOT NULL,
        receipt_sent INTEGER DEFAULT 0,
        receipt_sent_at DATETIME,
        receipt_pdf_id TEXT,
        whatsapp_message_id TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    db.exec(`
      CREATE TABLE sales (
        id TEXT PRIMARY KEY,
        institution_id TEXT NOT NULL,
        customer_id TEXT,
        customer_name TEXT,
        date DATE NOT NULL,
        total REAL NOT NULL,
        receipt_sent INTEGER DEFAULT 0,
        receipt_sent_at DATETIME,
        receipt_pdf_id TEXT,
        whatsapp_message_id TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    db.exec(`
      CREATE TABLE expenses (
        id TEXT PRIMARY KEY,
        institution_id TEXT NOT NULL,
        date DATE NOT NULL,
        category TEXT NOT NULL,
        description TEXT,
        amount REAL NOT NULL,
        receipt_sent INTEGER DEFAULT 0,
        receipt_sent_at DATETIME,
        receipt_pdf_id TEXT,
        whatsapp_message_id TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    db.exec(`
      CREATE TABLE whatsapp_messages (
        id TEXT PRIMARY KEY,
        to_number TEXT NOT NULL,
        message TEXT NOT NULL,
        media_id TEXT,
        template_id TEXT,
        status TEXT NOT NULL,
        attempts INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        sent_at DATETIME,
        delivered_at DATETIME,
        error_message TEXT,
        institution_id TEXT NOT NULL,
        related_type TEXT,
        related_id TEXT
      )
    `);

    db.exec(`
      CREATE TABLE queue_jobs (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        payload TEXT NOT NULL,
        status TEXT NOT NULL,
        attempts INTEGER DEFAULT 0,
        max_attempts INTEGER DEFAULT 3,
        next_run_at DATETIME NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        completed_at DATETIME,
        error_message TEXT,
        institution_id TEXT NOT NULL
      )
    `);

    db.exec(`
      CREATE TABLE audit_logs (
        id TEXT PRIMARY KEY,
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        details TEXT DEFAULT '{}',
        institution_id TEXT NOT NULL,
        user_id TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Insert test data
    db.prepare('INSERT INTO institutions (id, name) VALUES (?, ?)').run('test-inst', 'Test Institution');
    
    db.prepare('INSERT INTO suppliers (id, institution_id, name, phone) VALUES (?, ?, ?, ?)')
      .run('supplier-1', 'test-inst', 'Test Supplier', '+1234567890');
    
    db.prepare('INSERT INTO customers (id, institution_id, name, phone) VALUES (?, ?, ?, ?)')
      .run('customer-1', 'test-inst', 'Test Customer', '+0987654321');

    db.prepare('INSERT INTO purchases (id, institution_id, supplier_id, date, total) VALUES (?, ?, ?, ?, ?)')
      .run('purchase-1', 'test-inst', 'supplier-1', '2024-01-15', 1000.00);

    db.prepare('INSERT INTO sales (id, institution_id, customer_id, customer_name, date, total) VALUES (?, ?, ?, ?, ?, ?)')
      .run('sale-1', 'test-inst', 'customer-1', 'Test Customer', '2024-01-15', 500.00);

    db.prepare('INSERT INTO expenses (id, institution_id, date, category, description, amount) VALUES (?, ?, ?, ?, ?, ?)')
      .run('expense-1', 'test-inst', '2024-01-15', 'utilities', 'Electricity bill', 200.00);

    // Initialize services
    auditService = new AuditService(db);
    whatsappService = new WhatsAppService(db, auditService);
    queueService = new MessageQueueService(db, auditService);
    receiptService = new ReceiptWhatsAppService(db, auditService, whatsappService, queueService);

    // Enable WhatsApp for testing
    whatsappService.updateConfig({ enabled: true, provider: 'mock' });
    receiptService.updateConfig({ enabled: true });
  });

  afterEach(() => {
    db.close();
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH);
    }
  });

  describe('Configuration', () => {
    test('should load default configuration', () => {
      const config = receiptService.getConfig();
      expect(config.enabled).toBe(true);
      expect(config.messageTemplates).toBeDefined();
      expect(config.messageTemplates.purchase).toContain('{id}');
      expect(config.messageTemplates.sale).toContain('{id}');
      expect(config.messageTemplates.expense).toContain('{id}');
    });

    test('should update configuration', () => {
      const newConfig = {
        enabled: false,
        autoSendOnPurchase: true,
        messageTemplates: {
          purchase: 'Custom purchase template {id}',
          sale: 'Custom sale template {id}',
          expense: 'Custom expense template {id}',
        }
      };

      receiptService.updateConfig(newConfig);
      const config = receiptService.getConfig();
      
      expect(config.enabled).toBe(false);
      expect(config.autoSendOnPurchase).toBe(true);
      expect(config.messageTemplates.purchase).toBe('Custom purchase template {id}');
    });
  });

  describe('Receipt Sending', () => {
    test('should send purchase receipt successfully', async () => {
      const result = await receiptService.sendReceipt({
        type: 'purchase',
        entityId: 'purchase-1',
        recipientPhone: '+1234567890',
        institutionId: 'test-inst',
      });

      expect(result.success).toBe(true);
      expect(result.messageId).toBeDefined();

      // Verify message was queued
      const messages = await whatsappService.getMessageHistory('test-inst', 10);
      expect(messages).toHaveLength(1);
      expect(messages[0].to).toBe('+1234567890');
      expect(messages[0].message).toContain('purchase-1');
      expect(messages[0].relatedType).toBe('purchase');
      expect(messages[0].relatedId).toBe('purchase-1');

      // Verify purchase was updated
      const purchase = db.prepare('SELECT * FROM purchases WHERE id = ?').get('purchase-1') as any;
      expect(purchase.receipt_sent).toBe(1);
      expect(purchase.receipt_sent_at).toBeDefined();
      expect(purchase.whatsapp_message_id).toBe(result.messageId);
    });

    test('should send sale receipt successfully', async () => {
      const result = await receiptService.sendReceipt({
        type: 'sale',
        entityId: 'sale-1',
        recipientPhone: '+0987654321',
        institutionId: 'test-inst',
      });

      expect(result.success).toBe(true);
      expect(result.messageId).toBeDefined();

      // Verify sale was updated
      const sale = db.prepare('SELECT * FROM sales WHERE id = ?').get('sale-1') as any;
      expect(sale.receipt_sent).toBe(1);
      expect(sale.receipt_sent_at).toBeDefined();
      expect(sale.whatsapp_message_id).toBe(result.messageId);
    });

    test('should send expense receipt successfully', async () => {
      const result = await receiptService.sendReceipt({
        type: 'expense',
        entityId: 'expense-1',
        recipientPhone: '+1111111111',
        institutionId: 'test-inst',
      });

      expect(result.success).toBe(true);
      expect(result.messageId).toBeDefined();

      // Verify expense was updated
      const expense = db.prepare('SELECT * FROM expenses WHERE id = ?').get('expense-1') as any;
      expect(expense.receipt_sent).toBe(1);
      expect(expense.receipt_sent_at).toBeDefined();
      expect(expense.whatsapp_message_id).toBe(result.messageId);
    });

    test('should use custom message when provided', async () => {
      const customMessage = 'Custom receipt message for testing';
      
      const result = await receiptService.sendReceipt({
        type: 'purchase',
        entityId: 'purchase-1',
        recipientPhone: '+1234567890',
        institutionId: 'test-inst',
        customMessage,
      });

      expect(result.success).toBe(true);

      // Verify custom message was used
      const messages = await whatsappService.getMessageHistory('test-inst', 10);
      expect(messages[0].message).toBe(customMessage);
    });

    test('should fail when receipt WhatsApp is disabled', async () => {
      receiptService.updateConfig({ enabled: false });

      const result = await receiptService.sendReceipt({
        type: 'purchase',
        entityId: 'purchase-1',
        recipientPhone: '+1234567890',
        institutionId: 'test-inst',
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Receipt WhatsApp integration is disabled');
    });

    test('should fail for non-existent entity', async () => {
      const result = await receiptService.sendReceipt({
        type: 'purchase',
        entityId: 'non-existent',
        recipientPhone: '+1234567890',
        institutionId: 'test-inst',
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('purchase not found');
    });
  });

  describe('Auto-Send Functionality', () => {
    test('should auto-send purchase receipt', async () => {
      receiptService.updateConfig({ autoSendOnPurchase: true });

      const result = await receiptService.autoSendPurchaseReceipt('purchase-1', 'test-inst');
      expect(result.success).toBe(true);
      expect(result.messageId).toBeDefined();

      // Verify message was sent to supplier phone
      const messages = await whatsappService.getMessageHistory('test-inst', 10);
      expect(messages[0].to).toBe('+1234567890'); // Supplier phone
    });

    test('should auto-send sale receipt', async () => {
      receiptService.updateConfig({ autoSendOnSale: true });

      const result = await receiptService.autoSendSaleReceipt('sale-1', 'test-inst');
      expect(result.success).toBe(true);
      expect(result.messageId).toBeDefined();

      // Verify message was sent to customer phone
      const messages = await whatsappService.getMessageHistory('test-inst', 10);
      expect(messages[0].to).toBe('+0987654321'); // Customer phone
    });

    test('should fail auto-send when disabled', async () => {
      receiptService.updateConfig({ autoSendOnPurchase: false });

      const result = await receiptService.autoSendPurchaseReceipt('purchase-1', 'test-inst');
      expect(result.success).toBe(false);
      expect(result.error).toBe('Auto-send for purchases is disabled');
    });

    test('should fail auto-send when phone number missing', async () => {
      // Update supplier to remove phone
      db.prepare('UPDATE suppliers SET phone = NULL WHERE id = ?').run('supplier-1');

      receiptService.updateConfig({ autoSendOnPurchase: true });

      const result = await receiptService.autoSendPurchaseReceipt('purchase-1', 'test-inst');
      expect(result.success).toBe(false);
      expect(result.error).toBe('Supplier phone number not available');
    });
  });

  describe('Message Templates', () => {
    test('should generate message from template with placeholders', async () => {
      const result = await receiptService.sendReceipt({
        type: 'purchase',
        entityId: 'purchase-1',
        recipientPhone: '+1234567890',
        institutionId: 'test-inst',
      });

      expect(result.success).toBe(true);

      const messages = await whatsappService.getMessageHistory('test-inst', 10);
      const message = messages[0].message;
      
      expect(message).toContain('purchase-1');
      expect(message).toContain('2024'); // Date should be formatted
      expect(message).not.toContain('{id}'); // Placeholder should be replaced
      expect(message).not.toContain('{date}'); // Placeholder should be replaced
    });

    test('should handle Arabic message templates', async () => {
      receiptService.updateConfig({
        messageTemplates: {
          purchase: 'إثبات استلام: فاتورة رقم {id} بتاريخ {date}',
          sale: 'إيصال بيع رقم {id} بتاريخ {date}',
          expense: 'إيصال مصروف رقم {id} بتاريخ {date}',
        }
      });

      const result = await receiptService.sendReceipt({
        type: 'purchase',
        entityId: 'purchase-1',
        recipientPhone: '+1234567890',
        institutionId: 'test-inst',
      });

      expect(result.success).toBe(true);

      const messages = await whatsappService.getMessageHistory('test-inst', 10);
      const message = messages[0].message;
      
      expect(message).toContain('إثبات استلام');
      expect(message).toContain('purchase-1');
    });
  });

  describe('Receipt History', () => {
    test('should get receipt history', async () => {
      // Send multiple receipts
      await receiptService.sendReceipt({
        type: 'purchase',
        entityId: 'purchase-1',
        recipientPhone: '+1234567890',
        institutionId: 'test-inst',
      });

      await receiptService.sendReceipt({
        type: 'sale',
        entityId: 'sale-1',
        recipientPhone: '+0987654321',
        institutionId: 'test-inst',
      });

      const history = await receiptService.getReceiptHistory('test-inst');
      expect(history).toHaveLength(2);
    });

    test('should filter receipt history by type', async () => {
      // Send receipts of different types
      await receiptService.sendReceipt({
        type: 'purchase',
        entityId: 'purchase-1',
        recipientPhone: '+1234567890',
        institutionId: 'test-inst',
      });

      await receiptService.sendReceipt({
        type: 'sale',
        entityId: 'sale-1',
        recipientPhone: '+0987654321',
        institutionId: 'test-inst',
      });

      const purchaseHistory = await receiptService.getReceiptHistory('test-inst', 'purchase');
      expect(purchaseHistory).toHaveLength(1);
      expect(purchaseHistory[0].related_type).toBe('purchase');

      const saleHistory = await receiptService.getReceiptHistory('test-inst', 'sale');
      expect(saleHistory).toHaveLength(1);
      expect(saleHistory[0].related_type).toBe('sale');
    });
  });

  describe('Receipt Statistics', () => {
    test('should get receipt statistics', async () => {
      // Send receipts with different outcomes
      await receiptService.sendReceipt({
        type: 'purchase',
        entityId: 'purchase-1',
        recipientPhone: '+1234567890',
        institutionId: 'test-inst',
      });

      await receiptService.sendReceipt({
        type: 'sale',
        entityId: 'sale-1',
        recipientPhone: '+0987654321',
        institutionId: 'test-inst',
      });

      // Manually update one message to delivered status
      db.prepare('UPDATE whatsapp_messages SET status = ? WHERE related_type = ?')
        .run('delivered', 'purchase');

      const stats = await receiptService.getReceiptStats('test-inst');
      expect(stats.total).toBe(2);
      expect(stats.delivered).toBe(1);
      expect(stats.sent).toBe(1);
      expect(stats.byType.purchase).toBe(1);
      expect(stats.byType.sale).toBe(1);
    });
  });

  describe('Test Integration', () => {
    test('should send test message', async () => {
      const result = await receiptService.testIntegration('+1234567890', 'test-inst');
      expect(result.success).toBe(true);
      expect(result.messageId).toBeDefined();

      const messages = await whatsappService.getMessageHistory('test-inst', 10);
      expect(messages).toHaveLength(1);
      expect(messages[0].to).toBe('+1234567890');
      expect(messages[0].message).toContain('تجريبية'); // Arabic test message
    });

    test('should send English test message', async () => {
      receiptService.updateConfig({ defaultLanguage: 'en' });

      const result = await receiptService.testIntegration('+1234567890', 'test-inst');
      expect(result.success).toBe(true);

      const messages = await whatsappService.getMessageHistory('test-inst', 10);
      expect(messages[0].message).toContain('Test message'); // English test message
    });
  });

  describe('Error Handling', () => {
    test('should handle WhatsApp service errors', async () => {
      // Disable WhatsApp service
      whatsappService.updateConfig({ enabled: false });

      const result = await receiptService.sendReceipt({
        type: 'purchase',
        entityId: 'purchase-1',
        recipientPhone: '+1234567890',
        institutionId: 'test-inst',
      });

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    test('should handle database errors gracefully', async () => {
      // Close database to simulate error
      db.close();

      const result = await receiptService.sendReceipt({
        type: 'purchase',
        entityId: 'purchase-1',
        recipientPhone: '+1234567890',
        institutionId: 'test-inst',
      });

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  describe('Audit Logging', () => {
    test('should log receipt sending', async () => {
      await receiptService.sendReceipt({
        type: 'purchase',
        entityId: 'purchase-1',
        recipientPhone: '+1234567890',
        institutionId: 'test-inst',
      });

      // Check audit logs
      const logs = db.prepare('SELECT * FROM audit_logs WHERE action = ?').all('receipt_sent_whatsapp');
      expect(logs).toHaveLength(1);
      expect(logs[0].entity_type).toBe('purchase');
      expect(logs[0].entity_id).toBe('purchase-1');
    });
  });
});