import { DatabaseService, DatabaseError } from '../database'
import { AuditService } from '@/services/audit'
import MediaService from '@/services/media'
import { generateId } from '../utils'

describe('Database Layer and Utilities', () => {
  let dbService: DatabaseService

  beforeAll(() => {
    dbService = DatabaseService.getInstance()
  })

  describe('DatabaseService', () => {
    test('should execute queries successfully', () => {
      const result = dbService.executeQuery('SELECT 1 as test')
      expect(result).toHaveLength(1)
      expect(result[0].test).toBe(1)
    })

    test('should handle transactions', () => {
      const testId = generateId()
      
      dbService.withTransaction(() => {
        dbService.insert('institutions', {
          id: testId,
          name: 'Test Institution',
          type: 'factory',
          metadata: '{}',
          created_at: new Date().toISOString()
        })
      })

      const institution = dbService.findById('institutions', testId)
      expect(institution).toBeDefined()
      expect(institution.name).toBe('Test Institution')
    })

    test('should handle prepared statements', () => {
      const statement = dbService.prepare('SELECT COUNT(*) as count FROM institutions')
      expect(statement).toBeDefined()
    })

    test('should provide database statistics', () => {
      const stats = dbService.getStats()
      expect(stats).toHaveProperty('pageCount')
      expect(stats).toHaveProperty('pageSize')
      expect(stats).toHaveProperty('databaseSize')
    })
  })

  describe('AuditService', () => {
    test('should log actions with immutable trail', async () => {
      const auditId = await AuditService.logAction(
        'TEST_ACTION',
        'test_object',
        'test-id',
        { test: 'data' },
        'institution-1',
        'user-1'
      )

      expect(auditId).toBeDefined()
      
      // Verify integrity
      const isValid = AuditService.verifyAuditIntegrity(auditId)
      expect(isValid).toBe(true)
    })

    test('should retrieve audit trail', () => {
      const trail = AuditService.getAuditTrail('test_object', 'test-id')
      expect(Array.isArray(trail)).toBe(true)
    })

    test('should validate data integrity', () => {
      const report = AuditService.validateDataIntegrity('institution-1')
      expect(report).toHaveProperty('valid')
      expect(report).toHaveProperty('issues')
      expect(report).toHaveProperty('warnings')
    })
  })

  describe('MediaService', () => {
    test('should handle file operations', async () => {
      const mediaService = MediaService.getInstance()
      const testBuffer = Buffer.from('test file content')
      
      const result = await mediaService.uploadFile(
        testBuffer,
        'test.txt',
        'text/plain',
        'institution-1',
        'user-1'
      )

      expect(result).toHaveProperty('id')
      expect(result).toHaveProperty('hash')
      expect(result).toHaveProperty('path')
    })

    test('should verify file integrity', async () => {
      const mediaService = MediaService.getInstance()
      const files = mediaService.listMediaFiles('institution-1')
      
      if (files.length > 0) {
        const isValid = mediaService.verifyFileIntegrity(files[0].id)
        expect(typeof isValid).toBe('boolean')
      }
    })

    test('should provide storage statistics', () => {
      const mediaService = MediaService.getInstance()
      const stats = mediaService.getStorageStats()
      
      expect(stats).toHaveProperty('totalFiles')
      expect(stats).toHaveProperty('totalSize')
      expect(stats).toHaveProperty('byType')
    })
  })

  describe('Error Handling', () => {
    test('should throw DatabaseError for invalid operations', () => {
      expect(() => {
        dbService.executeQuery('INVALID SQL QUERY')
      }).toThrow(DatabaseError)
    })

    test('should handle transaction rollbacks', () => {
      const initialCount = dbService.count('institutions')
      
      try {
        dbService.withTransaction(() => {
          dbService.insert('institutions', {
            id: generateId(),
            name: 'Test',
            type: 'factory',
            metadata: '{}',
            created_at: new Date().toISOString()
          })
          
          // Force an error
          throw new Error('Test error')
        })
      } catch (error) {
        // Transaction should be rolled back
        const finalCount = dbService.count('institutions')
        expect(finalCount).toBe(initialCount)
      }
    })
  })
})