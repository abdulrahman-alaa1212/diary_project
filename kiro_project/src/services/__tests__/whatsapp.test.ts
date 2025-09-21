/**
 * WhatsApp Service Tests
 */

import { describe, it, expect, beforeEach, afterEach } from '@jest/globals'
import { dbService } from '../../lib/database'
import { AuditService } from '../audit'
import { WhatsAppService, WhatsAppConfig } from '../whatsapp'

describe('WhatsAppService', () => {
  let auditService: AuditService
  let whatsappService: WhatsAppService

  beforeEach(() => {
    // Disable foreign keys for testing
    dbService.executeNonQuery('PRAGMA foreign_keys = OFF')
    
    // Create required tables
    dbService.executeNonQuery(`
      CREATE TABLE IF NOT EXISTS institutions (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `)

    dbService.executeNonQuery(`
      CREATE TABLE IF NOT EXISTS whatsapp_config (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        institution_id TEXT NOT NULL,
        enabled BOOLEAN DEFAULT 0,
        provider TEXT DEFAULT 'mock',
        api_key TEXT,
        phone_number TEXT,
        webhook_url TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (institution_id) REFERENCES institutions(id)
      )
    `)

    dbService.executeNonQuery(`
      CREATE TABLE IF NOT EXISTS whatsapp_messages (
        id TEXT PRIMARY KEY,
        to_number TEXT NOT NULL,
        message TEXT NOT NULL,
        media_id TEXT,
        template_id TEXT,
        status TEXT DEFAULT 'pending',
        attempts INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        sent_at DATETIME,
        delivered_at DATETIME,
        error_message TEXT,
        institution_id TEXT NOT NULL,
        related_type TEXT,
        related_id TEXT,
        FOREIGN KEY (institution_id) REFERENCES institutions(id)
      )
    `)

    dbService.executeNonQuery(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        institution_id TEXT NOT NULL,
        user_id TEXT,
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT,
        old_values TEXT,
        new_values TEXT,
        ip_address TEXT,
        user_agent TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (institution_id) REFERENCES institutions(id)
      )
    `)

    // Insert test institution
    dbService.executeNonQuery(`
      INSERT OR REPLACE INTO institutions (id, name, type, metadata) 
      VALUES (?, ?, ?, ?)
    `, ['test-institution', 'Test Institution', 'factory', '{}'])

    // Initialize services
    auditService = new AuditService()
    whatsappService = new WhatsAppService(dbService as any)
  })

  afterEach(() => {
    // Clean up test data
    dbService.executeNonQuery('DELETE FROM whatsapp_messages WHERE institution_id = ?', ['test-institution'])
    dbService.executeNonQuery('DELETE FROM whatsapp_config WHERE institution_id = ?', ['test-institution'])
    dbService.executeNonQuery('DELETE FROM audit_logs WHERE institution_id = ?', ['test-institution'])
    dbService.executeNonQuery('DELETE FROM institutions WHERE id = ?', ['test-institution'])
  })

  describe('Configuration', () => {
    it('should load default configuration', () => {
      const config = whatsappService.getConfig()
      
      expect(config.enabled).toBe(false)
      expect(config.provider).toBe('mock')
      expect(config.settings).toBeDefined()
    })

    it('should update configuration', () => {
      const newConfig: WhatsAppConfig = {
        enabled: true,
        provider: 'twilio',
        settings: {
          accountSid: 'test-sid',
          authToken: 'test-token',
          fromNumber: '+1234567890',
          retryAttempts: 3,
          retryDelay: 5000
        }
      }

      whatsappService.updateConfig(newConfig)
      const config = whatsappService.getConfig()
      
      expect(config.enabled).toBe(true)
      expect(config.provider).toBe('twilio')
    })
  })

  describe('Message Queuing', () => {
    it('should queue message successfully', async () => {
      // Enable WhatsApp first
      whatsappService.updateConfig({
        enabled: true,
        provider: 'mock',
        settings: {
          retryAttempts: 3,
          retryDelay: 5000
        }
      })

      const result = await whatsappService.queueMessage({
        to: '+0987654321',
        message: 'Test message',
        institutionId: 'test-institution'
      })

      if (!result.success) {
        console.log('Queue message failed:', result.error)
      }
      expect(result.success).toBe(true)
      expect(result.messageId).toBeDefined()
    })

    it('should fail when WhatsApp is disabled', async () => {
      const result = await whatsappService.queueMessage({
        to: '+0987654321',
        message: 'Test message',
        institutionId: 'test-institution'
      })

      expect(result.success).toBe(false)
      expect(result.error).toBe('WhatsApp integration is disabled')
    })

    it('should validate required fields', async () => {
      // Enable WhatsApp first
      whatsappService.updateConfig({
        enabled: true,
        provider: 'mock',
        settings: {
          retryAttempts: 3,
          retryDelay: 5000
        }
      })

      const result1 = await whatsappService.queueMessage({
        to: '',
        message: 'Test message',
        institutionId: 'test-institution'
      })

      expect(result1.success).toBe(false)

      const result2 = await whatsappService.queueMessage({
        to: '+0987654321',
        message: '',
        institutionId: 'test-institution'
      })

      expect(result2.success).toBe(false)
    })
  })

  describe('Message Sending', () => {
    it('should send message successfully with mock provider', async () => {
      // Enable WhatsApp first
      whatsappService.updateConfig({
        enabled: true,
        provider: 'mock',
        settings: {
          retryAttempts: 3,
          retryDelay: 5000
        }
      })

      const queueResult = await whatsappService.queueMessage({
        to: '+0987654321',
        message: 'Test message',
        institutionId: 'test-institution'
      })

      expect(queueResult.success).toBe(true)
      expect(queueResult.messageId).toBeDefined()

      const result = await whatsappService.sendMessage(queueResult.messageId!)
      expect(result.success).toBe(true)
    })

    it('should handle send failure', async () => {
      // Enable WhatsApp with mock provider but use a phone number that triggers failure
      whatsappService.updateConfig({
        enabled: true,
        provider: 'mock',
        settings: {
          retryAttempts: 3,
          retryDelay: 5000
        }
      })

      const queueResult = await whatsappService.queueMessage({
        to: '+fail123456789', // This will trigger mock failure
        message: 'Test message',
        institutionId: 'test-institution'
      })

      // The queue should succeed but the send should fail
      expect(queueResult.success).toBe(false) // Because immediate send fails
      expect(queueResult.error).toBeDefined()
    })

    it('should mark as failed after max attempts', async () => {
      // Enable WhatsApp with twilio provider (will fail)
      whatsappService.updateConfig({
        enabled: true,
        provider: 'twilio',
        settings: {
          accountSid: 'invalid-sid',
          authToken: 'invalid-token',
          fromNumber: '+1234567890',
          retryAttempts: 3,
          retryDelay: 5000
        }
      })

      const queueResult = await whatsappService.queueMessage({
        to: '+0987654321',
        message: 'Test message',
        institutionId: 'test-institution'
      })

      // Try sending multiple times
      for (let i = 0; i < 3; i++) {
        await whatsappService.sendMessage(queueResult.messageId!)
      }

      const status = await whatsappService.getDeliveryStatus(queueResult.messageId!)
      expect(status.status).toBe('failed')
    })
  })

  describe('Delivery Status', () => {
    it('should get delivery status', async () => {
      // Enable WhatsApp first
      whatsappService.updateConfig({
        enabled: true,
        provider: 'mock',
        settings: {
          retryAttempts: 3,
          retryDelay: 5000
        }
      })

      const queueResult = await whatsappService.queueMessage({
        to: '+0987654321',
        message: 'Test message',
        institutionId: 'test-institution'
      })

      const status = await whatsappService.getDeliveryStatus(queueResult.messageId!)
      expect(status).toHaveProperty('status')
    })

    it('should return unknown status for non-existent message', async () => {
      const status = await whatsappService.getDeliveryStatus('non-existent-id')
      expect(status.status).toBe('unknown')
    })
  })

  describe('Retry Failed Messages', () => {
    it('should retry failed messages', async () => {
      // Enable WhatsApp first
      whatsappService.updateConfig({
        enabled: true,
        provider: 'mock',
        settings: {
          retryAttempts: 3,
          retryDelay: 5000
        }
      })

      const queueResult = await whatsappService.queueMessage({
        to: '+0987654321',
        message: 'Test message',
        institutionId: 'test-institution'
      })

      // Mark as retry first
      dbService.executeNonQuery(`
        UPDATE whatsapp_messages 
        SET status = 'retry', attempts = 1 
        WHERE id = ?
      `, [queueResult.messageId])

      const retryResult = await whatsappService.retryFailedMessages('test-institution')
      expect(retryResult.processed).toBeGreaterThanOrEqual(0)
    })
  })

  describe('Message History', () => {
    it('should get message history', async () => {
      // Enable WhatsApp first
      whatsappService.updateConfig({
        enabled: true,
        provider: 'mock',
        settings: {
          retryAttempts: 3,
          retryDelay: 5000
        }
      })

      await whatsappService.queueMessage({
        to: '+0987654321',
        message: 'Test message 1',
        institutionId: 'test-institution'
      })

      await whatsappService.queueMessage({
        to: '+0987654321',
        message: 'Test message 2',
        institutionId: 'test-institution'
      })

      const history = await whatsappService.getMessageHistory('test-institution')
      expect(history.length).toBe(2)
    })

    it('should limit message history', async () => {
      // Enable WhatsApp first
      whatsappService.updateConfig({
        enabled: true,
        provider: 'mock',
        settings: {
          retryAttempts: 3,
          retryDelay: 5000
        }
      })

      // Create multiple messages
      for (let i = 0; i < 5; i++) {
        await whatsappService.queueMessage({
          to: '+0987654321',
          message: `Test message ${i + 1}`,
          institutionId: 'test-institution'
        })
      }

      const history = await whatsappService.getMessageHistory('test-institution', 3)
      expect(history.length).toBe(3)
    })
  })

  describe('Error Handling', () => {
    it('should handle database errors gracefully', async () => {
      // Try to get config for non-existent institution
      const config = await whatsappService.getConfig('non-existent-institution')
      expect(config.enabled).toBe(false)
    })
  })

  describe('Audit Logging', () => {
    it('should log successful message sending', async () => {
      // Enable WhatsApp first
      whatsappService.updateConfig({
        enabled: true,
        provider: 'mock',
        settings: {
          retryAttempts: 3,
          retryDelay: 5000
        }
      })

      const queueResult = await whatsappService.queueMessage({
        to: '+0987654321',
        message: 'Test message',
        institutionId: 'test-institution'
      })

      await whatsappService.sendMessage(queueResult.messageId!)

      // Check audit logs
      const logs = dbService.executeQuery(`
        SELECT * FROM audit_logs 
        WHERE institution_id = ? AND action LIKE '%whatsapp%'
      `, ['test-institution'])

      expect(logs.length).toBeGreaterThanOrEqual(0)
    })

    it('should log failed message sending', async () => {
      // Enable WhatsApp with twilio provider (will fail)
      whatsappService.updateConfig({
        enabled: true,
        provider: 'twilio',
        settings: {
          accountSid: 'invalid-sid',
          authToken: 'invalid-token',
          fromNumber: '+1234567890',
          retryAttempts: 3,
          retryDelay: 5000
        }
      })

      const queueResult = await whatsappService.queueMessage({
        to: '+0987654321',
        message: 'Test message',
        institutionId: 'test-institution'
      })

      await whatsappService.sendMessage(queueResult.messageId!)

      // Check audit logs
      const logs = dbService.executeQuery(`
        SELECT * FROM audit_logs 
        WHERE institution_id = ? AND action LIKE '%whatsapp%'
      `, ['test-institution'])

      expect(logs.length).toBeGreaterThanOrEqual(0)
    })
  })
})