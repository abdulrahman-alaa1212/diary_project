import { NextRequest, NextResponse } from 'next/server'
import MediaService from '@/services/media'
import { ErrorHandler, ValidationHelpers } from '@/lib/error-handler'
import { generateId } from '@/lib/utils'

export async function POST(request: NextRequest) {
  const requestId = generateId()
  
  return ErrorHandler.handleAsync(async () => {
    const formData = await request.formData()
    const file = formData.get('file') as File
    const institutionId = formData.get('institutionId') as string
    const actorId = formData.get('actorId') as string
    
    // Image processing options
    const resize = formData.get('resize') as string
    const quality = formData.get('quality') as string
    const format = formData.get('format') as string
    const thumbnail = formData.get('thumbnail') as string

    // Validate required fields
    ValidationHelpers.required(file, 'file')
    ValidationHelpers.required(institutionId, 'institutionId')

    // Convert file to buffer
    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    const mediaService = MediaService.getInstance()
    
    // Check if image processing is requested
    if (resize || quality || format || thumbnail) {
      const processingOptions: any = {}
      
      if (resize) {
        const [width, height] = resize.split('x').map(Number)
        processingOptions.resize = { width, height }
      }
      
      if (quality) {
        processingOptions.quality = parseInt(quality)
      }
      
      if (format) {
        processingOptions.format = format
      }
      
      if (thumbnail === 'true') {
        processingOptions.thumbnail = true
      }
      
      const result = await mediaService.uploadFileWithProcessing(
        buffer,
        file.name,
        file.type,
        institutionId,
        actorId,
        processingOptions
      )
      
      return result
    } else {
      // Regular upload
      const result = await mediaService.uploadFile(
        buffer,
        file.name,
        file.type,
        institutionId,
        actorId
      )
      
      return result
    }
  }, requestId)
}

export async function GET(request: NextRequest) {
  const requestId = generateId()
  
  return ErrorHandler.handleAsync(async () => {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institutionId')
    const type = searchParams.get('type') as 'image' | 'pdf' | 'document' | null
    const search = searchParams.get('search')
    const startDate = searchParams.get('startDate')
    const endDate = searchParams.get('endDate')

    ValidationHelpers.required(institutionId, 'institutionId')

    const mediaService = MediaService.getInstance()
    
    // Handle search query
    if (search) {
      const files = mediaService.searchMediaFiles(institutionId!, search, type || undefined)
      return files
    }
    
    // Handle date range query
    if (startDate && endDate) {
      const files = mediaService.getMediaFilesByDateRange(
        institutionId!,
        new Date(startDate),
        new Date(endDate),
        type || undefined
      )
      return files
    }
    
    // Regular list
    const files = mediaService.listMediaFiles(institutionId!, type || undefined)
    return files
  }, requestId)
}