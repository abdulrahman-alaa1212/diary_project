import { NextRequest, NextResponse } from 'next/server'
import MediaService from '@/services/media'
import { ErrorHandler } from '@/lib/error-handler'
import { generateId } from '@/lib/utils'

export async function POST(request: NextRequest) {
  const requestId = generateId()
  
  return ErrorHandler.handleAsync(async () => {
    const body = await request.json()
    const { action, olderThanDays, institutionId } = body

    const mediaService = MediaService.getInstance()

    if (action === 'cleanup_orphaned') {
      const cleanedCount = await mediaService.cleanupOrphanedFiles()
      return {
        message: 'Orphaned files cleanup completed',
        cleanedFiles: cleanedCount
      }
    }

    if (action === 'archive_old' && olderThanDays) {
      const result = await mediaService.archiveOldFiles(olderThanDays, institutionId)
      return {
        message: 'Old files archiving completed',
        archived: result.archived,
        errors: result.errors
      }
    }

    throw new Error('Invalid cleanup action')
  }, requestId)
}