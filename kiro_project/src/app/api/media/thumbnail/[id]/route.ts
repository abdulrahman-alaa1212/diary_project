import { NextRequest, NextResponse } from 'next/server'
import MediaService from '@/services/media'
import { ErrorHandler } from '@/lib/error-handler'
import { generateId } from '@/lib/utils'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const requestId = generateId()
  
  try {
    const { searchParams } = new URL(request.url)
    const width = parseInt(searchParams.get('width') || '200')
    const height = parseInt(searchParams.get('height') || '200')

    const mediaService = MediaService.getInstance()
    const mediaFile = mediaService.getMediaFile(params.id)
    
    if (!mediaFile) {
      return NextResponse.json(
        ErrorHandler.handleError(new Error('Media file not found'), requestId),
        { status: 404 }
      )
    }

    if (mediaFile.type !== 'image') {
      return NextResponse.json(
        ErrorHandler.handleError(new Error('Thumbnails only available for images'), requestId),
        { status: 400 }
      )
    }

    const fileBuffer = mediaService.getFileBuffer(params.id)
    
    if (!fileBuffer) {
      return NextResponse.json(
        ErrorHandler.handleError(new Error('File content not found'), requestId),
        { status: 404 }
      )
    }

    // Generate thumbnail
    const thumbnailBuffer = await mediaService.generateThumbnail(fileBuffer, width, height)

    // Return thumbnail with appropriate headers
    return new NextResponse(thumbnailBuffer, {
      headers: {
        'Content-Type': 'image/jpeg',
        'Content-Length': thumbnailBuffer.length.toString(),
        'Cache-Control': 'public, max-age=86400' // Cache for 1 day
      }
    })
  } catch (error) {
    const errorResponse = ErrorHandler.handleError(error as Error, requestId)
    return NextResponse.json(errorResponse, { status: 500 })
  }
}