import { NextRequest, NextResponse } from 'next/server'
import InstitutionService from '@/services/institution'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'
import { withPermission, AuthenticatedRequest, logUserAction, checkInstitutionAccess } from '@/lib/auth-middleware'

export const GET = withPermission('INSTITUTION_VIEW')(async (
  req: AuthenticatedRequest,
  { params }: { params: { id: string } }
) => {
  try {
    // Check institution access for non-admin users
    checkInstitutionAccess(req, params.id)
    
    const institution = InstitutionService.getById(params.id)
    
    if (!institution) {
      return NextResponse.json(
        createErrorResponse('NOT_FOUND', 'Institution not found'),
        { status: 404 }
      )
    }

    return NextResponse.json(createSuccessResponse(institution))
  } catch (error) {
    console.error('Error fetching institution:', error)
    
    if (error instanceof Error && error.message === 'Access denied to this institution') {
      return NextResponse.json(
        createErrorResponse('FORBIDDEN', 'Access denied to this institution'),
        { status: 403 }
      )
    }
    
    return NextResponse.json(
      createErrorResponse('FETCH_INSTITUTION_ERROR', 'Failed to fetch institution'),
      { status: 500 }
    )
  }
})

export const PUT = withPermission('INSTITUTION_UPDATE')(async (
  req: AuthenticatedRequest,
  { params }: { params: { id: string } }
) => {
  try {
    const body = await req.json()
    
    const institution = await InstitutionService.update(params.id, body)
    
    // Log the action
    await logUserAction(req, 'update', 'institution', params.id, body)
    
    return NextResponse.json(createSuccessResponse(institution))
  } catch (error) {
    console.error('Error updating institution:', error)
    
    if (error instanceof Error && error.message === 'Institution not found') {
      return NextResponse.json(
        createErrorResponse('NOT_FOUND', 'Institution not found'),
        { status: 404 }
      )
    }

    return NextResponse.json(
      createErrorResponse('UPDATE_INSTITUTION_ERROR', 'Failed to update institution'),
      { status: 500 }
    )
  }
})

export const DELETE = withPermission('INSTITUTION_DELETE')(async (
  req: AuthenticatedRequest,
  { params }: { params: { id: string } }
) => {
  try {
    await InstitutionService.delete(params.id)
    
    // Log the action
    await logUserAction(req, 'delete', 'institution', params.id)
    
    return NextResponse.json(createSuccessResponse({ deleted: true }))
  } catch (error) {
    console.error('Error deleting institution:', error)
    
    if (error instanceof Error) {
      if (error.message === 'Institution not found') {
        return NextResponse.json(
          createErrorResponse('NOT_FOUND', 'Institution not found'),
          { status: 404 }
        )
      }
      
      if (error.message === 'Cannot delete institution with associated data') {
        return NextResponse.json(
          createErrorResponse('CONSTRAINT_ERROR', 'Cannot delete institution with associated data'),
          { status: 409 }
        )
      }
    }

    return NextResponse.json(
      createErrorResponse('DELETE_INSTITUTION_ERROR', 'Failed to delete institution'),
      { status: 500 }
    )
  }
})