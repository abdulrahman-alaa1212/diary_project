/**
 * Message Queue Service
 * Handles reliable message delivery with retry logic and job processing
 */

import { Database } from '../lib/database';
import { AuditService } from './audit';

export interface QueueJob {
  id: string;
  type: 'whatsapp_send' | 'whatsapp_retry' | 'whatsapp_status_check';
  payload: any;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'retry';
  attempts: number;
  maxAttempts: number;
  nextRunAt: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  errorMessage?: string;
  institutionId: string;
}

export interface QueueConfig {
  maxAttempts: number;
  retryDelay: number; // milliseconds
  batchSize: number;
  processingTimeout: number; // milliseconds
}

export class MessageQueueService {
  private db: Database;
  private auditService: AuditService;
  private config: QueueConfig;
  private isProcessing = false;
  private processingInterval?: NodeJS.Timeout;

  constructor(db: Database, auditService: AuditService, config?: Partial<QueueConfig>) {
    this.db = db;
    this.auditService = auditService;
    this.config = {
      maxAttempts: 3,
      retryDelay: 5000, // 5 seconds
      batchSize: 10,
      processingTimeout: 30000, // 30 seconds
      ...config
    };
  }

  /**
   * Add a job to the queue
   */
  async addJob(params: {
    type: QueueJob['type'];
    payload: any;
    institutionId: string;
    maxAttempts?: number;
    delayMs?: number;
  }): Promise<string> {
    const jobId = `job_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const now = new Date();
    const nextRunAt = new Date(now.getTime() + (params.delayMs || 0));

    const job: QueueJob = {
      id: jobId,
      type: params.type,
      payload: params.payload,
      status: 'pending',
      attempts: 0,
      maxAttempts: params.maxAttempts || this.config.maxAttempts,
      nextRunAt: nextRunAt.toISOString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      institutionId: params.institutionId,
    };

    await this.storeJob(job);

    // Log job creation
    await this.auditService.log({
      action: 'job_queued',
      entityType: 'queue_job',
      entityId: jobId,
      details: { type: job.type, payload: job.payload },
      institutionId: params.institutionId,
    });

    return jobId;
  }

  /**
   * Process pending jobs
   */
  async processJobs(): Promise<{ processed: number; succeeded: number; failed: number }> {
    if (this.isProcessing) {
      return { processed: 0, succeeded: 0, failed: 0 };
    }

    this.isProcessing = true;
    let processed = 0;
    let succeeded = 0;
    let failed = 0;

    try {
      const jobs = await this.getPendingJobs();
      
      for (const job of jobs) {
        try {
          await this.processJob(job);
          processed++;
          
          if (job.status === 'completed') {
            succeeded++;
          } else if (job.status === 'failed') {
            failed++;
          }
        } catch (error) {
          console.error(`Error processing job ${job.id}:`, error);
          failed++;
        }
      }
    } finally {
      this.isProcessing = false;
    }

    return { processed, succeeded, failed };
  }

  /**
   * Process a single job
   */
  private async processJob(job: QueueJob): Promise<void> {
    // Mark job as processing
    job.status = 'processing';
    job.attempts += 1;
    job.updatedAt = new Date().toISOString();
    await this.updateJob(job);

    try {
      const result = await this.executeJob(job);
      
      if (result.success) {
        job.status = 'completed';
        job.completedAt = new Date().toISOString();
        job.errorMessage = undefined;
      } else {
        if (job.attempts >= job.maxAttempts) {
          job.status = 'failed';
          job.errorMessage = result.error;
        } else {
          job.status = 'retry';
          job.errorMessage = result.error;
          // Calculate exponential backoff
          const delay = this.config.retryDelay * Math.pow(2, job.attempts - 1);
          job.nextRunAt = new Date(Date.now() + delay).toISOString();
        }
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      if (job.attempts >= job.maxAttempts) {
        job.status = 'failed';
        job.errorMessage = errorMessage;
      } else {
        job.status = 'retry';
        job.errorMessage = errorMessage;
        const delay = this.config.retryDelay * Math.pow(2, job.attempts - 1);
        job.nextRunAt = new Date(Date.now() + delay).toISOString();
      }
    }

    job.updatedAt = new Date().toISOString();
    await this.updateJob(job);

    // Log job completion
    await this.auditService.log({
      action: job.status === 'completed' ? 'job_completed' : 'job_failed',
      entityType: 'queue_job',
      entityId: job.id,
      details: { 
        type: job.type, 
        attempts: job.attempts, 
        status: job.status,
        error: job.errorMessage 
      },
      institutionId: job.institutionId,
    });
  }

  /**
   * Execute a job based on its type
   */
  private async executeJob(job: QueueJob): Promise<{ success: boolean; error?: string }> {
    switch (job.type) {
      case 'whatsapp_send':
        return await this.executeWhatsAppSend(job);
      case 'whatsapp_retry':
        return await this.executeWhatsAppRetry(job);
      case 'whatsapp_status_check':
        return await this.executeWhatsAppStatusCheck(job);
      default:
        return { success: false, error: `Unknown job type: ${job.type}` };
    }
  }

  /**
   * Execute WhatsApp send job
   */
  private async executeWhatsAppSend(job: QueueJob): Promise<{ success: boolean; error?: string }> {
    try {
      const { messageId } = job.payload;
      
      // Import WhatsAppService dynamically to avoid circular dependencies
      const { WhatsAppService } = await import('./whatsapp');
      const whatsappService = new WhatsAppService(this.db, this.auditService);
      
      const result = await whatsappService.sendMessage(messageId);
      return result;
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Failed to execute WhatsApp send job' 
      };
    }
  }

  /**
   * Execute WhatsApp retry job
   */
  private async executeWhatsAppRetry(job: QueueJob): Promise<{ success: boolean; error?: string }> {
    try {
      const { institutionId } = job.payload;
      
      const { WhatsAppService } = await import('./whatsapp');
      const whatsappService = new WhatsAppService(this.db, this.auditService);
      
      const result = await whatsappService.retryFailedMessages(institutionId);
      return { success: true };
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Failed to execute WhatsApp retry job' 
      };
    }
  }

  /**
   * Execute WhatsApp status check job
   */
  private async executeWhatsAppStatusCheck(job: QueueJob): Promise<{ success: boolean; error?: string }> {
    try {
      const { messageId } = job.payload;
      
      const { WhatsAppService } = await import('./whatsapp');
      const whatsappService = new WhatsAppService(this.db, this.auditService);
      
      await whatsappService.getDeliveryStatus(messageId);
      return { success: true };
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Failed to execute WhatsApp status check job' 
      };
    }
  }

  /**
   * Start automatic job processing
   */
  startProcessing(intervalMs = 10000): void {
    if (this.processingInterval) {
      return; // Already started
    }

    this.processingInterval = setInterval(async () => {
      try {
        await this.processJobs();
      } catch (error) {
        console.error('Error in job processing interval:', error);
      }
    }, intervalMs);

    console.log(`Message queue processing started with ${intervalMs}ms interval`);
  }

  /**
   * Stop automatic job processing
   */
  stopProcessing(): void {
    if (this.processingInterval) {
      clearInterval(this.processingInterval);
      this.processingInterval = undefined;
      console.log('Message queue processing stopped');
    }
  }

  /**
   * Get job status
   */
  async getJob(jobId: string): Promise<QueueJob | null> {
    const stmt = this.db.prepare(`
      SELECT * FROM queue_jobs WHERE id = ?
    `);
    
    const row = stmt.get(jobId) as any;
    if (!row) return null;

    return this.mapRowToJob(row);
  }

  /**
   * Get jobs by status
   */
  async getJobsByStatus(status: QueueJob['status'], institutionId?: string, limit = 50): Promise<QueueJob[]> {
    let query = `
      SELECT * FROM queue_jobs 
      WHERE status = ?
    `;
    const params: any[] = [status];

    if (institutionId) {
      query += ` AND institution_id = ?`;
      params.push(institutionId);
    }

    query += ` ORDER BY created_at DESC LIMIT ?`;
    params.push(limit);

    const stmt = this.db.prepare(query);
    const rows = stmt.all(...params) as any[];
    
    return rows.map(row => this.mapRowToJob(row));
  }

  /**
   * Get pending jobs ready for processing
   */
  private async getPendingJobs(): Promise<QueueJob[]> {
    const stmt = this.db.prepare(`
      SELECT * FROM queue_jobs 
      WHERE (status = 'pending' OR status = 'retry') 
        AND next_run_at <= datetime('now')
      ORDER BY next_run_at ASC
      LIMIT ?
    `);
    
    const rows = stmt.all(this.config.batchSize) as any[];
    return rows.map(row => this.mapRowToJob(row));
  }

  /**
   * Clean up old completed jobs
   */
  async cleanupJobs(olderThanDays = 7): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

    const stmt = this.db.prepare(`
      DELETE FROM queue_jobs 
      WHERE status IN ('completed', 'failed') 
        AND updated_at < ?
    `);
    
    const result = stmt.run(cutoffDate.toISOString());
    return result.changes || 0;
  }

  /**
   * Get queue statistics
   */
  async getQueueStats(institutionId?: string): Promise<{
    pending: number;
    processing: number;
    completed: number;
    failed: number;
    retry: number;
    total: number;
  }> {
    let query = `
      SELECT 
        status,
        COUNT(*) as count
      FROM queue_jobs
    `;
    const params: any[] = [];

    if (institutionId) {
      query += ` WHERE institution_id = ?`;
      params.push(institutionId);
    }

    query += ` GROUP BY status`;

    const stmt = this.db.prepare(query);
    const rows = stmt.all(...params) as any[];
    
    const stats = {
      pending: 0,
      processing: 0,
      completed: 0,
      failed: 0,
      retry: 0,
      total: 0,
    };

    for (const row of rows) {
      stats[row.status as keyof typeof stats] = row.count;
      stats.total += row.count;
    }

    return stats;
  }

  // Database operations
  private async storeJob(job: QueueJob): Promise<void> {
    const stmt = this.db.prepare(`
      INSERT INTO queue_jobs (
        id, type, payload, status, attempts, max_attempts, next_run_at,
        created_at, updated_at, completed_at, error_message, institution_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      job.id, job.type, JSON.stringify(job.payload), job.status, job.attempts,
      job.maxAttempts, job.nextRunAt, job.createdAt, job.updatedAt,
      job.completedAt, job.errorMessage, job.institutionId
    );
  }

  private async updateJob(job: QueueJob): Promise<void> {
    const stmt = this.db.prepare(`
      UPDATE queue_jobs 
      SET status = ?, attempts = ?, next_run_at = ?, updated_at = ?, 
          completed_at = ?, error_message = ?
      WHERE id = ?
    `);

    stmt.run(
      job.status, job.attempts, job.nextRunAt, job.updatedAt,
      job.completedAt, job.errorMessage, job.id
    );
  }

  private mapRowToJob(row: any): QueueJob {
    return {
      id: row.id,
      type: row.type,
      payload: JSON.parse(row.payload || '{}'),
      status: row.status,
      attempts: row.attempts,
      maxAttempts: row.max_attempts,
      nextRunAt: row.next_run_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      completedAt: row.completed_at,
      errorMessage: row.error_message,
      institutionId: row.institution_id,
    };
  }
}