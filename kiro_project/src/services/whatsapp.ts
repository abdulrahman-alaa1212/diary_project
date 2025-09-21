/**
 * WhatsApp Integration Service
 * Provides configurable WhatsApp messaging with multiple provider support
 */

import { Database } from '../lib/database';
import { AuditService } from './audit';

// Types and interfaces
export interface WhatsAppConfig {
  provider: 'mock' | 'twilio' | 'whatsapp-business';
  enabled: boolean;
  settings: {
    // Twilio settings
    accountSid?: string;
    authToken?: string;
    fromNumber?: string;
    
    // WhatsApp Business API settings
    accessToken?: string;
    phoneNumberId?: string;
    
    // General settings
    retryAttempts?: number;
    retryDelay?: number;
  };
}

export interface WhatsAppMessage {
  id: string;
  to: string;
  message: string;
  mediaId?: string;
  templateId?: string;
  status: 'pending' | 'sent' | 'delivered' | 'failed' | 'retry';
  attempts: number;
  createdAt: string;
  sentAt?: string;
  deliveredAt?: string;
  errorMessage?: string;
  institutionId: string;
  relatedType?: 'purchase' | 'sale' | 'expense';
  relatedId?: string;
}

export interface WhatsAppProvider {
  name: string;
  sendMessage(to: string, message: string, mediaId?: string): Promise<{ success: boolean; messageId?: string; error?: string }>;
  getDeliveryStatus(messageId: string): Promise<{ status: string; deliveredAt?: string }>;
}

// Mock Provider for testing
class MockWhatsAppProvider implements WhatsAppProvider {
  name = 'mock';

  async sendMessage(to: string, message: string, mediaId?: string): Promise<{ success: boolean; messageId?: string; error?: string }> {
    // Simulate API call delay
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // Mock success/failure based on phone number for testing
    if (to.includes('fail')) {
      return { success: false, error: 'Mock failure for testing' };
    }
    
    return { 
      success: true, 
      messageId: `mock_${Date.now()}_${Math.random().toString(36).substr(2, 9)}` 
    };
  }

  async getDeliveryStatus(messageId: string): Promise<{ status: string; deliveredAt?: string }> {
    // Mock delivery status
    return { 
      status: 'delivered', 
      deliveredAt: new Date().toISOString() 
    };
  }
}

// Twilio Provider
class TwilioWhatsAppProvider implements WhatsAppProvider {
  name = 'twilio';
  private config: WhatsAppConfig['settings'];

  constructor(config: WhatsAppConfig['settings']) {
    this.config = config;
  }

  async sendMessage(to: string, message: string, mediaId?: string): Promise<{ success: boolean; messageId?: string; error?: string }> {
    try {
      // TODO: Implement actual Twilio API call
      // This is a placeholder for the actual implementation
      const response = await this.callTwilioAPI(to, message, mediaId);
      return { success: true, messageId: response.sid };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  async getDeliveryStatus(messageId: string): Promise<{ status: string; deliveredAt?: string }> {
    try {
      // TODO: Implement actual Twilio status check
      return { status: 'delivered', deliveredAt: new Date().toISOString() };
    } catch (error) {
      return { status: 'unknown' };
    }
  }

  private async callTwilioAPI(to: string, message: string, mediaId?: string): Promise<any> {
    // Placeholder for actual Twilio implementation
    // In production, this would use the Twilio SDK
    throw new Error('Twilio integration not yet implemented - use mock provider for testing');
  }
}

// WhatsApp Business API Provider
class WhatsAppBusinessProvider implements WhatsAppProvider {
  name = 'whatsapp-business';
  private config: WhatsAppConfig['settings'];

  constructor(config: WhatsAppConfig['settings']) {
    this.config = config;
  }

  async sendMessage(to: string, message: string, mediaId?: string): Promise<{ success: boolean; messageId?: string; error?: string }> {
    try {
      // TODO: Implement actual WhatsApp Business API call
      const response = await this.callWhatsAppAPI(to, message, mediaId);
      return { success: true, messageId: response.messages[0].id };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  async getDeliveryStatus(messageId: string): Promise<{ status: string; deliveredAt?: string }> {
    try {
      // TODO: Implement actual WhatsApp Business API status check
      return { status: 'delivered', deliveredAt: new Date().toISOString() };
    } catch (error) {
      return { status: 'unknown' };
    }
  }

  private async callWhatsAppAPI(to: string, message: string, mediaId?: string): Promise<any> {
    // Placeholder for actual WhatsApp Business API implementation
    throw new Error('WhatsApp Business API integration not yet implemented - use mock provider for testing');
  }
}

export class WhatsAppService {
  private db: Database;
  private config: WhatsAppConfig;
  private provider: WhatsAppProvider;

  constructor(db: Database) {
    this.db = db;
    this.config = this.loadConfig();
    this.provider = this.createProvider();
  }

  private loadConfig(): WhatsAppConfig {
    // Load configuration from environment or database
    // Default to mock provider for development
    return {
      provider: (process.env.WHATSAPP_PROVIDER as any) || 'mock',
      enabled: process.env.WHATSAPP_ENABLED === 'true',
      settings: {
        accountSid: process.env.TWILIO_ACCOUNT_SID,
        authToken: process.env.TWILIO_AUTH_TOKEN,
        fromNumber: process.env.TWILIO_WHATSAPP_FROM,
        accessToken: process.env.WHATSAPP_ACCESS_TOKEN,
        phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID,
        retryAttempts: parseInt(process.env.WHATSAPP_RETRY_ATTEMPTS || '3'),
        retryDelay: parseInt(process.env.WHATSAPP_RETRY_DELAY || '5000'),
      }
    };
  }

  private createProvider(): WhatsAppProvider {
    switch (this.config.provider) {
      case 'twilio':
        return new TwilioWhatsAppProvider(this.config.settings);
      case 'whatsapp-business':
        return new WhatsAppBusinessProvider(this.config.settings);
      default:
        return new MockWhatsAppProvider();
    }
  }

  /**
   * Queue a WhatsApp message for sending
   */
  async queueMessage(params: {
    to: string;
    message: string;
    mediaId?: string;
    templateId?: string;
    institutionId: string;
    relatedType?: 'purchase' | 'sale' | 'expense';
    relatedId?: string;
  }): Promise<{ success: boolean; messageId?: string; error?: string }> {
    try {
      if (!this.config.enabled) {
        return { success: false, error: 'WhatsApp integration is disabled' };
      }

      // Validate required fields
      if (!params.to || params.to.trim() === '') {
        return { success: false, error: 'Recipient phone number is required' };
      }

      if (!params.message || params.message.trim() === '') {
        return { success: false, error: 'Message content is required' };
      }

      if (!params.institutionId || params.institutionId.trim() === '') {
        return { success: false, error: 'Institution ID is required' };
      }

      const messageId = `wa_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const message: WhatsAppMessage = {
        id: messageId,
        to: params.to,
        message: params.message,
        mediaId: params.mediaId,
        templateId: params.templateId,
        status: 'pending',
        attempts: 0,
        createdAt: new Date().toISOString(),
        institutionId: params.institutionId,
        relatedType: params.relatedType,
        relatedId: params.relatedId,
      };

      // Store message in queue
      await this.storeMessage(message);

      // Attempt immediate send
      const result = await this.sendMessage(messageId);
      
      return { success: true, messageId, ...result };
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Failed to queue message' 
      };
    }
  }

  /**
   * Send a queued message
   */
  async sendMessage(messageId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const message = await this.getMessage(messageId);
      if (!message) {
        return { success: false, error: 'Message not found' };
      }

      if (message.status === 'sent' || message.status === 'delivered') {
        return { success: true };
      }

      // Update attempts
      message.attempts += 1;
      message.status = 'pending';
      await this.updateMessage(message);

      // Send via provider
      const result = await this.provider.sendMessage(message.to, message.message, message.mediaId);
      
      if (result.success) {
        message.status = 'sent';
        message.sentAt = new Date().toISOString();
        await this.updateMessage(message);

        // Log success
        await AuditService.logAction(
          'whatsapp_sent',
          'whatsapp_message',
          messageId,
          { to: message.to, provider: this.provider.name },
          message.institutionId
        );

        return { success: true };
      } else {
        message.status = message.attempts >= (this.config.settings.retryAttempts || 3) ? 'failed' : 'retry';
        message.errorMessage = result.error;
        await this.updateMessage(message);

        // Log failure
        await AuditService.logAction(
          'whatsapp_failed',
          'whatsapp_message',
          messageId,
          { to: message.to, error: result.error, attempts: message.attempts },
          message.institutionId
        );

        return { success: false, error: result.error };
      }
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Failed to send message' 
      };
    }
  }

  /**
   * Get delivery status for a message
   */
  async getDeliveryStatus(messageId: string): Promise<{ status: string; deliveredAt?: string }> {
    try {
      const message = await this.getMessage(messageId);
      if (!message) {
        return { status: 'unknown' };
      }

      if (message.status === 'sent') {
        // Check with provider for delivery status
        const providerStatus = await this.provider.getDeliveryStatus(messageId);
        
        if (providerStatus.status === 'delivered' && !message.deliveredAt) {
          message.status = 'delivered';
          message.deliveredAt = providerStatus.deliveredAt || new Date().toISOString();
          await this.updateMessage(message);
        }
        
        return providerStatus;
      }

      return { status: message.status, deliveredAt: message.deliveredAt };
    } catch (error) {
      return { status: 'unknown' };
    }
  }

  /**
   * Retry failed messages
   */
  async retryFailedMessages(institutionId: string): Promise<{ processed: number; succeeded: number; failed: number }> {
    const retryMessages = await this.getRetryMessages(institutionId);
    let succeeded = 0;
    let failed = 0;

    for (const message of retryMessages) {
      const result = await this.sendMessage(message.id);
      if (result.success) {
        succeeded++;
      } else {
        failed++;
      }
    }

    return { processed: retryMessages.length, succeeded, failed };
  }

  // Database operations
  private async storeMessage(message: WhatsAppMessage): Promise<void> {
    const stmt = this.db.prepare(`
      INSERT INTO whatsapp_messages (
        id, to_number, message, media_id, template_id, status, attempts,
        created_at, sent_at, delivered_at, error_message, institution_id,
        related_type, related_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      message.id, message.to, message.message, message.mediaId, message.templateId,
      message.status, message.attempts, message.createdAt, message.sentAt,
      message.deliveredAt, message.errorMessage, message.institutionId,
      message.relatedType, message.relatedId
    );
  }

  private async getMessage(messageId: string): Promise<WhatsAppMessage | null> {
    const stmt = this.db.prepare(`
      SELECT * FROM whatsapp_messages WHERE id = ?
    `);
    
    const row = stmt.get(messageId) as any;
    if (!row) return null;

    return {
      id: row.id,
      to: row.to_number,
      message: row.message,
      mediaId: row.media_id,
      templateId: row.template_id,
      status: row.status,
      attempts: row.attempts,
      createdAt: row.created_at,
      sentAt: row.sent_at,
      deliveredAt: row.delivered_at,
      errorMessage: row.error_message,
      institutionId: row.institution_id,
      relatedType: row.related_type,
      relatedId: row.related_id,
    };
  }

  private async updateMessage(message: WhatsAppMessage): Promise<void> {
    const stmt = this.db.prepare(`
      UPDATE whatsapp_messages 
      SET status = ?, attempts = ?, sent_at = ?, delivered_at = ?, error_message = ?
      WHERE id = ?
    `);

    stmt.run(
      message.status, message.attempts, message.sentAt, 
      message.deliveredAt, message.errorMessage, message.id
    );
  }

  private async getRetryMessages(institutionId: string): Promise<WhatsAppMessage[]> {
    const stmt = this.db.prepare(`
      SELECT * FROM whatsapp_messages 
      WHERE institution_id = ? AND status = 'retry' AND attempts < ?
      ORDER BY created_at ASC
    `);
    
    const rows = stmt.all(institutionId, this.config.settings.retryAttempts || 3) as any[];
    
    return rows.map(row => ({
      id: row.id,
      to: row.to_number,
      message: row.message,
      mediaId: row.media_id,
      templateId: row.template_id,
      status: row.status,
      attempts: row.attempts,
      createdAt: row.created_at,
      sentAt: row.sent_at,
      deliveredAt: row.delivered_at,
      errorMessage: row.error_message,
      institutionId: row.institution_id,
      relatedType: row.related_type,
      relatedId: row.related_id,
    }));
  }

  /**
   * Get message history for an institution
   */
  async getMessageHistory(institutionId: string, limit = 50): Promise<WhatsAppMessage[]> {
    const stmt = this.db.prepare(`
      SELECT * FROM whatsapp_messages 
      WHERE institution_id = ?
      ORDER BY created_at DESC
      LIMIT ?
    `);
    
    const rows = stmt.all(institutionId, limit) as any[];
    
    return rows.map(row => ({
      id: row.id,
      to: row.to_number,
      message: row.message,
      mediaId: row.media_id,
      templateId: row.template_id,
      status: row.status,
      attempts: row.attempts,
      createdAt: row.created_at,
      sentAt: row.sent_at,
      deliveredAt: row.delivered_at,
      errorMessage: row.error_message,
      institutionId: row.institution_id,
      relatedType: row.related_type,
      relatedId: row.related_id,
    }));
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<WhatsAppConfig>): void {
    this.config = { ...this.config, ...newConfig };
    this.provider = this.createProvider();
  }

  /**
   * Get current configuration (without sensitive data)
   */
  getConfig(): Omit<WhatsAppConfig, 'settings'> & { settings: Omit<WhatsAppConfig['settings'], 'authToken' | 'accessToken'> } {
    const { settings, ...config } = this.config;
    const { authToken, accessToken, ...safeSettings } = settings;
    
    return {
      ...config,
      settings: safeSettings
    };
  }
}