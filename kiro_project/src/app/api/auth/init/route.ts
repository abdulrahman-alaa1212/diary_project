import { NextRequest, NextResponse } from 'next/server'
import { authService } from '@/services/auth'

export async function POST(req: NextRequest) {
  try {
    // Create default admin user if no users exist
    await authService.createDefaultAdmin()
    
    return NextResponse.json({
      success: true,
      data: { message: 'Authentication system initialized successfully' }
    })
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'INIT_FAILED',
          message: error instanceof Error ? error.message : 'Failed to initialize authentication system'
        }
      },
      { status: 500 }
    )
  }
}