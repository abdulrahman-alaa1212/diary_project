import { NextResponse } from 'next/server'
import { withAuth, AuthenticatedRequest, getUser } from '@/lib/auth-middleware'
import { authService } from '@/services/auth'

export const GET = withAuth(async (req: AuthenticatedRequest) => {
  try {
    const user = getUser(req)
    
    // Get full user data
    const userData = authService.getUserById(user.userId)
    
    if (!userData) {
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
      data: userData
    })
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'GET_USER_FAILED',
          message: error instanceof Error ? error.message : 'Failed to get user data'
        }
      },
      { status: 500 }
    )
  }
})