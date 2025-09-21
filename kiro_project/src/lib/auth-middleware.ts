import { NextRequest, NextResponse } from 'next/server'
import { authService, SessionData } from '@/services/auth'

export interface AuthenticatedRequest extends NextRequest {
  user?: SessionData
}

// Permission definitions for different operations
export const PERMISSIONS = {
  // Institution management
  INSTITUTION_CREATE: ['admin'],
  INSTITUTION_UPDATE: ['admin'],
  INSTITUTION_DELETE: ['admin'],
  INSTITUTION_VIEW: ['admin', 'accountant', 'operator', 'auditor'],

  // User management
  USER_CREATE: ['admin'],
  USER_UPDATE: ['admin'],
  USER_DELETE: ['admin'],
  USER_VIEW: ['admin'],

  // Product management
  PRODUCT_CREATE: ['admin', 'accountant'],
  PRODUCT_UPDATE: ['admin', 'accountant'],
  PRODUCT_DELETE: ['admin'],
  PRODUCT_VIEW: ['admin', 'accountant', 'operator', 'auditor'],

  // Purchase management
  PURCHASE_CREATE: ['admin', 'accountant', 'operator'],
  PURCHASE_UPDATE: ['admin', 'accountant'],
  PURCHASE_DELETE: ['admin'],
  PURCHASE_VIEW: ['admin', 'accountant', 'operator', 'auditor'],

  // Sales management
  SALE_CREATE: ['admin', 'accountant', 'operator'],
  SALE_UPDATE: ['admin', 'accountant'],
  SALE_DELETE: ['admin'],
  SALE_VIEW: ['admin', 'accountant', 'operator', 'auditor'],

  // Production management
  PRODUCTION_CREATE: ['admin', 'accountant', 'operator'],
  PRODUCTION_UPDATE: ['admin', 'accountant'],
  PRODUCTION_DELETE: ['admin'],
  PRODUCTION_VIEW: ['admin', 'accountant', 'operator', 'auditor'],

  // Inventory management
  INVENTORY_CREATE: ['admin', 'accountant', 'operator'],
  INVENTORY_UPDATE: ['admin', 'accountant'],
  INVENTORY_DELETE: ['admin'],
  INVENTORY_VIEW: ['admin', 'accountant', 'operator', 'auditor'],

  // Financial management
  EXPENSE_CREATE: ['admin', 'accountant'],
  EXPENSE_UPDATE: ['admin', 'accountant'],
  EXPENSE_DELETE: ['admin'],
  EXPENSE_VIEW: ['admin', 'accountant', 'auditor'],

  // Reporting
  REPORT_VIEW: ['admin', 'accountant', 'operator', 'auditor'],
  REPORT_EXPORT: ['admin', 'accountant'],

  // Audit logs
  AUDIT_VIEW: ['admin', 'auditor'],

  // Media management
  MEDIA_UPLOAD: ['admin', 'accountant', 'operator'],
  MEDIA_DELETE: ['admin'],
  MEDIA_VIEW: ['admin', 'accountant', 'operator', 'auditor']
} as const

export type Permission = keyof typeof PERMISSIONS

// Authentication middleware
export function withAuth(handler: (req: AuthenticatedRequest) => Promise<NextResponse>) {
  return async (req: NextRequest): Promise<NextResponse> => {
    try {
      // Get token from Authorization header
      const authHeader = req.headers.get('authorization')
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return NextResponse.json(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Missing or invalid authorization header' } },
          { status: 401 }
        )
      }

      const token = authHeader.substring(7) // Remove 'Bearer ' prefix
      
      // Verify token and get user session
      const user = authService.verifyToken(token)
      
      // Add user to request
      const authenticatedReq = req as AuthenticatedRequest
      authenticatedReq.user = user

      return await handler(authenticatedReq)
    } catch (error) {
      return NextResponse.json(
        { success: false, error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' } },
        { status: 401 }
      )
    }
  }
}

// Authorization middleware with permission checking
export function withPermission(permission: Permission) {
  return function(handler: (req: AuthenticatedRequest) => Promise<NextResponse>) {
    return withAuth(async (req: AuthenticatedRequest): Promise<NextResponse> => {
      const user = req.user!
      const allowedRoles = PERMISSIONS[permission]

      if (!authService.hasRolePermission(user.role, allowedRoles)) {
        return NextResponse.json(
          { 
            success: false, 
            error: { 
              code: 'FORBIDDEN', 
              message: `Insufficient permissions. Required: ${allowedRoles.join(' or ')}` 
            } 
          },
          { status: 403 }
        )
      }

      return await handler(req)
    })
  }
}

// Institution access middleware
export function withInstitutionAccess(handler: (req: AuthenticatedRequest) => Promise<NextResponse>) {
  return withAuth(async (req: AuthenticatedRequest): Promise<NextResponse> => {
    const user = req.user!
    
    // Extract institution_id from request body or URL params
    let institutionId: string | null = null
    
    // Try to get from URL params first
    const url = new URL(req.url)
    const pathSegments = url.pathname.split('/')
    const institutionIndex = pathSegments.findIndex(segment => segment === 'institutions')
    if (institutionIndex !== -1 && pathSegments[institutionIndex + 1]) {
      institutionId = pathSegments[institutionIndex + 1]
    }

    // Try to get from request body if not in URL
    if (!institutionId && req.method !== 'GET') {
      try {
        const body = await req.json()
        institutionId = body.institution_id
      } catch {
        // Ignore JSON parsing errors
      }
    }

    // Try to get from query params
    if (!institutionId) {
      institutionId = url.searchParams.get('institution_id')
    }

    if (institutionId && !authService.hasInstitutionAccess(user, institutionId)) {
      return NextResponse.json(
        { 
          success: false, 
          error: { 
            code: 'FORBIDDEN', 
            message: 'Access denied to this institution' 
          } 
        },
        { status: 403 }
      )
    }

    return await handler(req)
  })
}

// Combined middleware for permission and institution access
export function withPermissionAndInstitution(permission: Permission) {
  return function(handler: (req: AuthenticatedRequest) => Promise<NextResponse>) {
    return withPermission(permission)(withInstitutionAccess(handler))
  }
}

// Optional authentication (for endpoints that work with or without auth)
export function withOptionalAuth(handler: (req: AuthenticatedRequest) => Promise<NextResponse>) {
  return async (req: NextRequest): Promise<NextResponse> => {
    const authHeader = req.headers.get('authorization')
    const authenticatedReq = req as AuthenticatedRequest

    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const token = authHeader.substring(7)
        const user = authService.verifyToken(token)
        authenticatedReq.user = user
      } catch {
        // Ignore auth errors for optional auth
      }
    }

    return await handler(authenticatedReq)
  }
}

// Extract user from request (helper function)
export function getUser(req: AuthenticatedRequest): SessionData {
  if (!req.user) {
    throw new Error('User not authenticated')
  }
  return req.user
}

// Check if current user can access institution
export function checkInstitutionAccess(req: AuthenticatedRequest, institutionId: string): void {
  const user = getUser(req)
  if (!authService.hasInstitutionAccess(user, institutionId)) {
    throw new Error('Access denied to this institution')
  }
}

// Audit logging helper
export async function logUserAction(
  req: AuthenticatedRequest,
  action: string,
  objectType: string,
  objectId?: string,
  delta?: any
): Promise<void> {
  if (!req.user) return

  const { auditService } = await import('@/services/audit')
  
  await auditService.logAction({
    actor_id: req.user.userId,
    action,
    object_type: objectType,
    object_id: objectId,
    delta: delta || {},
    metadata: {
      user_role: req.user.role,
      institution_id: req.user.institutionId,
      timestamp: new Date().toISOString()
    }
  })
}