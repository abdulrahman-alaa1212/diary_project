import { NextRequest, NextResponse } from 'next/server'
import MediaService from '@/services/media'
import { ErrorHandler } from '@/lib/error-handler'
import { generateId } from '@/lib/utils'

export async function GET(request: NextRequest) {
  const requestId = generateId()
  
  return ErrorHandler.handleAsync(async () => {
    const mediaService = MediaService.getInstance()
    const stats = mediaService.getStorageStats()

    return stats
  }, requestId)
}