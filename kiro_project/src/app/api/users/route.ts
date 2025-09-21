import { NextRequest, NextResponse } from 'next/server'
import { withPermission, AuthenticatedRequest, getUser, logUserAction } from '@/lib/auth-middleware'
import { authService } from '@/services/auth'
import { z } from 'zod'

const createUserSchema = z.object({
  username: z.string().min(1, 'Username is required').max(50, 'Username too long'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  role: z.enum(['admin', 'accountant', 'operator', 'auditor']),
  institution_id: z.string().optional()
})

// GET /api/users - Get all users (admin only)
export const GET = withPermission('USER_VIEW')(async (req: AuthenticatedRequest) => {
  try {
    const users = authService.getAllUsers()
    
    return NextResponse.json({
      success: true,
      data: users
    })
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'GET_USERS_FAILED',
          message: error instanceof Error ? error.message : 'Failed to get users'
        }
      },
      { status: 500 }
    )
  }
})

// POST /api/users - Create new user (admin only)
export const POST = withPermission('USER_CREATE')(async (req: AuthenticatedRequest) => {
  try {
    const body = await req.json()
    const currentUser = getUser(req)
    
    // Validate request body
    const validatedData = createUserSchema.parse(body)
    
    // Create user
    const newUser = await authService.createUser(validatedData)

    // Log the action
    await logUserAction(req, 'create', 'user', newUser.id, validatedData)
    
    return NextResponse.json({
      success: true,
      data: newUser
    }, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid input data',
            details: error.errors
          }
        },
        { status: 400 }
      )
    }

    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'CREATE_USER_FAILED',
          message: error instanceof Error ? error.message : 'Failed to create user'
        }
      },
      { status: 400 }
    )
  }
})