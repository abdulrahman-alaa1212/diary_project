import { NextRequest, NextResponse } from 'next/server'
import { withPermission, AuthenticatedRequest, getUser, logUserAction } from '@/lib/auth-middleware'
import { authService } from '@/services/auth'
import { z } from 'zod'

const updateUserSchema = z.object({
  username: z.string().min(1, 'Username is required').max(50, 'Username too long').optional(),
  password: z.string().min(6, 'Password must be at least 6 characters').optional(),
  role: z.enum(['admin', 'accountant', 'operator', 'auditor']).optional(),
  institution_id: z.string().nullable().optional()
})

// GET /api/users/[id] - Get user by ID (admin only)
export const GET = withPermission('USER_VIEW')(async (
  req: AuthenticatedRequest,
  { params }: { params: { id: string } }
) => {
  try {
    const user = authService.getUserById(params.id)
    
    if (!user) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'USER_NOT_FOUND',
            message: 'User not found'
          }
        },
        { status: 404 }
      )
    }

    return NextResponse.json({
      success: true,
      data: user
    })
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'GET_USER_FAILED',
          message: error instanceof Error ? error.message : 'Failed to get user'
        }
      },
      { status: 500 }
    )
  }
})

// PUT /api/users/[id] - Update user (admin only)
export const PUT = withPermission('USER_UPDATE')(async (
  req: AuthenticatedRequest,
  { params }: { params: { id: string } }
) => {
  try {
    const body = await req.json()
    const currentUser = getUser(req)
    
    // Validate request body
    const validatedData = updateUserSchema.parse(body)
    
    // Update user
    const updatedUser = await authService.updateUser(params.id, validatedData)

    // Log the action
    await logUserAction(req, 'update', 'user', params.id, validatedData)
    
    return NextResponse.json({
      success: true,
      data: updatedUser
    })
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
          code: 'UPDATE_USER_FAILED',
          message: error instanceof Error ? error.message : 'Failed to update user'
        }
      },
      { status: 400 }
    )
  }
})

// DELETE /api/users/[id] - Delete user (admin only)
export const DELETE = withPermission('USER_DELETE')(async (
  req: AuthenticatedRequest,
  { params }: { params: { id: string } }
) => {
  try {
    const currentUser = getUser(req)
    
    // Prevent users from deleting themselves
    if (currentUser.userId === params.id) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'CANNOT_DELETE_SELF',
            message: 'Cannot delete your own account'
          }
        },
        { status: 400 }
      )
    }
    
    // Delete user
    authService.deleteUser(params.id)

    // Log the action
    await logUserAction(req, 'delete', 'user', params.id)
    
    return NextResponse.json({
      success: true,
      data: { message: 'User deleted successfully' }
    })
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'DELETE_USER_FAILED',
          message: error instanceof Error ? error.message : 'Failed to delete user'
        }
      },
      { status: 400 }
    )
  }
})