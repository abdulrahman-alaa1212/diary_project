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
    const mediaService = MediaService.getInstance()
    const mediaFile = mediaService.getMediaFile(params.id)
    
    if (!mediaFile) {
      return NextResponse.json(
        ErrorHandler.handleError(new Error('Media file not found'), requestId),
        { status: 404 }
      )
    }

    const fileBuffer = mediaService.getFileBuffer(params.id)
    
    if (!fileBuffer) {
      return NextResponse.json(
        ErrorHandler.handleError(new Error('File content not found'), requestId),
        { status: 404 }
      )
    }

    // Return file with appropriate headers
    return new NextResponse(fileBuffer, {
      headers: {
        'Content-Type': mediaFile.mime_type,
        'Content-Length': mediaFile.size.toString(),
        'Content-Disposition': `inline; filename="${mediaFile.original_name}"`,
        'Cache-Control': 'public, max-age=31536000'
      }
    })
  } catch (error) {
    const errorResponse = ErrorHandler.handleError(error as Error, requestId)
    return NextResponse.json(errorResponse, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const requestId = generateId()
  
  return ErrorHandler.handleAsync(async () => {
    const { searchParams } = new URL(request.url)
    const actorId = searchParams.get('actorId')

    const mediaService = MediaService.getInstance()
    const deleted = await mediaService.deleteMediaFile(params.id, actorId || undefined)

    if (!deleted) {
      throw new Error('Media file not found or could not be deleted')
    }

    return { success: true, message: 'Media file deleted successfully' }
  }, requestId)
}