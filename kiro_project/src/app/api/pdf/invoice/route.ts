import { NextRequest, NextResponse } from 'next/server'
import PDFGeneratorService, { InvoiceData } from '@/services/pdf-generator'
import MediaService from '@/services/media'
import { ErrorHandler, ValidationHelpers } from '@/lib/error-handler'
import { generateId } from '@/lib/utils'

export async function POST(request: NextRequest) {
  const requestId = generateId()
  
  return ErrorHandler.handleAsync(async () => {
    const body = await request.json()
    const { invoiceData, options, saveToMedia, institutionId, actorId } = body

    ValidationHelpers.required(invoiceData, 'invoiceData')
    ValidationHelpers.required(invoiceData.id, 'invoiceData.id')
    ValidationHelpers.required(invoiceData.invoiceNumber, 'invoiceData.invoiceNumber')
    ValidationHelpers.required(invoiceData.institutionName, 'invoiceData.institutionName')

    const pdfGenerator = PDFGeneratorService.getInstance()
    const pdfBuffer = await pdfGenerator.generateInvoicePDF(invoiceData as InvoiceData, options)

    // Save to media if requested
    if (saveToMedia && institutionId) {
      const mediaService = MediaService.getInstance()
      const filename = `invoice_${invoiceData.invoiceNumber}_${Date.now()}.pdf`
      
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
        'Content-Disposition': `attachment; filename="invoice_${invoiceData.invoiceNumber}.pdf"`,
        'Content-Length': pdfBuffer.length.toString()
      }
    })
  }, requestId)
}