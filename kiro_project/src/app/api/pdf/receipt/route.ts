import { NextRequest, NextResponse } from 'next/server'
import PDFGeneratorService, { ReceiptData } from '@/services/pdf-generator'
import MediaService from '@/services/media'
import { ErrorHandler, ValidationHelpers } from '@/lib/error-handler'
import { generateId } from '@/lib/utils'

export async function POST(request: NextRequest) {
  const requestId = generateId()
  
  return ErrorHandler.handleAsync(async () => {
    const body = await request.json()
    const { receiptData, options, saveToMedia, institutionId, actorId } = body

    ValidationHelpers.required(receiptData, 'receiptData')
    ValidationHelpers.required(receiptData.id, 'receiptData.id')
    ValidationHelpers.required(receiptData.type, 'receiptData.type')
    ValidationHelpers.required(receiptData.institutionName, 'receiptData.institutionName')

    const pdfGenerator = PDFGeneratorService.getInstance()
    const pdfBuffer = await pdfGenerator.generateReceiptPDF(receiptData as ReceiptData, options)

    // Save to media if requested
    if (saveToMedia && institutionId) {
      const mediaService = MediaService.getInstance()
      const filename = `receipt_${receiptData.id}_${Date.now()}.pdf`
      
      const mediaResult = await mediaService.uploadFile(
        pdfBuffer,
        filename,
        'application/pdf',
        institutionId,
        actorId
      )

      return {
        success: true,
        pdfSize: pdfBuffer.length,
        media: mediaResult
      }
    }

    // Return PDF directly
    return new NextResponse(pdfBuffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="receipt_${receiptData.id}.pdf"`,
        'Content-Length': pdfBuffer.length.toString()
      }
    })
  }, requestId)
}