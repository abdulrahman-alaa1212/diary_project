import { NextRequest } from 'next/server'
import { POST as receiptPOST } from '../receipt/route'
import { POST as invoicePOST } from '../invoice/route'
import { POST as reportPOST } from '../report/route'
import PDFGeneratorService from '@/services/pdf-generator'
import MediaService from '@/services/media'

// Mock the services
jest.mock('@/services/pdf-generator')
jest.mock('@/services/media')

const mockPDFGenerator = PDFGeneratorService as jest.Mocked<typeof PDFGeneratorService>
const mockMediaService = MediaService as jest.Mocked<typeof MediaService>

describe('/api/pdf', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    
    // Mock PDFGeneratorService.getInstance()
    const mockPDFInstance = {
      generateReceiptPDF: jest.fn(),
      generateInvoicePDF: jest.fn(),
      generateReportPDF: jest.fn()
    }
    
    mockPDFGenerator.getInstance = jest.fn().mockReturnValue(mockPDFInstance)
    
    // Mock MediaService.getInstance()
    const mockMediaInstance = {
      uploadFile: jest.fn()
    }
    
    mockMediaService.getInstance = jest.fn().mockReturnValue(mockMediaInstance)
  })

  describe('POST /api/pdf/receipt', () => {
    const mockReceiptData = {
      id: 'receipt-1',
      type: 'purchase',
      institutionName: 'Test Dairy Farm',
      date: '2024-01-01',
      items: [
        {
          name: 'Raw Milk',
          quantity: 100,
          unit: 'liter',
          price: 5.5,
          total: 550
        }
      ],
      subtotal: 550,
      total: 550,
      supplier: {
        name: 'Local Farmer',
        contact: '01234567890'
      }
    }

    it('should generate receipt PDF successfully', async () => {
      const requestBody = {
        receiptData: mockReceiptData,
        options: { format: 'A4' }
      }

      const request = new NextRequest('http://localhost:3000/api/pdf/receipt', {
        method: 'POST',
        body: JSON.stringify(requestBody),
        headers: { 'Content-Type': 'application/json' }
      })

      const mockPDFBuffer = Buffer.from('mock pdf content')
      const mockPDFInstance = mockPDFGenerator.getInstance()
      mockPDFInstance.generateReceiptPDF.mockResolvedValue(mockPDFBuffer)

      const response = await receiptPOST(request)

      expect(response.status).toBe(200)
      expect(response.headers.get('Content-Type')).toBe('application/pdf')
      expect(response.headers.get('Content-Disposition')).toContain('receipt_receipt-1.pdf')
      expect(mockPDFInstance.generateReceiptPDF).toHaveBeenCalledWith(
        mockReceiptData,
        { format: 'A4' }
      )
    })

    it('should save PDF to media when requested', async () => {
      const requestBody = {
        receiptData: mockReceiptData,
        saveToMedia: true,
        institutionId: 'inst-1',
        actorId: 'user-1'
      }

      const request = new NextRequest('http://localhost:3000/api/pdf/receipt', {
        method: 'POST',
        body: JSON.stringify(requestBody),
        headers: { 'Content-Type': 'application/json' }
      })

      const mockPDFBuffer = Buffer.from('mock pdf content')
      const mockPDFInstance = mockPDFGenerator.getInstance()
      mockPDFInstance.generateReceiptPDF.mockResolvedValue(mockPDFBuffer)

      const mockMediaResult = {
        id: 'media-1',
        path: 'documents/receipt.pdf',
        hash: 'mock-hash',
        url: '/api/media/media-1'
      }

      const mockMediaInstance = mockMediaService.getInstance()
      mockMediaInstance.uploadFile.mockResolvedValue(mockMediaResult)

      const response = await receiptPOST(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toEqual({
        success: true,
        pdfSize: mockPDFBuffer.length,
        media: mockMediaResult
      })
      expect(mockMediaInstance.uploadFile).toHaveBeenCalledWith(
        mockPDFBuffer,
        expect.stringContaining('receipt_receipt-1_'),
        'application/pdf',
        'inst-1',
        'user-1'
      )
    })

    it('should return 400 for missing required fields', async () => {
      const requestBody = {
        receiptData: {
          // Missing required fields
        }
      }

      const request = new NextRequest('http://localhost:3000/api/pdf/receipt', {
        method: 'POST',
        body: JSON.stringify(requestBody),
        headers: { 'Content-Type': 'application/json' }
      })

      const response = await receiptPOST(request)

      expect(response.status).toBe(400)
    })

    it('should handle PDF generation errors', async () => {
      const requestBody = {
        receiptData: mockReceiptData
      }

      const request = new NextRequest('http://localhost:3000/api/pdf/receipt', {
        method: 'POST',
        body: JSON.stringify(requestBody),
        headers: { 'Content-Type': 'application/json' }
      })

      const mockPDFInstance = mockPDFGenerator.getInstance()
      mockPDFInstance.generateReceiptPDF.mockRejectedValue(new Error('PDF generation failed'))

      const response = await receiptPOST(request)

      expect(response.status).toBe(500)
    })
  })

  describe('POST /api/pdf/invoice', () => {
    const mockInvoiceData = {
      id: 'invoice-1',
      type: 'sale',
      institutionName: 'Test Dairy Farm',
      date: '2024-01-01',
      invoiceNumber: 'INV-001',
      dueDate: '2024-01-15',
      items: [
        {
          name: 'Cheese',
          quantity: 10,
          unit: 'kg',
          price: 25,
          total: 250
        }
      ],
      subtotal: 250,
      tax: 25,
      total: 275,
      customer: {
        name: 'Restaurant ABC',
        contact: '01987654321'
      }
    }

    it('should generate invoice PDF successfully', async () => {
      const requestBody = {
        invoiceData: mockInvoiceData,
        options: { format: 'A4' }
      }

      const request = new NextRequest('http://localhost:3000/api/pdf/invoice', {
        method: 'POST',
        body: JSON.stringify(requestBody),
        headers: { 'Content-Type': 'application/json' }
      })

      const mockPDFBuffer = Buffer.from('mock pdf content')
      const mockPDFInstance = mockPDFGenerator.getInstance()
      mockPDFInstance.generateInvoicePDF.mockResolvedValue(mockPDFBuffer)

      const response = await invoicePOST(request)

      expect(response.status).toBe(200)
      expect(response.headers.get('Content-Type')).toBe('application/pdf')
      expect(response.headers.get('Content-Disposition')).toContain('invoice_INV-001.pdf')
      expect(mockPDFInstance.generateInvoicePDF).toHaveBeenCalledWith(
        mockInvoiceData,
        { format: 'A4' }
      )
    })

    it('should return 400 for missing invoice number', async () => {
      const requestBody = {
        invoiceData: {
          ...mockInvoiceData,
          invoiceNumber: undefined
        }
      }

      const request = new NextRequest('http://localhost:3000/api/pdf/invoice', {
        method: 'POST',
        body: JSON.stringify(requestBody),
        headers: { 'Content-Type': 'application/json' }
      })

      const response = await invoicePOST(request)

      expect(response.status).toBe(400)
    })
  })

  describe('POST /api/pdf/report', () => {
    const mockReportData = {
      title: 'Monthly Sales Report',
      institutionName: 'Test Dairy Farm',
      dateRange: {
        from: '2024-01-01',
        to: '2024-01-31'
      },
      data: [
        { Product: 'Milk', Quantity: 1000, Revenue: 5500 },
        { Product: 'Cheese', Quantity: 50, Revenue: 1250 }
      ],
      summary: {
        'Total Products': 2,
        'Total Quantity': 1050,
        'Total Revenue': 6750
      }
    }

    it('should generate report PDF successfully', async () => {
      const requestBody = {
        reportData: mockReportData,
        options: { format: 'A4', orientation: 'landscape' }
      }

      const request = new NextRequest('http://localhost:3000/api/pdf/report', {
        method: 'POST',
        body: JSON.stringify(requestBody),
        headers: { 'Content-Type': 'application/json' }
      })

      const mockPDFBuffer = Buffer.from('mock pdf content')
      const mockPDFInstance = mockPDFGenerator.getInstance()
      mockPDFInstance.generateReportPDF.mockResolvedValue(mockPDFBuffer)

      const response = await reportPOST(request)

      expect(response.status).toBe(200)
      expect(response.headers.get('Content-Type')).toBe('application/pdf')
      expect(response.headers.get('Content-Disposition')).toContain('report_Monthly_Sales_Report.pdf')
      expect(mockPDFInstance.generateReportPDF).toHaveBeenCalledWith(
        mockReportData,
        { format: 'A4', orientation: 'landscape' }
      )
    })

    it('should save report PDF to media when requested', async () => {
      const requestBody = {
        reportData: mockReportData,
        saveToMedia: true,
        institutionId: 'inst-1',
        actorId: 'user-1'
      }

      const request = new NextRequest('http://localhost:3000/api/pdf/report', {
        method: 'POST',
        body: JSON.stringify(requestBody),
        headers: { 'Content-Type': 'application/json' }
      })

      const mockPDFBuffer = Buffer.from('mock pdf content')
      const mockPDFInstance = mockPDFGenerator.getInstance()
      mockPDFInstance.generateReportPDF.mockResolvedValue(mockPDFBuffer)

      const mockMediaResult = {
        id: 'media-1',
        path: 'documents/report.pdf',
        hash: 'mock-hash',
        url: '/api/media/media-1'
      }

      const mockMediaInstance = mockMediaService.getInstance()
      mockMediaInstance.uploadFile.mockResolvedValue(mockMediaResult)

      const response = await reportPOST(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toEqual({
        success: true,
        pdfSize: mockPDFBuffer.length,
        media: mockMediaResult
      })
    })

    it('should return 400 for missing required fields', async () => {
      const requestBody = {
        reportData: {
          // Missing required fields
        }
      }

      const request = new NextRequest('http://localhost:3000/api/pdf/report', {
        method: 'POST',
        body: JSON.stringify(requestBody),
        headers: { 'Content-Type': 'application/json' }
      })

      const response = await reportPOST(request)

      expect(response.status).toBe(400)
    })
  })
})