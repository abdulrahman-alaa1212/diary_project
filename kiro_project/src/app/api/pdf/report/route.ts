import { NextRequest, NextResponse } from 'next/server'
import PDFGeneratorService, { ReportData } from '@/services/pdf-generator'
import MediaService from '@/services/media'
import { ErrorHandler, ValidationHelpers } from '@/lib/error-handler'
import { generateId } from '@/lib/utils'

export async function POST(request: NextRequest) {
  const requestId = generateId()
  
  return ErrorHandler.handleAsync(async () => {
    const body = await request.json()
    const { reportData, options, saveToMedia, institutionId, actorId } = body

    ValidationHelpers.required(reportData, 'reportData')
    ValidationHelpers.required(reportData.title, 'reportData.title')
    ValidationHelpers.required(reportData.institutionName, 'reportData.institutionName')
    ValidationHelpers.required(reportData.dateRange, 'reportData.dateRange')

    const pdfGenerator = PDFGeneratorService.getInstance()
    const pdfBuffer = await pdfGenerator.generateReportPDF(reportData as ReportData, options)

    // Save to media if requested
    if (saveToMedia && institutionId) {
      const mediaService = MediaService.getInstance()
      const filename = `report_${reportData.title.replace(/\s+/g, '_')}_${Date.now()}.pdf`
      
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
        'Content-Disposition': `attachment; filename="report_${reportData.title.replace(/\s+/g, '_')}.pdf"`,
        'Content-Length': pdfBuffer.length.toString()
      }
    })
  }, requestId)
}