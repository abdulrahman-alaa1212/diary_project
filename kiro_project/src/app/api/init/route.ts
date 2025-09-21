import { NextResponse } from 'next/server'
import JSONDatabase from '@/lib/database-json'
import { createSuccessResponse, createErrorResponse } from '@/lib/utils'

export async function POST() {
  try {
    JSONDatabase.initSampleData()
    
    return NextResponse.json(createSuccessResponse({
      message: 'تم إنشاء البيانات التجريبية بنجاح',
      timestamp: new Date().toISOString()
    }))
  } catch (error) {
    console.error('Error initializing sample data:', error)
    return NextResponse.json(
      createErrorResponse('INIT_ERROR', 'فشل في إنشاء البيانات التجريبية'),
      { status: 500 }
    )
  }
}