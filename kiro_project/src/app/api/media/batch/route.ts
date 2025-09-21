import { NextRequest, NextResponse } from 'next/server'
import MediaService from '@/services/media'
import { ErrorHandler, ValidationHelpers } from '@/lib/error-handler'
import { generateId } from '@/lib/utils'

export async function POST(request: NextRequest) {
  const requestId = generateId()
  
  return ErrorHandler.handleAsync(async () => {
    const formData = await request.formData()
    const institutionId = formData.get('institutionId') as string
    const actorId = formData.get('actorId') as string

    ValidationHelpers.required(institutionId, 'institutionId')

    // Extract all files from form data
    const files: Array<{
      buffer: Buffer
      originalName: string
      mimeType: string
    }> = []

    for (const [key, value] of formData.entries()) {
      if (key.startsWith('file_') && value instanceof File) {
        const arrayBuffer = await value.arrayBuffer()
        files.push({
          buffer: Buffer.from(arrayBuffer),
          originalName: value.name,
          mimeType: value.type
        })
      }
    }

    if (files.length === 0) {
      throw new Error('No files provided for batch upload')
    }

    const mediaService = MediaService.getInstance()
    const results = await mediaService.batchUpload(files, institutionId, actorId)

    return {
      success: true,
      uploaded: results.length,
      files: results
    }
  }, requestId)
}