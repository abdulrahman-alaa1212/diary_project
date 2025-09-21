// Mock puppeteer first
jest.mock('puppeteer')

import PDFGeneratorService, { ReceiptData, InvoiceData, ReportData } from '../pdf-generator'
import puppeteer from 'puppeteer'

const mockPuppeteer = puppeteer as jest.Mocked<typeof puppeteer>

describe('PDFGeneratorService', () => {
  let pdfGenerator: PDFGeneratorService
  let mockBrowser: any
  let mockPage: any

  beforeEach(() => {
    jest.clearAllMocks()
    
    // Mock page methods
    mockPage = {
      setViewport: jest.fn(),
      setContent: jest.fn(),
      pdf: jest.fn().mockResolvedValue(Buffer.from('mock pdf content')),
      close: jest.fn()
    }

    // Mock browser methods
    mockBrowser = {
      newPage: jest.fn().mockResolvedValue(mockPage),
      close: jest.fn()
    }

    // Mock puppeteer launch
    mockPuppeteer.launch.mockResolvedValue(mockBrowser)

    // Create a new instance for testing
    pdfGenerator = PDFGeneratorService.getInstance()
  })

  describe('generateReceiptPDF', () => {
    const mockReceiptData: ReceiptData = {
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
      const result = await pdfGenerator.generateReceiptPDF(mockReceiptData)

      expect(result).toBeInstanceOf(Buffer)
      expect(mockBrowser.newPage).toHaveBeenCalled()
      expect(mockPage.setViewport).toHaveBeenCalledWith({ width: 1200, height: 800 })
      expect(mockPage.setContent).toHaveBeenCalledWith(
        expect.stringContaining('إيصال استلام'),
        { waitUntil: 'networkidle0' }
      )
      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          format: 'A4',
          landscape: false,
          printBackground: true
        })
      )
      expect(mockPage.close).toHaveBeenCalled()
    })

    it('should handle custom PDF options', async () => {
      const options = {
        format: 'A5' as const,
        orientation: 'landscape' as const,
        margin: {
          top: '10mm',
          right: '10mm',
          bottom: '10mm',
          left: '10mm'
        }
      }

      await pdfGenerator.generateReceiptPDF(mockReceiptData, options)

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          format: 'A5',
          landscape: true,
          margin: options.margin
        })
      )
    })

    it('should generate Arabic receipt content', async () => {
      await pdfGenerator.generateReceiptPDF(mockReceiptData)

      const htmlContent = mockPage.setContent.mock.calls[0][0]
      expect(htmlContent).toContain('dir="rtl"')
      expect(htmlContent).toContain('lang="ar"')
      expect(htmlContent).toContain('إيصال استلام')
      expect(htmlContent).toContain('Test Dairy Farm')
      expect(htmlContent).toContain('Local Farmer')
    })

    it('should handle different receipt types', async () => {
      const saleReceiptData = { ...mockReceiptData, type: 'sale' as const }
      await pdfGenerator.generateReceiptPDF(saleReceiptData)

      const htmlContent = mockPage.setContent.mock.calls[0][0]
      expect(htmlContent).toContain('فاتورة بيع')
    })

    it('should handle errors gracefully', async () => {
      mockPage.pdf.mockRejectedValue(new Error('PDF generation failed'))

      await expect(
        pdfGenerator.generateReceiptPDF(mockReceiptData)
      ).rejects.toThrow('Failed to generate receipt PDF')

      expect(mockPage.close).toHaveBeenCalled()
    })
  })

  describe('generateInvoicePDF', () => {
    const mockInvoiceData: InvoiceData = {
      id: 'invoice-1',
      type: 'sale',
      institutionName: 'Test Dairy Farm',
      date: '2024-01-01',
      invoiceNumber: 'INV-001',
      dueDate: '2024-01-15',
      paymentTerms: 'Net 15',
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
      const result = await pdfGenerator.generateInvoicePDF(mockInvoiceData)

      expect(result).toBeInstanceOf(Buffer)
      expect(mockPage.setContent).toHaveBeenCalled()
      
      const htmlContent = mockPage.setContent.mock.calls[0][0]
      expect(htmlContent).toContain('INV-001')
      expect(htmlContent).toContain('2024-01-15')
      expect(htmlContent).toContain('Net 15')
    })
  })

  describe('generateReportPDF', () => {
    const mockReportData: ReportData = {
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
      const result = await pdfGenerator.generateReportPDF(mockReportData)

      expect(result).toBeInstanceOf(Buffer)
      expect(mockPage.setContent).toHaveBeenCalled()
      
      const htmlContent = mockPage.setContent.mock.calls[0][0]
      expect(htmlContent).toContain('Monthly Sales Report')
      expect(htmlContent).toContain('Test Dairy Farm')
      expect(htmlContent).toContain('2024-01-01')
      expect(htmlContent).toContain('2024-01-31')
      expect(htmlContent).toContain('Total Products')
      expect(htmlContent).toContain('6750')
    })

    it('should handle empty data gracefully', async () => {
      const emptyReportData = {
        ...mockReportData,
        data: [],
        summary: undefined
      }

      await pdfGenerator.generateReportPDF(emptyReportData)

      const htmlContent = mockPage.setContent.mock.calls[0][0]
      expect(htmlContent).toContain('لا توجد بيانات لعرضها')
    })

    it('should format numbers correctly in Arabic locale', async () => {
      await pdfGenerator.generateReportPDF(mockReportData)

      const htmlContent = mockPage.setContent.mock.calls[0][0]
      // Check that numbers are formatted (toLocaleString is called)
      expect(htmlContent).toContain('1,000')
      expect(htmlContent).toContain('5,500')
    })
  })

  describe('cleanup', () => {
    it('should close browser on cleanup', async () => {
      // Trigger browser creation
      await pdfGenerator.generateReceiptPDF({
        id: 'test',
        type: 'purchase',
        institutionName: 'Test',
        date: '2024-01-01',
        items: [],
        subtotal: 0,
        total: 0
      })

      await pdfGenerator.cleanup()

      expect(mockBrowser.close).toHaveBeenCalled()
    })

    it('should handle cleanup when no browser exists', async () => {
      await expect(pdfGenerator.cleanup()).resolves.not.toThrow()
    })
  })

  describe('error handling', () => {
    it('should handle browser launch failure', async () => {
      mockPuppeteer.launch.mockRejectedValue(new Error('Browser launch failed'))

      await expect(
        pdfGenerator.generateReceiptPDF({
          id: 'test',
          type: 'purchase',
          institutionName: 'Test',
          date: '2024-01-01',
          items: [],
          subtotal: 0,
          total: 0
        })
      ).rejects.toThrow('Failed to generate receipt PDF')
    })

    it('should handle page creation failure', async () => {
      mockBrowser.newPage.mockRejectedValue(new Error('Page creation failed'))

      await expect(
        pdfGenerator.generateReceiptPDF({
          id: 'test',
          type: 'purchase',
          institutionName: 'Test',
          date: '2024-01-01',
          items: [],
          subtotal: 0,
          total: 0
        })
      ).rejects.toThrow('Failed to generate receipt PDF')
    })
  })
})