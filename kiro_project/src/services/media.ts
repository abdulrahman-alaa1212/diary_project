import { dbService, DatabaseError } from '@/lib/database'
import { generateId, sanitizeFilename } from '@/lib/utils'
import { AuditService } from './audit'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import sharp from 'sharp'

export interface MediaFile {
  id: string
  institution_id?: string
  type: 'image' | 'pdf' | 'document'
  path: string
  hash: string
  original_name: string
  size: number
  mime_type: string
  created_at: Date
}

export interface UploadResult {
  id: string
  path: string
  hash: string
  url: string
}

export interface ImageProcessingOptions {
  resize?: {
    width?: number
    height?: number
    fit?: 'cover' | 'contain' | 'fill' | 'inside' | 'outside'
  }
  quality?: number
  format?: 'jpeg' | 'png' | 'webp'
  thumbnail?: boolean
}

export interface DocumentMetadata {
  pages?: number
  author?: string
  title?: string
  subject?: string
  creator?: string
  producer?: string
  creationDate?: Date
  modificationDate?: Date
}

export class MediaService {
  private static instance: MediaService
  private readonly MEDIA_DIR = path.join(process.cwd(), 'data', 'media')
  private readonly MAX_FILE_SIZE = 10 * 1024 * 1024 // 10MB
  private readonly ALLOWED_TYPES = {
    image: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
    pdf: ['application/pdf'],
    document: ['application/pdf', 'text/plain', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
  }

  private constructor() {
    this.ensureMediaDirectory()
  }

  public static getInstance(): MediaService {
    if (!MediaService.instance) {
      MediaService.instance = new MediaService()
    }
    return MediaService.instance
  }

  // Ensure media directory exists
  private ensureMediaDirectory(): void {
    if (!fs.existsSync(this.MEDIA_DIR)) {
      fs.mkdirSync(this.MEDIA_DIR, { recursive: true })
    }

    // Create subdirectories for organization
    const subdirs = ['images', 'documents', 'receipts', 'temp']
    for (const subdir of subdirs) {
      const dirPath = path.join(this.MEDIA_DIR, subdir)
      if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true })
      }
    }
  }

  // Calculate file hash for verification
  private calculateFileHash(filePath: string): string {
    const fileBuffer = fs.readFileSync(filePath)
    return crypto.createHash('sha256').update(fileBuffer).digest('hex')
  }

  // Validate file type and size
  private validateFile(filePath: string, mimeType: string, size: number): void {
    if (size > this.MAX_FILE_SIZE) {
      throw new Error(`File size exceeds maximum allowed size of ${this.MAX_FILE_SIZE / 1024 / 1024}MB`)
    }

    const fileType = this.getFileTypeFromMime(mimeType)
    if (!fileType) {
      throw new Error(`Unsupported file type: ${mimeType}`)
    }

    if (!this.ALLOWED_TYPES[fileType].includes(mimeType)) {
      throw new Error(`File type ${mimeType} not allowed for category ${fileType}`)
    }
  }

  // Get file type from MIME type
  private getFileTypeFromMime(mimeType: string): 'image' | 'pdf' | 'document' | null {
    if (this.ALLOWED_TYPES.image.includes(mimeType)) return 'image'
    if (this.ALLOWED_TYPES.pdf.includes(mimeType)) return 'pdf'
    if (this.ALLOWED_TYPES.document.includes(mimeType)) return 'document'
    return null
  }

  // Generate organized file path
  private generateFilePath(originalName: string, type: 'image' | 'pdf' | 'document', institutionId?: string): string {
    const sanitizedName = sanitizeFilename(originalName)
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const filename = `${timestamp}_${sanitizedName}`
    
    let subdir = 'documents'
    if (type === 'image') subdir = 'images'
    if (type === 'pdf') subdir = 'documents'
    
    if (institutionId) {
      subdir = path.join(subdir, institutionId)
      const institutionDir = path.join(this.MEDIA_DIR, subdir)
      if (!fs.existsSync(institutionDir)) {
        fs.mkdirSync(institutionDir, { recursive: true })
      }
    }
    
    return path.join(subdir, filename)
  }

  // Upload and store file
  public async uploadFile(
    fileBuffer: Buffer,
    originalName: string,
    mimeType: string,
    institutionId?: string,
    actorId?: string
  ): Promise<UploadResult> {
    try {
      // Validate file
      this.validateFile('', mimeType, fileBuffer.length)
      
      const fileType = this.getFileTypeFromMime(mimeType)!
      const relativePath = this.generateFilePath(originalName, fileType, institutionId)
      const fullPath = path.join(this.MEDIA_DIR, relativePath)
      
      // Ensure directory exists
      const dir = path.dirname(fullPath)
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true })
      }
      
      // Write file
      fs.writeFileSync(fullPath, fileBuffer)
      
      // Calculate hash
      const hash = this.calculateFileHash(fullPath)
      
      // Store in database
      const mediaId = generateId()
      const mediaData = {
        id: mediaId,
        institution_id: institutionId,
        type: fileType,
        path: relativePath,
        hash,
        original_name: originalName,
        size: fileBuffer.length,
        mime_type: mimeType,
        created_at: new Date().toISOString()
      }
      
      dbService.withTransaction(() => {
        dbService.insert('media', mediaData)
        
        // Log audit trail
        AuditService.logAction(
          'UPLOAD_MEDIA',
          'media',
          mediaId,
          {
            original_name: originalName,
            type: fileType,
            size: fileBuffer.length,
            hash
          },
          institutionId,
          actorId
        )
      })
      
      return {
        id: mediaId,
        path: relativePath,
        hash,
        url: `/api/media/${mediaId}`
      }
    } catch (error) {
      throw new DatabaseError('MEDIA_UPLOAD_FAILED', `Failed to upload file: ${error}`, {
        originalName,
        mimeType,
        size: fileBuffer.length
      })
    }
  }

  // Get media file by ID
  public getMediaFile(id: string): MediaFile | null {
    try {
      const media = dbService.findById('media', id)
      if (!media) return null
      
      return {
        ...media,
        created_at: new Date(media.created_at)
      }
    } catch (error) {
      throw new DatabaseError('MEDIA_RETRIEVAL_FAILED', `Failed to retrieve media: ${error}`, { id })
    }
  }

  // Get file buffer for serving
  public getFileBuffer(id: string): Buffer | null {
    try {
      const media = this.getMediaFile(id)
      if (!media) return null
      
      const fullPath = path.join(this.MEDIA_DIR, media.path)
      if (!fs.existsSync(fullPath)) {
        throw new Error('File not found on disk')
      }
      
      return fs.readFileSync(fullPath)
    } catch (error) {
      throw new DatabaseError('FILE_READ_FAILED', `Failed to read file: ${error}`, { id })
    }
  }

  // Verify file integrity
  public verifyFileIntegrity(id: string): boolean {
    try {
      const media = this.getMediaFile(id)
      if (!media) return false
      
      const fullPath = path.join(this.MEDIA_DIR, media.path)
      if (!fs.existsSync(fullPath)) return false
      
      const currentHash = this.calculateFileHash(fullPath)
      return currentHash === media.hash
    } catch (error) {
      return false
    }
  }

  // Delete media file
  public async deleteMediaFile(id: string, actorId?: string): Promise<boolean> {
    try {
      const media = this.getMediaFile(id)
      if (!media) return false
      
      return dbService.withTransaction(() => {
        // Delete from database
        const deleted = dbService.delete('media', { id })
        
        if (deleted > 0) {
          // Delete physical file
          const fullPath = path.join(this.MEDIA_DIR, media.path)
          if (fs.existsSync(fullPath)) {
            fs.unlinkSync(fullPath)
          }
          
          // Log audit trail
          AuditService.logAction(
            'DELETE_MEDIA',
            'media',
            id,
            {
              original_name: media.original_name,
              type: media.type,
              path: media.path
            },
            media.institution_id,
            actorId
          )
          
          return true
        }
        
        return false
      })
    } catch (error) {
      throw new DatabaseError('MEDIA_DELETE_FAILED', `Failed to delete media: ${error}`, { id })
    }
  }

  // List media files for institution
  public listMediaFiles(institutionId: string, type?: 'image' | 'pdf' | 'document'): MediaFile[] {
    try {
      let query = 'SELECT * FROM media WHERE institution_id = ?'
      const params: any[] = [institutionId]
      
      if (type) {
        query += ' AND type = ?'
        params.push(type)
      }
      
      query += ' ORDER BY created_at DESC'
      
      const results = dbService.executeQuery(query, params)
      return results.map(media => ({
        ...media,
        created_at: new Date(media.created_at)
      }))
    } catch (error) {
      throw new DatabaseError('MEDIA_LIST_FAILED', `Failed to list media files: ${error}`, { institutionId, type })
    }
  }

  // Cleanup orphaned files
  public async cleanupOrphanedFiles(): Promise<number> {
    try {
      let cleanedCount = 0
      
      // Get all media records
      const mediaRecords = dbService.executeQuery('SELECT * FROM media')
      const recordPaths = new Set(mediaRecords.map(m => m.path))
      
      // Scan media directory
      const scanDirectory = (dir: string, relativePath = '') => {
        const items = fs.readdirSync(dir)
        
        for (const item of items) {
          const fullPath = path.join(dir, item)
          const itemRelativePath = path.join(relativePath, item)
          
          if (fs.statSync(fullPath).isDirectory()) {
            scanDirectory(fullPath, itemRelativePath)
          } else {
            // Check if file exists in database
            if (!recordPaths.has(itemRelativePath.replace(/\\/g, '/'))) {
              fs.unlinkSync(fullPath)
              cleanedCount++
            }
          }
        }
      }
      
      scanDirectory(this.MEDIA_DIR)
      
      return cleanedCount
    } catch (error) {
      throw new DatabaseError('CLEANUP_FAILED', `Failed to cleanup orphaned files: ${error}`)
    }
  }

  // Process image with Sharp
  private async processImage(
    inputBuffer: Buffer,
    options: ImageProcessingOptions = {}
  ): Promise<Buffer> {
    try {
      let pipeline = sharp(inputBuffer)
      
      // Resize if specified
      if (options.resize) {
        pipeline = pipeline.resize(
          options.resize.width,
          options.resize.height,
          { fit: options.resize.fit || 'cover' }
        )
      }
      
      // Set quality and format
      if (options.format === 'jpeg') {
        pipeline = pipeline.jpeg({ quality: options.quality || 85 })
      } else if (options.format === 'png') {
        pipeline = pipeline.png({ quality: options.quality || 85 })
      } else if (options.format === 'webp') {
        pipeline = pipeline.webp({ quality: options.quality || 85 })
      }
      
      return await pipeline.toBuffer()
    } catch (error) {
      throw new Error(`Image processing failed: ${error}`)
    }
  }

  // Generate thumbnail for images
  public async generateThumbnail(
    inputBuffer: Buffer,
    maxWidth: number = 200,
    maxHeight: number = 200
  ): Promise<Buffer> {
    try {
      return await sharp(inputBuffer)
        .resize(maxWidth, maxHeight, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 80 })
        .toBuffer()
    } catch (error) {
      throw new Error(`Thumbnail generation failed: ${error}`)
    }
  }

  // Upload file with image processing
  public async uploadFileWithProcessing(
    fileBuffer: Buffer,
    originalName: string,
    mimeType: string,
    institutionId?: string,
    actorId?: string,
    processingOptions?: ImageProcessingOptions
  ): Promise<UploadResult> {
    try {
      let processedBuffer = fileBuffer
      
      // Process image if it's an image type and processing options are provided
      if (this.getFileTypeFromMime(mimeType) === 'image' && processingOptions) {
        processedBuffer = await this.processImage(fileBuffer, processingOptions)
        
        // Update MIME type if format changed
        if (processingOptions.format) {
          mimeType = `image/${processingOptions.format}`
        }
      }
      
      return await this.uploadFile(processedBuffer, originalName, mimeType, institutionId, actorId)
    } catch (error) {
      throw new DatabaseError('MEDIA_UPLOAD_WITH_PROCESSING_FAILED', `Failed to upload and process file: ${error}`, {
        originalName,
        mimeType,
        size: fileBuffer.length
      })
    }
  }

  // Batch upload multiple files
  public async batchUpload(
    files: Array<{
      buffer: Buffer
      originalName: string
      mimeType: string
    }>,
    institutionId?: string,
    actorId?: string
  ): Promise<UploadResult[]> {
    const results: UploadResult[] = []
    const errors: Array<{ file: string; error: string }> = []
    
    for (const file of files) {
      try {
        const result = await this.uploadFile(
          file.buffer,
          file.originalName,
          file.mimeType,
          institutionId,
          actorId
        )
        results.push(result)
      } catch (error) {
        errors.push({
          file: file.originalName,
          error: error instanceof Error ? error.message : String(error)
        })
      }
    }
    
    if (errors.length > 0) {
      throw new DatabaseError('BATCH_UPLOAD_PARTIAL_FAILURE', 'Some files failed to upload', {
        successful: results.length,
        failed: errors.length,
        errors
      })
    }
    
    return results
  }

  // Get file metadata
  public async getFileMetadata(id: string): Promise<DocumentMetadata | null> {
    try {
      const media = this.getMediaFile(id)
      if (!media) return null
      
      const fullPath = path.join(this.MEDIA_DIR, media.path)
      if (!fs.existsSync(fullPath)) return null
      
      const metadata: DocumentMetadata = {}
      
      if (media.type === 'image') {
        try {
          const imageMetadata = await sharp(fullPath).metadata()
          metadata.title = media.original_name
          metadata.creationDate = media.created_at
        } catch (error) {
          // Ignore metadata extraction errors
        }
      }
      
      return metadata
    } catch (error) {
      throw new DatabaseError('METADATA_EXTRACTION_FAILED', `Failed to extract metadata: ${error}`, { id })
    }
  }

  // Search media files
  public searchMediaFiles(
    institutionId: string,
    query: string,
    type?: 'image' | 'pdf' | 'document'
  ): MediaFile[] {
    try {
      let sql = `
        SELECT * FROM media 
        WHERE institution_id = ? 
        AND (original_name LIKE ? OR path LIKE ?)
      `
      const params: any[] = [institutionId, `%${query}%`, `%${query}%`]
      
      if (type) {
        sql += ' AND type = ?'
        params.push(type)
      }
      
      sql += ' ORDER BY created_at DESC'
      
      const results = dbService.executeQuery(sql, params)
      return results.map(media => ({
        ...media,
        created_at: new Date(media.created_at)
      }))
    } catch (error) {
      throw new DatabaseError('MEDIA_SEARCH_FAILED', `Failed to search media files: ${error}`, {
        institutionId,
        query,
        type
      })
    }
  }

  // Get media files by date range
  public getMediaFilesByDateRange(
    institutionId: string,
    startDate: Date,
    endDate: Date,
    type?: 'image' | 'pdf' | 'document'
  ): MediaFile[] {
    try {
      let sql = `
        SELECT * FROM media 
        WHERE institution_id = ? 
        AND created_at BETWEEN ? AND ?
      `
      const params: any[] = [institutionId, startDate.toISOString(), endDate.toISOString()]
      
      if (type) {
        sql += ' AND type = ?'
        params.push(type)
      }
      
      sql += ' ORDER BY created_at DESC'
      
      const results = dbService.executeQuery(sql, params)
      return results.map(media => ({
        ...media,
        created_at: new Date(media.created_at)
      }))
    } catch (error) {
      throw new DatabaseError('MEDIA_DATE_RANGE_FAILED', `Failed to get media files by date range: ${error}`, {
        institutionId,
        startDate,
        endDate,
        type
      })
    }
  }

  // Validate file integrity for all files
  public async validateAllFileIntegrity(institutionId?: string): Promise<{
    valid: number
    invalid: Array<{ id: string; path: string; issue: string }>
    missing: Array<{ id: string; path: string }>
  }> {
    try {
      let sql = 'SELECT * FROM media'
      const params: any[] = []
      
      if (institutionId) {
        sql += ' WHERE institution_id = ?'
        params.push(institutionId)
      }
      
      const mediaFiles = dbService.executeQuery(sql, params)
      const result = {
        valid: 0,
        invalid: [] as Array<{ id: string; path: string; issue: string }>,
        missing: [] as Array<{ id: string; path: string }>
      }
      
      for (const media of mediaFiles) {
        const fullPath = path.join(this.MEDIA_DIR, media.path)
        
        if (!fs.existsSync(fullPath)) {
          result.missing.push({ id: media.id, path: media.path })
          continue
        }
        
        try {
          const currentHash = this.calculateFileHash(fullPath)
          if (currentHash !== media.hash) {
            result.invalid.push({
              id: media.id,
              path: media.path,
              issue: 'Hash mismatch'
            })
          } else {
            result.valid++
          }
        } catch (error) {
          result.invalid.push({
            id: media.id,
            path: media.path,
            issue: `Hash calculation failed: ${error}`
          })
        }
      }
      
      return result
    } catch (error) {
      throw new DatabaseError('INTEGRITY_VALIDATION_FAILED', `Failed to validate file integrity: ${error}`)
    }
  }

  // Archive old files
  public async archiveOldFiles(
    olderThanDays: number,
    institutionId?: string
  ): Promise<{ archived: number; errors: string[] }> {
    try {
      const cutoffDate = new Date()
      cutoffDate.setDate(cutoffDate.getDate() - olderThanDays)
      
      let sql = 'SELECT * FROM media WHERE created_at < ?'
      const params: any[] = [cutoffDate.toISOString()]
      
      if (institutionId) {
        sql += ' AND institution_id = ?'
        params.push(institutionId)
      }
      
      const oldFiles = dbService.executeQuery(sql, params)
      const archiveDir = path.join(this.MEDIA_DIR, 'archive')
      
      if (!fs.existsSync(archiveDir)) {
        fs.mkdirSync(archiveDir, { recursive: true })
      }
      
      let archived = 0
      const errors: string[] = []
      
      for (const media of oldFiles) {
        try {
          const sourcePath = path.join(this.MEDIA_DIR, media.path)
          const archivePath = path.join(archiveDir, path.basename(media.path))
          
          if (fs.existsSync(sourcePath)) {
            fs.renameSync(sourcePath, archivePath)
            
            // Update database record
            dbService.update('media', { id: media.id }, {
              path: path.join('archive', path.basename(media.path))
            })
            
            archived++
          }
        } catch (error) {
          errors.push(`Failed to archive ${media.path}: ${error}`)
        }
      }
      
      return { archived, errors }
    } catch (error) {
      throw new DatabaseError('ARCHIVE_FAILED', `Failed to archive old files: ${error}`)
    }
  }

  // Get storage statistics
  public getStorageStats(): {
    totalFiles: number
    totalSize: number
    byType: Record<string, { count: number; size: number }>
    byInstitution: Record<string, { count: number; size: number }>
  } {
    try {
      const stats = {
        totalFiles: 0,
        totalSize: 0,
        byType: {} as Record<string, { count: number; size: number }>,
        byInstitution: {} as Record<string, { count: number; size: number }>
      }
      
      // Stats by type
      const typeResults = dbService.executeQuery(`
        SELECT type, COUNT(*) as count, SUM(size) as total_size
        FROM media
        GROUP BY type
      `)
      
      for (const row of typeResults) {
        stats.byType[row.type] = {
          count: row.count,
          size: row.total_size || 0
        }
        stats.totalFiles += row.count
        stats.totalSize += row.total_size || 0
      }
      
      // Stats by institution
      const institutionResults = dbService.executeQuery(`
        SELECT institution_id, COUNT(*) as count, SUM(size) as total_size
        FROM media
        WHERE institution_id IS NOT NULL
        GROUP BY institution_id
      `)
      
      for (const row of institutionResults) {
        stats.byInstitution[row.institution_id] = {
          count: row.count,
          size: row.total_size || 0
        }
      }
      
      return stats
    } catch (error) {
      throw new DatabaseError('STATS_FAILED', `Failed to get storage stats: ${error}`)
    }
  }
}

export default MediaService.getInstance()