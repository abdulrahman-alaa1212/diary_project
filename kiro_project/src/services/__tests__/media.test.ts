// Mock dependencies first
jest.mock('@/lib/database')
jest.mock('fs')
jest.mock('path')
jest.mock('crypto')
jest.mock('sharp')

import MediaService from '../media'
import { dbService } from '@/lib/database'
import fs from 'fs'
import path from 'path'

const mockDbService = dbService as jest.Mocked<typeof dbService>
const mockFs = fs as jest.Mocked<typeof fs>
const mockPath = path as jest.Mocked<typeof path>

describe('MediaService', () => {
  let mediaService: MediaService
  const mockMediaDir = '/mock/media/dir'

  beforeEach(() => {
    jest.clearAllMocks()
    mediaService = MediaService.getInstance()
    
    // Mock path.join to return predictable paths
    mockPath.join.mockImplementation((...args) => args.join('/'))
    
    // Mock fs operations
    mockFs.existsSync.mockReturnValue(true)
    mockFs.mkdirSync.mockImplementation()
    mockFs.writeFileSync.mockImplementation()
    mockFs.readFileSync.mockReturnValue(Buffer.from('mock file content'))
    mockFs.unlinkSync.mockImplementation()
    mockFs.renameSync.mockImplementation()
    mockFs.readdirSync.mockReturnValue([])
    mockFs.statSync.mockReturnValue({ isDirectory: () => false } as any)
    
    // Mock database operations
    mockDbService.insert.mockImplementation()
    mockDbService.findById.mockReturnValue(null)
    mockDbService.delete.mockReturnValue(1)
    mockDbService.update.mockImplementation()
    mockDbService.executeQuery.mockReturnValue([])
    mockDbService.withTransaction.mockImplementation((callback) => callback())
  })

  describe('uploadFile', () => {
    it('should upload a file successfully', async () => {
      const mockBuffer = Buffer.from('test file content')
      const originalName = 'test.jpg'
      const mimeType = 'image/jpeg'
      const institutionId = 'inst-1'
      const actorId = 'user-1'

      // Mock crypto hash
      const crypto = require('crypto')
      crypto.createHash = jest.fn().mockReturnValue({
        update: jest.fn().mockReturnThis(),
        digest: jest.fn().mockReturnValue('mock-hash')
      })

      const result = await mediaService.uploadFile(
        mockBuffer,
        originalName,
        mimeType,
        institutionId,
        actorId
      )

      expect(result).toHaveProperty('id')
      expect(result).toHaveProperty('path')
      expect(result).toHaveProperty('hash', 'mock-hash')
      expect(result).toHaveProperty('url')
      expect(mockFs.writeFileSync).toHaveBeenCalled()
      expect(mockDbService.insert).toHaveBeenCalledWith('media', expect.any(Object))
    })

    it('should reject files that are too large', async () => {
      const largeBuffer = Buffer.alloc(15 * 1024 * 1024) // 15MB
      const originalName = 'large.jpg'
      const mimeType = 'image/jpeg'

      await expect(
        mediaService.uploadFile(largeBuffer, originalName, mimeType)
      ).rejects.toThrow('File size exceeds maximum allowed size')
    })

    it('should reject unsupported file types', async () => {
      const mockBuffer = Buffer.from('test content')
      const originalName = 'test.exe'
      const mimeType = 'application/x-executable'

      await expect(
        mediaService.uploadFile(mockBuffer, originalName, mimeType)
      ).rejects.toThrow('Unsupported file type')
    })
  })

  describe('getMediaFile', () => {
    it('should retrieve a media file by ID', () => {
      const mockMedia = {
        id: 'media-1',
        institution_id: 'inst-1',
        type: 'image',
        path: 'images/test.jpg',
        hash: 'mock-hash',
        original_name: 'test.jpg',
        size: 1024,
        mime_type: 'image/jpeg',
        created_at: '2024-01-01T00:00:00.000Z'
      }

      mockDbService.findById.mockReturnValue(mockMedia)

      const result = mediaService.getMediaFile('media-1')

      expect(result).toEqual({
        ...mockMedia,
        created_at: new Date(mockMedia.created_at)
      })
      expect(mockDbService.findById).toHaveBeenCalledWith('media', 'media-1')
    })

    it('should return null for non-existent media file', () => {
      mockDbService.findById.mockReturnValue(null)

      const result = mediaService.getMediaFile('non-existent')

      expect(result).toBeNull()
    })
  })

  describe('verifyFileIntegrity', () => {
    it('should verify file integrity successfully', () => {
      const mockMedia = {
        id: 'media-1',
        path: 'images/test.jpg',
        hash: 'correct-hash'
      }

      mockDbService.findById.mockReturnValue(mockMedia)
      mockFs.existsSync.mockReturnValue(true)

      // Mock crypto hash to return correct hash
      const crypto = require('crypto')
      crypto.createHash = jest.fn().mockReturnValue({
        update: jest.fn().mockReturnThis(),
        digest: jest.fn().mockReturnValue('correct-hash')
      })

      const result = mediaService.verifyFileIntegrity('media-1')

      expect(result).toBe(true)
    })

    it('should detect corrupted files', () => {
      const mockMedia = {
        id: 'media-1',
        path: 'images/test.jpg',
        hash: 'original-hash'
      }

      mockDbService.findById.mockReturnValue(mockMedia)
      mockFs.existsSync.mockReturnValue(true)

      // Mock crypto hash to return different hash
      const crypto = require('crypto')
      crypto.createHash = jest.fn().mockReturnValue({
        update: jest.fn().mockReturnThis(),
        digest: jest.fn().mockReturnValue('different-hash')
      })

      const result = mediaService.verifyFileIntegrity('media-1')

      expect(result).toBe(false)
    })
  })

  describe('deleteMediaFile', () => {
    it('should delete a media file successfully', async () => {
      const mockMedia = {
        id: 'media-1',
        institution_id: 'inst-1',
        type: 'image',
        path: 'images/test.jpg',
        original_name: 'test.jpg'
      }

      mockDbService.findById.mockReturnValue(mockMedia)
      mockDbService.delete.mockReturnValue(1)
      mockFs.existsSync.mockReturnValue(true)

      const result = await mediaService.deleteMediaFile('media-1', 'user-1')

      expect(result).toBe(true)
      expect(mockDbService.delete).toHaveBeenCalledWith('media', { id: 'media-1' })
      expect(mockFs.unlinkSync).toHaveBeenCalled()
    })

    it('should return false for non-existent media file', async () => {
      mockDbService.findById.mockReturnValue(null)

      const result = await mediaService.deleteMediaFile('non-existent')

      expect(result).toBe(false)
    })
  })

  describe('listMediaFiles', () => {
    it('should list media files for an institution', () => {
      const mockMediaFiles = [
        {
          id: 'media-1',
          institution_id: 'inst-1',
          type: 'image',
          created_at: '2024-01-01T00:00:00.000Z'
        },
        {
          id: 'media-2',
          institution_id: 'inst-1',
          type: 'pdf',
          created_at: '2024-01-02T00:00:00.000Z'
        }
      ]

      mockDbService.executeQuery.mockReturnValue(mockMediaFiles)

      const result = mediaService.listMediaFiles('inst-1')

      expect(result).toHaveLength(2)
      expect(result[0].created_at).toBeInstanceOf(Date)
      expect(mockDbService.executeQuery).toHaveBeenCalledWith(
        expect.stringContaining('SELECT * FROM media WHERE institution_id = ?'),
        ['inst-1']
      )
    })

    it('should filter by media type', () => {
      mockDbService.executeQuery.mockReturnValue([])

      mediaService.listMediaFiles('inst-1', 'image')

      expect(mockDbService.executeQuery).toHaveBeenCalledWith(
        expect.stringContaining('AND type = ?'),
        ['inst-1', 'image']
      )
    })
  })

  describe('searchMediaFiles', () => {
    it('should search media files by query', () => {
      const mockResults = [
        {
          id: 'media-1',
          original_name: 'test-image.jpg',
          created_at: '2024-01-01T00:00:00.000Z'
        }
      ]

      mockDbService.executeQuery.mockReturnValue(mockResults)

      const result = mediaService.searchMediaFiles('inst-1', 'test')

      expect(result).toHaveLength(1)
      expect(mockDbService.executeQuery).toHaveBeenCalledWith(
        expect.stringContaining('original_name LIKE ? OR path LIKE ?'),
        ['inst-1', '%test%', '%test%']
      )
    })
  })

  describe('batchUpload', () => {
    it('should upload multiple files successfully', async () => {
      const files = [
        {
          buffer: Buffer.from('file1'),
          originalName: 'file1.jpg',
          mimeType: 'image/jpeg'
        },
        {
          buffer: Buffer.from('file2'),
          originalName: 'file2.png',
          mimeType: 'image/png'
        }
      ]

      // Mock successful uploads
      const crypto = require('crypto')
      crypto.createHash = jest.fn().mockReturnValue({
        update: jest.fn().mockReturnThis(),
        digest: jest.fn().mockReturnValue('mock-hash')
      })

      const results = await mediaService.batchUpload(files, 'inst-1', 'user-1')

      expect(results).toHaveLength(2)
      expect(mockDbService.insert).toHaveBeenCalledTimes(2)
    })
  })

  describe('cleanupOrphanedFiles', () => {
    it('should cleanup orphaned files', async () => {
      // Mock database records
      mockDbService.executeQuery.mockReturnValue([
        { path: 'images/existing.jpg' }
      ])

      // Mock file system scan
      mockFs.readdirSync.mockReturnValue(['existing.jpg', 'orphaned.jpg'])
      mockFs.statSync.mockReturnValue({ isDirectory: () => false } as any)

      const result = await mediaService.cleanupOrphanedFiles()

      expect(result).toBeGreaterThanOrEqual(0)
    })
  })

  describe('getStorageStats', () => {
    it('should return storage statistics', () => {
      const mockStats = [
        { type: 'image', count: 5, total_size: 1024000 },
        { type: 'pdf', count: 3, total_size: 512000 }
      ]

      const mockInstitutionStats = [
        { institution_id: 'inst-1', count: 4, total_size: 800000 },
        { institution_id: 'inst-2', count: 4, total_size: 736000 }
      ]

      mockDbService.executeQuery
        .mockReturnValueOnce(mockStats)
        .mockReturnValueOnce(mockInstitutionStats)

      const result = mediaService.getStorageStats()

      expect(result).toEqual({
        totalFiles: 8,
        totalSize: 1536000,
        byType: {
          image: { count: 5, size: 1024000 },
          pdf: { count: 3, size: 512000 }
        },
        byInstitution: {
          'inst-1': { count: 4, size: 800000 },
          'inst-2': { count: 4, size: 736000 }
        }
      })
    })
  })
})