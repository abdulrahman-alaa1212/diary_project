import { NextRequest, NextResponse } from 'next/server'
import { AuditService } from '@/services/audit'
import { ErrorHandler, ValidationHelpers } from '@/lib/error-handler'
import { generateId } from '@/lib/utils'

export async function GET(request: NextRequest) {
  const requestId = generateId()
  
  return ErrorHandler.handleAsync(async () => {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institutionId')

    ValidationHelpers.required(institutionId, 'institutionId')

    const integrityReport = AuditService.validateDataIntegrity(institutionId!)
    return integrityReport
  }, requestId)
}

export async function POST(request: NextRequest) {
  const requestId = generateId()
  
  return ErrorHandler.handleAsync(async () => {
    const body = await request.json()
    const { institutionId } = body

    ValidationHelpers.required(institutionId, 'institutionId')

    const repairResult = await AuditService.repairDataIntegrity(institutionId)
    return repairResult
  }, requestId)
}