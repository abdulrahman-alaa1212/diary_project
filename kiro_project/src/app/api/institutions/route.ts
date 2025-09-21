import { NextRequest, NextResponse } from 'next/server'
import InstitutionService from '@/services/institution'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'
import { withPermission, AuthenticatedRequest, logUserAction } from '@/lib/auth-middleware'

export const GET = withPermission('INSTITUTION_VIEW')(async (req: AuthenticatedRequest) => {
  try {
    const institutions = InstitutionService.getAll()
    return NextResponse.json(createSuccessResponse(institutions))
  } catch (error) {
    console.error('Error fetching institutions:', error)
    return NextResponse.json(
      createErrorResponse('FETCH_INSTITUTIONS_ERROR', 'Failed to fetch institutions'),
      { status: 500 }
    )
  }
})

export const POST = withPermission('INSTITUTION_CREATE')(async (req: AuthenticatedRequest) => {
  try {
    const body = await req.json()
    
    // Validate required fields
    if (!body.name || !body.type) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Name and type are required'),
        { status: 400 }
      )
    }

    // Validate type
    const validTypes = ['factory', 'lab', 'shop', 'other']
    if (!validTypes.includes(body.type)) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Invalid institution type'),
        { status: 400 }
      )
    }

    const institution = await InstitutionService.create({
      name: body.name,
      type: body.type,
      metadata: body.metadata || {}
    })

    // Log the action
    await logUserAction(req, 'create', 'institution', institution.id, body)

    return NextResponse.json(createSuccessResponse(institution), { status: 201 })
  } catch (error) {
    console.error('Error creating institution:', error)
    return NextResponse.json(
      createErrorResponse('CREATE_INSTITUTION_ERROR', 'Failed to create institution'),
      { status: 500 }
    )
  }
})