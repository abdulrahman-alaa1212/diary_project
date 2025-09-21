import puppeteer, { Browser, Page } from 'puppeteer'
import path from 'path'
import fs from 'fs'
import { generateId } from '@/lib/utils'
import { DatabaseError } from '@/lib/database'

export interface PDFGenerationOptions {
  format?: 'A4' | 'A5' | 'Letter'
  orientation?: 'portrait' | 'landscape'
  margin?: {
    top?: string
    right?: string
    bottom?: string
    left?: string
  }
  displayHeaderFooter?: boolean
  headerTemplate?: string
  footerTemplate?: string
  printBackground?: boolean
}

export interface ReceiptData {
  id: string
  type: 'purchase' | 'sale' | 'production'
  institutionName: string
  date: string
  items: Array<{
    name: string
    quantity: number
    unit: string
    price: number
    total: number
  }>
  subtotal: number
  tax?: number
  total: number
  supplier?: {
    name: string
    contact?: string
  }
  customer?: {
    name: string
    contact?: string
  }
  notes?: string
  signature?: string
}

export interface InvoiceData extends ReceiptData {
  invoiceNumber: string
  dueDate?: string
  paymentTerms?: string
  billingAddress?: string
  shippingAddress?: string
}

export interface ReportData {
  title: string
  institutionName: string
  dateRange: {
    from: string
    to: string
  }
  data: any[]
  summary?: Record<string, any>
  charts?: Array<{
    type: 'bar' | 'line' | 'pie'
    title: string
    data: any[]
  }>
}

export class PDFGeneratorService {
  private static instance: PDFGeneratorService
  private browser: Browser | null = null
  private readonly TEMPLATES_DIR = path.join(process.cwd(), 'src', 'templates')

  private constructor() {
    this.ensureTemplatesDirectory()
  }

  public static getInstance(): PDFGeneratorService {
    if (!PDFGeneratorService.instance) {
      PDFGeneratorService.instance = new PDFGeneratorService()
    }
    return PDFGeneratorService.instance
  }

  private ensureTemplatesDirectory(): void {
    if (!fs.existsSync(this.TEMPLATES_DIR)) {
      fs.mkdirSync(this.TEMPLATES_DIR, { recursive: true })
    }
  }

  private async getBrowser(): Promise<Browser> {
    if (!this.browser) {
      this.browser = await puppeteer.launch({
        headless: 'new',
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--no-first-run',
          '--no-zygote',
          '--disable-gpu'
        ]
      })
    }
    return this.browser
  }

  private async createPage(): Promise<Page> {
    const browser = await this.getBrowser()
    const page = await browser.newPage()
    
    // Set viewport for consistent rendering
    await page.setViewport({ width: 1200, height: 800 })
    
    return page
  }

  private generateReceiptHTML(data: ReceiptData): string {
    const isRTL = true // Arabic support
    
    return `
    <!DOCTYPE html>
    <html dir="${isRTL ? 'rtl' : 'ltr'}" lang="${isRTL ? 'ar' : 'en'}">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>إيصال - ${data.id}</title>
      <style>
        * {
          margin: 0;
          padding: 0;
          box-sizing: border-box;
        }
        
        body {
          font-family: 'Arial', sans-serif;
          font-size: 12px;
          line-height: 1.4;
          color: #333;
          background: white;
        }
        
        .receipt {
          max-width: 800px;
          margin: 0 auto;
          padding: 20px;
          background: white;
        }
        
        .header {
          text-align: center;
          border-bottom: 2px solid #333;
          padding-bottom: 15px;
          margin-bottom: 20px;
        }
        
        .header h1 {
          font-size: 24px;
          font-weight: bold;
          margin-bottom: 5px;
        }
        
        .header .institution {
          font-size: 18px;
          color: #666;
          margin-bottom: 10px;
        }
        
        .receipt-info {
          display: flex;
          justify-content: space-between;
          margin-bottom: 20px;
          flex-wrap: wrap;
        }
        
        .receipt-info div {
          flex: 1;
          min-width: 200px;
        }
        
        .receipt-info strong {
          display: inline-block;
          width: 100px;
        }
        
        .items-table {
          width: 100%;
          border-collapse: collapse;
          margin-bottom: 20px;
        }
        
        .items-table th,
        .items-table td {
          border: 1px solid #ddd;
          padding: 8px;
          text-align: ${isRTL ? 'right' : 'left'};
        }
        
        .items-table th {
          background-color: #f5f5f5;
          font-weight: bold;
        }
        
        .items-table .number {
          text-align: center;
        }
        
        .totals {
          margin-top: 20px;
          text-align: ${isRTL ? 'left' : 'right'};
        }
        
        .totals div {
          margin-bottom: 5px;
        }
        
        .totals .total {
          font-size: 16px;
          font-weight: bold;
          border-top: 2px solid #333;
          padding-top: 5px;
        }
        
        .footer {
          margin-top: 30px;
          border-top: 1px solid #ddd;
          padding-top: 15px;
          text-align: center;
          font-size: 10px;
          color: #666;
        }
        
        .signature {
          margin-top: 40px;
          display: flex;
          justify-content: space-between;
        }
        
        .signature div {
          text-align: center;
          width: 200px;
        }
        
        .signature-line {
          border-top: 1px solid #333;
          margin-top: 40px;
          padding-top: 5px;
        }
        
        .notes {
          margin-top: 20px;
          padding: 10px;
          background-color: #f9f9f9;
          border-radius: 4px;
        }
        
        @media print {
          body { margin: 0; }
          .receipt { margin: 0; padding: 15px; }
        }
      </style>
    </head>
    <body>
      <div class="receipt">
        <div class="header">
          <h1>${data.type === 'purchase' ? 'إيصال استلام' : data.type === 'sale' ? 'فاتورة بيع' : 'إيصال إنتاج'}</h1>
          <div class="institution">${data.institutionName}</div>
        </div>
        
        <div class="receipt-info">
          <div>
            <div><strong>رقم الإيصال:</strong> ${data.id}</div>
            <div><strong>التاريخ:</strong> ${data.date}</div>
            ${data.supplier ? `<div><strong>المورد:</strong> ${data.supplier.name}</div>` : ''}
            ${data.customer ? `<div><strong>العميل:</strong> ${data.customer.name}</div>` : ''}
          </div>
          <div>
            ${data.supplier?.contact ? `<div><strong>جهة الاتصال:</strong> ${data.supplier.contact}</div>` : ''}
            ${data.customer?.contact ? `<div><strong>جهة الاتصال:</strong> ${data.customer.contact}</div>` : ''}
          </div>
        </div>
        
        <table class="items-table">
          <thead>
            <tr>
              <th>البند</th>
              <th class="number">الكمية</th>
              <th>الوحدة</th>
              <th class="number">السعر</th>
              <th class="number">الإجمالي</th>
            </tr>
          </thead>
          <tbody>
            ${data.items.map(item => `
              <tr>
                <td>${item.name}</td>
                <td class="number">${item.quantity.toLocaleString()}</td>
                <td>${item.unit}</td>
                <td class="number">${item.price.toLocaleString()}</td>
                <td class="number">${item.total.toLocaleString()}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        
        <div class="totals">
          <div><strong>المجموع الفرعي:</strong> ${data.subtotal.toLocaleString()} جنيه</div>
          ${data.tax ? `<div><strong>الضريبة:</strong> ${data.tax.toLocaleString()} جنيه</div>` : ''}
          <div class="total"><strong>الإجمالي:</strong> ${data.total.toLocaleString()} جنيه</div>
        </div>
        
        ${data.notes ? `
          <div class="notes">
            <strong>ملاحظات:</strong><br>
            ${data.notes}
          </div>
        ` : ''}
        
        <div class="signature">
          <div>
            <div class="signature-line">توقيع المستلم</div>
          </div>
          <div>
            <div class="signature-line">توقيع المسؤول</div>
          </div>
        </div>
        
        <div class="footer">
          <div>تم إنشاء هذا الإيصال تلقائياً بواسطة نظام إدارة مزارع الألبان</div>
          <div>تاريخ الطباعة: ${new Date().toLocaleDateString('ar-EG')}</div>
        </div>
      </div>
    </body>
    </html>
    `
  }

  private generateInvoiceHTML(data: InvoiceData): string {
    const receiptHTML = this.generateReceiptHTML(data)
    
    // Enhance receipt HTML with invoice-specific elements
    return receiptHTML.replace(
      '<div class="receipt-info">',
      `<div class="receipt-info">
        <div>
          <div><strong>رقم الفاتورة:</strong> ${data.invoiceNumber}</div>
          ${data.dueDate ? `<div><strong>تاريخ الاستحقاق:</strong> ${data.dueDate}</div>` : ''}
          ${data.paymentTerms ? `<div><strong>شروط الدفع:</strong> ${data.paymentTerms}</div>` : ''}
        </div>
      `
    )
  }

  private generateReportHTML(data: ReportData): string {
    return `
    <!DOCTYPE html>
    <html dir="rtl" lang="ar">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${data.title}</title>
      <style>
        * {
          margin: 0;
          padding: 0;
          box-sizing: border-box;
        }
        
        body {
          font-family: 'Arial', sans-serif;
          font-size: 11px;
          line-height: 1.3;
          color: #333;
          background: white;
        }
        
        .report {
          max-width: 1000px;
          margin: 0 auto;
          padding: 20px;
        }
        
        .header {
          text-align: center;
          border-bottom: 2px solid #333;
          padding-bottom: 15px;
          margin-bottom: 20px;
        }
        
        .header h1 {
          font-size: 20px;
          font-weight: bold;
          margin-bottom: 5px;
        }
        
        .header .institution {
          font-size: 16px;
          color: #666;
          margin-bottom: 5px;
        }
        
        .header .date-range {
          font-size: 12px;
          color: #888;
        }
        
        .data-table {
          width: 100%;
          border-collapse: collapse;
          margin-bottom: 20px;
        }
        
        .data-table th,
        .data-table td {
          border: 1px solid #ddd;
          padding: 6px;
          text-align: right;
        }
        
        .data-table th {
          background-color: #f5f5f5;
          font-weight: bold;
        }
        
        .data-table .number {
          text-align: center;
        }
        
        .summary {
          background-color: #f9f9f9;
          padding: 15px;
          border-radius: 4px;
          margin-bottom: 20px;
        }
        
        .summary h3 {
          margin-bottom: 10px;
          color: #333;
        }
        
        .summary-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 10px;
        }
        
        .summary-item {
          display: flex;
          justify-content: space-between;
          padding: 5px 0;
          border-bottom: 1px solid #ddd;
        }
        
        .footer {
          margin-top: 30px;
          border-top: 1px solid #ddd;
          padding-top: 15px;
          text-align: center;
          font-size: 10px;
          color: #666;
        }
        
        @media print {
          body { margin: 0; }
          .report { margin: 0; padding: 15px; }
        }
      </style>
    </head>
    <body>
      <div class="report">
        <div class="header">
          <h1>${data.title}</h1>
          <div class="institution">${data.institutionName}</div>
          <div class="date-range">من ${data.dateRange.from} إلى ${data.dateRange.to}</div>
        </div>
        
        ${data.summary ? `
          <div class="summary">
            <h3>ملخص التقرير</h3>
            <div class="summary-grid">
              ${Object.entries(data.summary).map(([key, value]) => `
                <div class="summary-item">
                  <span>${key}:</span>
                  <strong>${typeof value === 'number' ? value.toLocaleString() : value}</strong>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
        
        ${data.data.length > 0 ? `
          <table class="data-table">
            <thead>
              <tr>
                ${Object.keys(data.data[0]).map(key => `<th>${key}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${data.data.map(row => `
                <tr>
                  ${Object.values(row).map(value => `
                    <td class="${typeof value === 'number' ? 'number' : ''}">
                      ${typeof value === 'number' ? value.toLocaleString() : value}
                    </td>
                  `).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : '<p>لا توجد بيانات لعرضها</p>'}
        
        <div class="footer">
          <div>تم إنشاء هذا التقرير تلقائياً بواسطة نظام إدارة مزارع الألبان</div>
          <div>تاريخ الإنشاء: ${new Date().toLocaleDateString('ar-EG')} ${new Date().toLocaleTimeString('ar-EG')}</div>
        </div>
      </div>
    </body>
    </html>
    `
  }

  public async generateReceiptPDF(
    data: ReceiptData,
    options: PDFGenerationOptions = {}
  ): Promise<Buffer> {
    let page: Page | null = null
    
    try {
      page = await this.createPage()
      const html = this.generateReceiptHTML(data)
      
      await page.setContent(html, { waitUntil: 'networkidle0' })
      
      const pdfBuffer = await page.pdf({
        format: options.format || 'A4',
        landscape: options.orientation === 'landscape',
        margin: options.margin || {
          top: '20mm',
          right: '15mm',
          bottom: '20mm',
          left: '15mm'
        },
        displayHeaderFooter: options.displayHeaderFooter || false,
        headerTemplate: options.headerTemplate || '',
        footerTemplate: options.footerTemplate || '',
        printBackground: options.printBackground !== false
      })
      
      return Buffer.from(pdfBuffer)
    } catch (error) {
      throw new DatabaseError('PDF_GENERATION_FAILED', `Failed to generate receipt PDF: ${error}`, {
        receiptId: data.id,
        type: data.type
      })
    } finally {
      if (page) {
        await page.close()
      }
    }
  }

  public async generateInvoicePDF(
    data: InvoiceData,
    options: PDFGenerationOptions = {}
  ): Promise<Buffer> {
    let page: Page | null = null
    
    try {
      page = await this.createPage()
      const html = this.generateInvoiceHTML(data)
      
      await page.setContent(html, { waitUntil: 'networkidle0' })
      
      const pdfBuffer = await page.pdf({
        format: options.format || 'A4',
        landscape: options.orientation === 'landscape',
        margin: options.margin || {
          top: '20mm',
          right: '15mm',
          bottom: '20mm',
          left: '15mm'
        },
        displayHeaderFooter: options.displayHeaderFooter || false,
        headerTemplate: options.headerTemplate || '',
        footerTemplate: options.footerTemplate || '',
        printBackground: options.printBackground !== false
      })
      
      return Buffer.from(pdfBuffer)
    } catch (error) {
      throw new DatabaseError('PDF_GENERATION_FAILED', `Failed to generate invoice PDF: ${error}`, {
        invoiceId: data.id,
        invoiceNumber: data.invoiceNumber
      })
    } finally {
      if (page) {
        await page.close()
      }
    }
  }

  public async generateReportPDF(
    data: ReportData,
    options: PDFGenerationOptions = {}
  ): Promise<Buffer> {
    let page: Page | null = null
    
    try {
      page = await this.createPage()
      const html = this.generateReportHTML(data)
      
      await page.setContent(html, { waitUntil: 'networkidle0' })
      
      const pdfBuffer = await page.pdf({
        format: options.format || 'A4',
        landscape: options.orientation === 'landscape',
        margin: options.margin || {
          top: '15mm',
          right: '10mm',
          bottom: '15mm',
          left: '10mm'
        },
        displayHeaderFooter: options.displayHeaderFooter || false,
        headerTemplate: options.headerTemplate || '',
        footerTemplate: options.footerTemplate || '',
        printBackground: options.printBackground !== false
      })
      
      return Buffer.from(pdfBuffer)
    } catch (error) {
      throw new DatabaseError('PDF_GENERATION_FAILED', `Failed to generate report PDF: ${error}`, {
        title: data.title
      })
    } finally {
      if (page) {
        await page.close()
      }
    }
  }

  public async cleanup(): Promise<void> {
    if (this.browser) {
      await this.browser.close()
      this.browser = null
    }
  }
}

export default PDFGeneratorService.getInstance()