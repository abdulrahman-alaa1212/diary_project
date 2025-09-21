import { NextRequest, NextResponse } from 'next/server'
import { withAuth, AuthenticatedRequest, getUser, logUserAction } from '@/lib/auth-middleware'
import { authService } from '@/services/auth'
import { z } from 'zod'

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters')
})

export const POST = withAuth(async (req: AuthenticatedRequest) => {
  try {
    const body = await req.json()
    const user = getUser(req)
    
    // Validate request body
    const validatedData = changePasswordSchema.parse(body)
    
    // Change password
    await authService.changePassword(
      user.userId,
      validatedData.currentPassword,
      validatedData.newPassword
    )

    // Log the action
    await logUserAction(req, 'change_password', 'user', user.userId)
    
    return NextResponse.json({
      success: true,
      data: { message: 'Password changed successfully' }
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
          code: 'CHANGE_PASSWORD_FAILED',
          message: error instanceof Error ? error.message : 'Failed to change password'
        }
      },
      { status: 400 }
    )
  }
})