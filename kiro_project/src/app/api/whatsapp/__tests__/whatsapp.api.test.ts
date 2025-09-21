/**
 * WhatsApp API Integration Tests
 */

import { NextRequest } from 'next/server';
import { POST as sendPost } from '../send/route';
import { POST as receiptPost } from '../receipt/route';
import { GET as statusGet } from '../status/[messageId]/route';
import { GET as configGet, PUT as configPut } from '../config/route';
import { GET as historyGet } from '../history/route';
import { POST as testPost } from '../test/route';
import { GET as queueGet, POST as queuePost } from '../queue/route';
import { Database } from '../../../../lib/database';
import fs from 'fs';
import path from 'path';

// Mock auth middleware
jest.mock('../../../../lib/auth-middleware', () => ({
  withAuth: jest.fn((request, handler) => {
    const mockUser = { id: 'test-user', username: 'testuser' };
    return handler(request, { user: mockUser });
  }),
}));

// Test database path
const TEST_DB_PATH = path.join(__dirname, 'test_whatsapp_api.db');

describe('WhatsApp API Endpoints', () => {
  let db: Database;

  beforeEach(() => {
    // Remove test database if it exists
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH);
    }

    // Set test database path
    process.env.DB_PATH = TEST_DB_PATH;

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
    db.prepare('INSERT INTO purchases (id, institution_id, supplier_id, date, total) VALUES (?, ?, ?, ?, ?)')
      .run('purchase-1', 'test-inst', 'supplier-1', '2024-01-15', 1000.00);

    // Set environment variables for testing
    process.env.WHATSAPP_ENABLED = 'true';
    process.env.WHATSAPP_PROVIDER = 'mock';
    process.env.RECEIPT_WHATSAPP_ENABLED = 'true';
  });

  afterEach(() => {
    db.close();
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH);
    }
    delete process.env.DB_PATH;
    delete process.env.WHATSAPP_ENABLED;
    delete process.env.WHATSAPP_PROVIDER;
    delete process.env.RECEIPT_WHATSAPP_ENABLED;
  });

  describe('POST /api/whatsapp/send', () => {
    test('should send WhatsApp message successfully', async () => {
      const request = new NextRequest('http://localhost/api/whatsapp/send', {
        method: 'POST',
        body: JSON.stringify({
          to: '+1234567890',
          message: 'Test message',
          institutionId: 'test-inst',
          type: 'purchase',
          entityId: 'purchase-1',
        }),
      });

      const response = await sendPost(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.messageId).toBeDefined();
      expect(data.message).toBe('WhatsApp message queued successfully');
    });

    test('should validate required fields', async () => {
      const request = new NextRequest('http://localhost/api/whatsapp/send', {
        method: 'POST',
        body: JSON.stringify({
          to: '',
          message: 'Test message',
          institutionId: 'test-inst',
        }),
      });

      const response = await sendPost(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toContain('Missing required fields');
    });

    test('should validate phone number format', async () => {
      const request = new NextRequest('http://localhost/api/whatsapp/send', {
        method: 'POST',
        body: JSON.stringify({
          to: 'invalid-phone',
          message: 'Test message',
          institutionId: 'test-inst',
        }),
      });

      const response = await sendPost(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toBe('Invalid phone number format');
    });
  });

  describe('POST /api/whatsapp/receipt', () => {
    test('should send receipt successfully', async () => {
      const request = new NextRequest('http://localhost/api/whatsapp/receipt', {
        method: 'POST',
        body: JSON.stringify({
          type: 'purchase',
          entityId: 'purchase-1',
          recipientPhone: '+1234567890',
          institutionId: 'test-inst',
        }),
      });

      const response = await receiptPost(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.messageId).toBeDefined();
      expect(data.message).toBe('Receipt sent via WhatsApp successfully');
    });

    test('should validate receipt type', async () => {
      const request = new NextRequest('http://localhost/api/whatsapp/receipt', {
        method: 'POST',
        body: JSON.stringify({
          type: 'invalid-type',
          entityId: 'purchase-1',
          recipientPhone: '+1234567890',
          institutionId: 'test-inst',
        }),
      });

      const response = await receiptPost(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toBe('Invalid type. Must be: purchase, sale, or expense');
    });

    test('should validate required fields for receipt', async () => {
      const request = new NextRequest('http://localhost/api/whatsapp/receipt', {
        method: 'POST',
        body: JSON.stringify({
          type: 'purchase',
          entityId: '',
          recipientPhone: '+1234567890',
          institutionId: 'test-inst',
        }),
      });

      const response = await receiptPost(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toContain('Missing required fields');
    });
  });

  describe('GET /api/whatsapp/status/[messageId]', () => {
    test('should get message status', async () => {
      // First create a message
      const sendRequest = new NextRequest('http://localhost/api/whatsapp/send', {
        method: 'POST',
        body: JSON.stringify({
          to: '+1234567890',
          message: 'Test message',
          institutionId: 'test-inst',
        }),
      });

      const sendResponse = await sendPost(sendRequest);
      const sendData = await sendResponse.json();
      const messageId = sendData.messageId;

      // Then get its status
      const statusRequest = new NextRequest(`http://localhost/api/whatsapp/status/${messageId}`);
      const statusResponse = await statusGet(statusRequest, { params: { messageId } });
      const statusData = await statusResponse.json();

      expect(statusResponse.status).toBe(200);
      expect(statusData.success).toBe(true);
      expect(statusData.messageId).toBe(messageId);
      expect(statusData.status).toBeDefined();
    });

    test('should handle non-existent message', async () => {
      const request = new NextRequest('http://localhost/api/whatsapp/status/non-existent');
      const response = await statusGet(request, { params: { messageId: 'non-existent' } });
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.status).toBe('unknown');
    });
  });

  describe('GET /api/whatsapp/config', () => {
    test('should get configuration', async () => {
      const request = new NextRequest('http://localhost/api/whatsapp/config');
      const response = await configGet(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.whatsapp).toBeDefined();
      expect(data.receipt).toBeDefined();
      expect(data.whatsapp.provider).toBe('mock');
      expect(data.whatsapp.enabled).toBe(true);
    });
  });

  describe('PUT /api/whatsapp/config', () => {
    test('should update configuration', async () => {
      const request = new NextRequest('http://localhost/api/whatsapp/config', {
        method: 'PUT',
        body: JSON.stringify({
          institutionId: 'test-inst',
          whatsapp: {
            enabled: false,
            provider: 'twilio',
          },
          receipt: {
            enabled: false,
            autoSendOnPurchase: true,
          },
        }),
      });

      const response = await configPut(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.message).toBe('Configuration updated successfully');
    });

    test('should require institution ID', async () => {
      const request = new NextRequest('http://localhost/api/whatsapp/config', {
        method: 'PUT',
        body: JSON.stringify({
          whatsapp: { enabled: false },
        }),
      });

      const response = await configPut(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toBe('Institution ID is required');
    });
  });

  describe('GET /api/whatsapp/history', () => {
    test('should get message history', async () => {
      // First send a message
      const sendRequest = new NextRequest('http://localhost/api/whatsapp/send', {
        method: 'POST',
        body: JSON.stringify({
          to: '+1234567890',
          message: 'Test message',
          institutionId: 'test-inst',
        }),
      });
      await sendPost(sendRequest);

      // Then get history
      const historyRequest = new NextRequest('http://localhost/api/whatsapp/history?institutionId=test-inst');
      const response = await historyGet(historyRequest);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.messages).toBeDefined();
      expect(data.receiptHistory).toBeDefined();
      expect(data.stats).toBeDefined();
      expect(data.messages.length).toBeGreaterThan(0);
    });

    test('should require institution ID', async () => {
      const request = new NextRequest('http://localhost/api/whatsapp/history');
      const response = await historyGet(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toBe('Institution ID is required');
    });
  });

  describe('POST /api/whatsapp/test', () => {
    test('should send test message', async () => {
      const request = new NextRequest('http://localhost/api/whatsapp/test', {
        method: 'POST',
        body: JSON.stringify({
          phone: '+1234567890',
          institutionId: 'test-inst',
        }),
      });

      const response = await testPost(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.messageId).toBeDefined();
      expect(data.message).toBe('Test message sent successfully');
    });

    test('should validate phone number for test', async () => {
      const request = new NextRequest('http://localhost/api/whatsapp/test', {
        method: 'POST',
        body: JSON.stringify({
          phone: 'invalid-phone',
          institutionId: 'test-inst',
        }),
      });

      const response = await testPost(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toBe('Invalid phone number format');
    });
  });

  describe('GET /api/whatsapp/queue', () => {
    test('should get queue statistics', async () => {
      const request = new NextRequest('http://localhost/api/whatsapp/queue?institutionId=test-inst');
      const response = await queueGet(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.stats).toBeDefined();
      expect(data.stats.total).toBeDefined();
      expect(data.stats.pending).toBeDefined();
      expect(data.stats.completed).toBeDefined();
      expect(data.stats.failed).toBeDefined();
    });
  });

  describe('POST /api/whatsapp/queue', () => {
    test('should process queue jobs', async () => {
      const request = new NextRequest('http://localhost/api/whatsapp/queue', {
        method: 'POST',
        body: JSON.stringify({
          action: 'process',
          institutionId: 'test-inst',
        }),
      });

      const response = await queuePost(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.message).toBe('Queue processing completed');
      expect(data.result).toBeDefined();
      expect(data.result.processed).toBeDefined();
    });

    test('should retry failed messages', async () => {
      const request = new NextRequest('http://localhost/api/whatsapp/queue', {
        method: 'POST',
        body: JSON.stringify({
          action: 'retry',
          institutionId: 'test-inst',
        }),
      });

      const response = await queuePost(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.message).toBe('Failed messages retry completed');
      expect(data.result).toBeDefined();
    });

    test('should cleanup old jobs', async () => {
      const request = new NextRequest('http://localhost/api/whatsapp/queue', {
        method: 'POST',
        body: JSON.stringify({
          action: 'cleanup',
          olderThanDays: 7,
        }),
      });

      const response = await queuePost(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.message).toContain('Cleaned up');
      expect(data.cleanedCount).toBeDefined();
    });

    test('should validate action parameter', async () => {
      const request = new NextRequest('http://localhost/api/whatsapp/queue', {
        method: 'POST',
        body: JSON.stringify({
          action: 'invalid-action',
        }),
      });

      const response = await queuePost(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toContain('Invalid action');
    });

    test('should require institution ID for retry', async () => {
      const request = new NextRequest('http://localhost/api/whatsapp/queue', {
        method: 'POST',
        body: JSON.stringify({
          action: 'retry',
        }),
      });

      const response = await queuePost(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toBe('Institution ID is required for retry action');
    });
  });

  describe('Error Handling', () => {
    test('should handle malformed JSON', async () => {
      const request = new NextRequest('http://localhost/api/whatsapp/send', {
        method: 'POST',
        body: 'invalid-json',
      });

      const response = await sendPost(request);
      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.error).toBe('Internal server error');
    });

    test('should handle database connection errors', async () => {
      // Close database to simulate connection error
      db.close();

      const request = new NextRequest('http://localhost/api/whatsapp/send', {
        method: 'POST',
        body: JSON.stringify({
          to: '+1234567890',
          message: 'Test message',
          institutionId: 'test-inst',
        }),
      });

      const response = await sendPost(request);
      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.error).toBe('Internal server error');
    });
  });

  describe('Authentication', () => {
    test('should include user information in audit logs', async () => {
      const request = new NextRequest('http://localhost/api/whatsapp/send', {
        method: 'POST',
        body: JSON.stringify({
          to: '+1234567890',
          message: 'Test message',
          institutionId: 'test-inst',
        }),
      });

      const response = await sendPost(request);
      expect(response.status).toBe(200);

      // Check that audit log includes user ID
      const logs = db.prepare('SELECT * FROM audit_logs WHERE action = ?').all('whatsapp_api_send');
      expect(logs).toHaveLength(1);
      expect(logs[0].user_id).toBe('test-user');
    });
  });
});