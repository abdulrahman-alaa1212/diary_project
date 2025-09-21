import { NextRequest, NextResponse } from 'next/server'
import { AuditService } from '@/services/audit'
import { ErrorHandler, ValidationHelpers } from '@/lib/error-handler'
import { generateId } from '@/lib/utils'

export async function GET(request: NextRequest) {
  const requestId = generateId()
  
  return ErrorHandler.handleAsync(async () => {
    const { searchParams } = new URL(request.url)
    const institutionId = searchParams.get('institutionId')
    const action = searchParams.get('action')
    const objectType = searchParams.get('objectType')
    const actorId = searchParams.get('actorId')
    const dateFrom = searchParams.get('dateFrom')
    const dateTo = searchParams.get('dateTo')
    const limit = parseInt(searchParams.get('limit') || '100')

    // Search audit logs
    const auditLogs = AuditService.searchAuditLogs(
      institutionId || undefined,
      action || undefined,
      objectType || undefined,
      actorId || undefined,
      dateFrom || undefined,
      dateTo || undefined,
      limit
    )

    return auditLogs
  }, requestId)
}

export async function POST(request: NextRequest) {
  const requestId = generateId()
  
  return ErrorHandler.handleAsync(async () => {
    const body = await request.json()
    const { action, objectType, objectId, delta, institutionId, actorId, metadata } = body

    ValidationHelpers.required(action, 'action')
    ValidationHelpers.required(objectType, 'objectType')

    const auditId = await AuditService.logAction(
      action,
      objectType,
      objectId,
      delta,
      institutionId,
      actorId,
      metadata
    )

    return { auditId, success: true }
  }, requestId)
}