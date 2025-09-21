import { NextRequest } from 'next/server'
import { POST, GET } from '../route'
import MediaService from '@/services/media'

// Mock the MediaService
jest.mock('@/services/media')

const mockMediaService = MediaService as jest.Mocked<typeof MediaService>

describe('/api/media', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    
    // Mock MediaService.getInstance()
    const mockInstance = {
      uploadFile: jest.fn(),
      uploadFileWithProcessing: jest.fn(),
      listMediaFiles: jest.fn(),
      searchMediaFiles: jest.fn(),
      getMediaFilesByDateRange: jest.fn()
    }
    
    mockMediaService.getInstance = jest.fn().mockReturnValue(mockInstance)
  })

  describe('POST /api/media', () => {
    it('should upload a file successfully', async () => {
      const mockFile = new File(['test content'], 'test.jpg', { type: 'image/jpeg' })
      const formData = new FormData()
      formData.append('file', mockFile)
      formData.append('institutionId', 'inst-1')
      formData.append('actorId', 'user-1')

      const request = new NextRequest('http://localhost:3000/api/media', {
        method: 'POST',
        body: formData
      })

      const mockUploadResult = {
        id: 'media-1',
        path: 'images/test.jpg',
        hash: 'mock-hash',
        url: '/api/media/media-1'
      }

      const mockInstance = mockMediaService.getInstance()
      mockInstance.uploadFile.mockResolvedValue(mockUploadResult)

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toEqual(mockUploadResult)
      expect(mockInstance.uploadFile).toHaveBeenCalledWith(
        expect.any(Buffer),
        'test.jpg',
        'image/jpeg',
        'inst-1',
        'user-1'
      )
    })

    it('should upload with image processing options', async () => {
      const mockFile = new File(['test content'], 'test.jpg', { type: 'image/jpeg' })
      const formData = new FormData()
      formData.append('file', mockFile)
      formData.append('institutionId', 'inst-1')
      formData.append('resize', '800x600')
      formData.append('quality', '85')
      formData.append('format', 'webp')

      const request = new NextRequest('http://localhost:3000/api/media', {
        method: 'POST',
        body: formData
      })

      const mockUploadResult = {
        id: 'media-1',
        path: 'images/test.webp',
        hash: 'mock-hash',
        url: '/api/media/media-1'
      }

      const mockInstance = mockMediaService.getInstance()
      mockInstance.uploadFileWithProcessing.mockResolvedValue(mockUploadResult)

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toEqual(mockUploadResult)
      expect(mockInstance.uploadFileWithProcessing).toHaveBeenCalledWith(
        expect.any(Buffer),
        'test.jpg',
        'image/jpeg',
        'inst-1',
        undefined,
        {
          resize: { width: 800, height: 600 },
          quality: 85,
          format: 'webp'
        }
      )
    })

    it('should return 400 for missing required fields', async () => {
      const formData = new FormData()
      // Missing file and institutionId

      const request = new NextRequest('http://localhost:3000/api/media', {
        method: 'POST',
        body: formData
      })

      const response = await POST(request)

      expect(response.status).toBe(400)
    })

    it('should handle upload errors', async () => {
      const mockFile = new File(['test content'], 'test.jpg', { type: 'image/jpeg' })
      const formData = new FormData()
      formData.append('file', mockFile)
      formData.append('institutionId', 'inst-1')

      const request = new NextRequest('http://localhost:3000/api/media', {
        method: 'POST',
        body: formData
      })

      const mockInstance = mockMediaService.getInstance()
      mockInstance.uploadFile.mockRejectedValue(new Error('Upload failed'))

      const response = await POST(request)

      expect(response.status).toBe(500)
    })
  })

  describe('GET /api/media', () => {
    it('should list media files for an institution', async () => {
      const request = new NextRequest('http://localhost:3000/api/media?institutionId=inst-1')

      const mockFiles = [
        {
          id: 'media-1',
          institution_id: 'inst-1',
          type: 'image',
          path: 'images/test.jpg',
          hash: 'hash1',
          original_name: 'test.jpg',
          size: 1024,
          mime_type: 'image/jpeg',
          created_at: new Date('2024-01-01')
        }
      ]

      const mockInstance = mockMediaService.getInstance()
      mockInstance.listMediaFiles.mockReturnValue(mockFiles)

      const response = await GET(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toEqual(mockFiles)
      expect(mockInstance.listMediaFiles).toHaveBeenCalledWith('inst-1', undefined)
    })

    it('should filter by media type', async () => {
      const request = new NextRequest('http://localhost:3000/api/media?institutionId=inst-1&type=image')

      const mockInstance = mockMediaService.getInstance()
      mockInstance.listMediaFiles.mockReturnValue([])

      await GET(request)

      expect(mockInstance.listMediaFiles).toHaveBeenCalledWith('inst-1', 'image')
    })

    it('should search media files', async () => {
      const request = new NextRequest('http://localhost:3000/api/media?institutionId=inst-1&search=test')

      const mockFiles = [
        {
          id: 'media-1',
          institution_id: 'inst-1',
          type: 'image',
          path: 'images/test.jpg',
          hash: 'hash1',
          original_name: 'test.jpg',
          size: 1024,
          mime_type: 'image/jpeg',
          created_at: new Date('2024-01-01')
        }
      ]

      const mockInstance = mockMediaService.getInstance()
      mockInstance.searchMediaFiles.mockReturnValue(mockFiles)

      const response = await GET(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toEqual(mockFiles)
      expect(mockInstance.searchMediaFiles).toHaveBeenCalledWith('inst-1', 'test', undefined)
    })

    it('should get media files by date range', async () => {
      const request = new NextRequest(
        'http://localhost:3000/api/media?institutionId=inst-1&startDate=2024-01-01&endDate=2024-01-31'
      )

      const mockFiles = []

      const mockInstance = mockMediaService.getInstance()
      mockInstance.getMediaFilesByDateRange.mockReturnValue(mockFiles)

      const response = await GET(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toEqual(mockFiles)
      expect(mockInstance.getMediaFilesByDateRange).toHaveBeenCalledWith(
        'inst-1',
        new Date('2024-01-01'),
        new Date('2024-01-31'),
        undefined
      )
    })

    it('should return 400 for missing institutionId', async () => {
      const request = new NextRequest('http://localhost:3000/api/media')

      const response = await GET(request)

      expect(response.status).toBe(400)
    })
  })
})