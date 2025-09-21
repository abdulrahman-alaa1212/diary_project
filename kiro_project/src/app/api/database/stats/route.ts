import { NextRequest, NextResponse } from 'next/server'
import { dbService } from '@/lib/database'
import MediaService from '@/services/media'
import { ErrorHandler } from '@/lib/error-handler'
import { generateId } from '@/lib/utils'

export async function GET(request: NextRequest) {
  const requestId = generateId()
  
  return ErrorHandler.handleAsync(async () => {
    // Get database statistics
    const dbStats = dbService.getStats()
    
    // Get media storage statistics
    const mediaService = MediaService.getInstance()
    const storageStats = mediaService.getStorageStats()
    
    // Get table counts
    const tableCounts = {
      institutions: dbService.count('institutions'),
      products: dbService.count('products'),
      suppliers: dbService.count('suppliers'),
      purchases: dbService.count('purchases'),
      sales: dbService.count('sales'),
      productions: dbService.count('productions'),
      inventory_batches: dbService.count('inventory_batches'),
      inventory_movements: dbService.count('inventory_movements'),
      audit_logs: dbService.count('audit_logs'),
      media: dbService.count('media')
    }

    return {
      database: dbStats,
      storage: storageStats,
      tables: tableCounts,
      generatedAt: new Date().toISOString()
    }
  }, requestId)
}

export async function POST(request: NextRequest) {
  const requestId = generateId()
  
  return ErrorHandler.handleAsync(async () => {
    const body = await request.json()
    const { operation } = body

    let result: any = {}

    switch (operation) {
      case 'vacuum':
        dbService.vacuum()
        result.message = 'Database vacuum completed'
        break
        
      case 'analyze':
        dbService.analyze()
        result.message = 'Database analyze completed'
        break
        
      case 'checkpoint':
        dbService.checkpoint()
        result.message = 'WAL checkpoint completed'
        break
        
      case 'cleanup_media':
        const mediaService = MediaService.getInstance()
        const cleanedCount = await mediaService.cleanupOrphanedFiles()
        result.message = `Cleaned up ${cleanedCount} orphaned files`
        result.cleanedCount = cleanedCount
        break
        
      default:
        throw new Error(`Unknown operation: ${operation}`)
    }

    return result
  }, requestId)
}