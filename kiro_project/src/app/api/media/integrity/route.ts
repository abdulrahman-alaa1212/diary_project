import { NextRequest, NextResponse } from 'next/server'
import MediaService from '@/services/media'
import { ErrorHandler, ValidationHelpers } from '@/lib/error-handler'
import { generateId } from '@/lib/utils'

export async function GET(request: NextRequest) {
  const requestId = generateId()
  
  return ErrorHandler.handleAsync(async () => {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institutionId')

    const mediaService = MediaService.getInstance()
    const integrityReport = await mediaService.validateAllFileIntegrity(
      institutionId || undefined
    )

    return integrityReport
  }, requestId)
}

export async function POST(request: NextRequest) {
  const requestId = generateId()
  
  return ErrorHandler.handleAsync(async () => {
    const body = await request.json()
    const { institutionId } = body

    const mediaService = MediaService.getInstance()
    const integrityReport = await mediaService.validateAllFileIntegrity(institutionId)

    return {
      message: 'File integrity validation completed',
      report: integrityReport
    }
  }, requestId)
}