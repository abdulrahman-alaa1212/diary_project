/**
 * Message Queue Service Tests
 */

import { Database } from '../../lib/database';
import { AuditService } from '../audit';
import { MessageQueueService, QueueJob } from '../message-queue';
import fs from 'fs';
import path from 'path';

// Test database path
const TEST_DB_PATH = path.join(__dirname, 'test_queue.db');

describe('MessageQueueService', () => {
  let db: Database;
  let auditService: AuditService;
  let queueService: MessageQueueService;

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
      CREATE TABLE queue_jobs (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL CHECK (type IN ('whatsapp_send', 'whatsapp_retry', 'whatsapp_status_check')),
        payload TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'retry')),
        attempts INTEGER DEFAULT 0,
        max_attempts INTEGER DEFAULT 3,
        next_run_at DATETIME NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        completed_at DATETIME,
        error_message TEXT,
        institution_id TEXT NOT NULL,
        FOREIGN KEY (institution_id) REFERENCES institutions(id)
      )
    `);

    db.exec(`
      CREATE TABLE whatsapp_messages (
        id TEXT PRIMARY KEY,
        to_number TEXT NOT NULL,
        message TEXT NOT NULL,
        status TEXT NOT NULL,
        attempts INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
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

    // Insert test institution
    db.prepare('INSERT INTO institutions (id, name) VALUES (?, ?)').run('test-inst', 'Test Institution');

    // Initialize services
    auditService = new AuditService(db);
    queueService = new MessageQueueService(db, auditService);
  });

  afterEach(() => {
    queueService.stopProcessing();
    db.close();
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH);
    }
  });

  describe('Job Management', () => {
    test('should add job to queue', async () => {
      const jobId = await queueService.addJob({
        type: 'whatsapp_send',
        payload: { messageId: 'test-message' },
        institutionId: 'test-inst',
      });

      expect(jobId).toBeDefined();
      expect(jobId).toMatch(/^job_/);

      // Verify job was stored
      const job = await queueService.getJob(jobId);
      expect(job).toBeDefined();
      expect(job!.type).toBe('whatsapp_send');
      expect(job!.payload.messageId).toBe('test-message');
      expect(job!.status).toBe('pending');
      expect(job!.institutionId).toBe('test-inst');
    });

    test('should add job with delay', async () => {
      const delayMs = 5000;
      const beforeTime = new Date();
      
      const jobId = await queueService.addJob({
        type: 'whatsapp_send',
        payload: { messageId: 'test-message' },
        institutionId: 'test-inst',
        delayMs,
      });

      const job = await queueService.getJob(jobId);
      const nextRunAt = new Date(job!.nextRunAt);
      const expectedTime = new Date(beforeTime.getTime() + delayMs);
      
      expect(nextRunAt.getTime()).toBeGreaterThanOrEqual(expectedTime.getTime() - 1000);
      expect(nextRunAt.getTime()).toBeLessThanOrEqual(expectedTime.getTime() + 1000);
    });

    test('should get job by ID', async () => {
      const jobId = await queueService.addJob({
        type: 'whatsapp_retry',
        payload: { institutionId: 'test-inst' },
        institutionId: 'test-inst',
        maxAttempts: 5,
      });

      const job = await queueService.getJob(jobId);
      expect(job).toBeDefined();
      expect(job!.id).toBe(jobId);
      expect(job!.type).toBe('whatsapp_retry');
      expect(job!.maxAttempts).toBe(5);
    });

    test('should return null for non-existent job', async () => {
      const job = await queueService.getJob('non-existent');
      expect(job).toBeNull();
    });
  });

  describe('Job Processing', () => {
    test('should process pending jobs', async () => {
      // Add a test WhatsApp message for the job to process
      db.prepare(`
        INSERT INTO whatsapp_messages (id, to_number, message, status, institution_id)
        VALUES (?, ?, ?, ?, ?)
      `).run('test-message', '+1234567890', 'Test message', 'pending', 'test-inst');

      // Add a job
      await queueService.addJob({
        type: 'whatsapp_send',
        payload: { messageId: 'test-message' },
        institutionId: 'test-inst',
      });

      // Process jobs
      const result = await queueService.processJobs();
      expect(result.processed).toBe(1);
    });

    test('should handle job processing errors', async () => {
      // Add a job with invalid payload
      const jobId = await queueService.addJob({
        type: 'whatsapp_send',
        payload: { messageId: 'non-existent-message' },
        institutionId: 'test-inst',
      });

      // Process jobs
      const result = await queueService.processJobs();
      expect(result.processed).toBe(1);
      expect(result.failed).toBe(1);

      // Check job status
      const job = await queueService.getJob(jobId);
      expect(job!.status).toBe('retry');
      expect(job!.attempts).toBe(1);
      expect(job!.errorMessage).toBeDefined();
    });

    test('should mark job as failed after max attempts', async () => {
      // Add a job with max attempts of 1
      const jobId = await queueService.addJob({
        type: 'whatsapp_send',
        payload: { messageId: 'non-existent-message' },
        institutionId: 'test-inst',
        maxAttempts: 1,
      });

      // Process jobs
      await queueService.processJobs();

      // Check job status
      const job = await queueService.getJob(jobId);
      expect(job!.status).toBe('failed');
      expect(job!.attempts).toBe(1);
    });

    test('should not process jobs that are not ready', async () => {
      // Add a job with future run time
      await queueService.addJob({
        type: 'whatsapp_send',
        payload: { messageId: 'test-message' },
        institutionId: 'test-inst',
        delayMs: 60000, // 1 minute in future
      });

      // Process jobs
      const result = await queueService.processJobs();
      expect(result.processed).toBe(0);
    });

    test('should prevent concurrent processing', async () => {
      // Add multiple jobs
      for (let i = 0; i < 3; i++) {
        await queueService.addJob({
          type: 'whatsapp_send',
          payload: { messageId: `test-message-${i}` },
          institutionId: 'test-inst',
        });
      }

      // Start processing concurrently
      const promise1 = queueService.processJobs();
      const promise2 = queueService.processJobs();

      const [result1, result2] = await Promise.all([promise1, promise2]);

      // Only one should have processed jobs
      expect(result1.processed + result2.processed).toBeLessThanOrEqual(3);
      expect(Math.max(result1.processed, result2.processed)).toBeGreaterThan(0);
    });
  });

  describe('Job Queries', () => {
    test('should get jobs by status', async () => {
      // Add jobs with different statuses
      const jobId1 = await queueService.addJob({
        type: 'whatsapp_send',
        payload: { messageId: 'test-1' },
        institutionId: 'test-inst',
      });

      const jobId2 = await queueService.addJob({
        type: 'whatsapp_retry',
        payload: { institutionId: 'test-inst' },
        institutionId: 'test-inst',
      });

      // Manually update one job status
      db.prepare('UPDATE queue_jobs SET status = ? WHERE id = ?').run('completed', jobId2);

      // Get pending jobs
      const pendingJobs = await queueService.getJobsByStatus('pending', 'test-inst');
      expect(pendingJobs).toHaveLength(1);
      expect(pendingJobs[0].id).toBe(jobId1);

      // Get completed jobs
      const completedJobs = await queueService.getJobsByStatus('completed', 'test-inst');
      expect(completedJobs).toHaveLength(1);
      expect(completedJobs[0].id).toBe(jobId2);
    });

    test('should get jobs by status without institution filter', async () => {
      // Add jobs for different institutions
      await queueService.addJob({
        type: 'whatsapp_send',
        payload: { messageId: 'test-1' },
        institutionId: 'test-inst',
      });

      // Insert another institution
      db.prepare('INSERT INTO institutions (id, name) VALUES (?, ?)').run('test-inst-2', 'Test Institution 2');

      await queueService.addJob({
        type: 'whatsapp_send',
        payload: { messageId: 'test-2' },
        institutionId: 'test-inst-2',
      });

      // Get all pending jobs
      const pendingJobs = await queueService.getJobsByStatus('pending');
      expect(pendingJobs).toHaveLength(2);
    });
  });

  describe('Queue Statistics', () => {
    test('should get queue statistics', async () => {
      // Add jobs with different statuses
      await queueService.addJob({
        type: 'whatsapp_send',
        payload: { messageId: 'test-1' },
        institutionId: 'test-inst',
      });

      const jobId2 = await queueService.addJob({
        type: 'whatsapp_send',
        payload: { messageId: 'test-2' },
        institutionId: 'test-inst',
      });

      const jobId3 = await queueService.addJob({
        type: 'whatsapp_retry',
        payload: { institutionId: 'test-inst' },
        institutionId: 'test-inst',
      });

      // Manually update job statuses
      db.prepare('UPDATE queue_jobs SET status = ? WHERE id = ?').run('completed', jobId2);
      db.prepare('UPDATE queue_jobs SET status = ? WHERE id = ?').run('failed', jobId3);

      // Get statistics
      const stats = await queueService.getQueueStats('test-inst');
      expect(stats.total).toBe(3);
      expect(stats.pending).toBe(1);
      expect(stats.completed).toBe(1);
      expect(stats.failed).toBe(1);
      expect(stats.processing).toBe(0);
      expect(stats.retry).toBe(0);
    });

    test('should get global queue statistics', async () => {
      // Insert another institution
      db.prepare('INSERT INTO institutions (id, name) VALUES (?, ?)').run('test-inst-2', 'Test Institution 2');

      // Add jobs for different institutions
      await queueService.addJob({
        type: 'whatsapp_send',
        payload: { messageId: 'test-1' },
        institutionId: 'test-inst',
      });

      await queueService.addJob({
        type: 'whatsapp_send',
        payload: { messageId: 'test-2' },
        institutionId: 'test-inst-2',
      });

      // Get global statistics
      const stats = await queueService.getQueueStats();
      expect(stats.total).toBe(2);
      expect(stats.pending).toBe(2);
    });
  });

  describe('Job Cleanup', () => {
    test('should cleanup old completed jobs', async () => {
      // Add jobs
      const jobId1 = await queueService.addJob({
        type: 'whatsapp_send',
        payload: { messageId: 'test-1' },
        institutionId: 'test-inst',
      });

      const jobId2 = await queueService.addJob({
        type: 'whatsapp_send',
        payload: { messageId: 'test-2' },
        institutionId: 'test-inst',
      });

      // Mark jobs as completed and set old dates
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 10); // 10 days ago

      db.prepare(`
        UPDATE queue_jobs 
        SET status = ?, updated_at = ?, completed_at = ?
        WHERE id = ?
      `).run('completed', oldDate.toISOString(), oldDate.toISOString(), jobId1);

      db.prepare(`
        UPDATE queue_jobs 
        SET status = ?, updated_at = ?
        WHERE id = ?
      `).run('failed', oldDate.toISOString(), jobId2);

      // Cleanup jobs older than 7 days
      const cleanedCount = await queueService.cleanupJobs(7);
      expect(cleanedCount).toBe(2);

      // Verify jobs were deleted
      const job1 = await queueService.getJob(jobId1);
      const job2 = await queueService.getJob(jobId2);
      expect(job1).toBeNull();
      expect(job2).toBeNull();
    });

    test('should not cleanup recent jobs', async () => {
      // Add a recent completed job
      const jobId = await queueService.addJob({
        type: 'whatsapp_send',
        payload: { messageId: 'test-1' },
        institutionId: 'test-inst',
      });

      // Mark as completed
      db.prepare('UPDATE queue_jobs SET status = ? WHERE id = ?').run('completed', jobId);

      // Cleanup jobs older than 7 days
      const cleanedCount = await queueService.cleanupJobs(7);
      expect(cleanedCount).toBe(0);

      // Verify job still exists
      const job = await queueService.getJob(jobId);
      expect(job).toBeDefined();
    });
  });

  describe('Automatic Processing', () => {
    test('should start and stop automatic processing', (done) => {
      // Start processing with short interval
      queueService.startProcessing(100);

      // Add a job
      queueService.addJob({
        type: 'whatsapp_send',
        payload: { messageId: 'test-message' },
        institutionId: 'test-inst',
      });

      // Stop processing after a short delay
      setTimeout(() => {
        queueService.stopProcessing();
        done();
      }, 200);
    });

    test('should not start processing twice', () => {
      queueService.startProcessing(1000);
      queueService.startProcessing(1000); // Should not start again

      queueService.stopProcessing();
    });
  });

  describe('Audit Logging', () => {
    test('should log job creation', async () => {
      await queueService.addJob({
        type: 'whatsapp_send',
        payload: { messageId: 'test-message' },
        institutionId: 'test-inst',
      });

      // Check audit logs
      const logs = db.prepare('SELECT * FROM audit_logs WHERE action = ?').all('job_queued');
      expect(logs).toHaveLength(1);
      expect(logs[0].entity_type).toBe('queue_job');
      expect(logs[0].institution_id).toBe('test-inst');
    });
  });
});