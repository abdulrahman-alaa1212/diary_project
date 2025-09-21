import { NextRequest } from 'next/server'
import { GET, POST } from '../route'
import { POST as receivePost } from '../[id]/receive/route'
import { POST as paymentPost } from '../[id]/payment/route'
import { createTables } from '@/lib/database'
import db from '@/lib/database'

// Test data setup
const testInstitutionId = 'test-institution-api'
const testSupplierId = 'test-supplier-api'
const testProductId = 'test-product-api'

beforeAll(() => {
  createTables()
  
  // Clean up any existing test data
  try {
    db.prepare('DELETE FROM purchase_items WHERE purchase_id IN (SELECT id FROM purchases WHERE institution_id = ?)').run(testInstitutionId)
    db.prepare('DELETE FROM purchases WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM accounts_payable WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM inventory_movements WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM inventory_batches WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM products WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM suppliers WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM institutions WHERE id = ?').run(testInstitutionId)
  } catch (error) {
    // Ignore cleanup errors
  }
  
  // Insert test data
  db.prepare(`
    INSERT OR REPLACE INTO institutions (id, name, type, metadata)
    VALUES (?, ?, ?, ?)
  `).run(testInstitutionId, 'Test Institution API', 'factory', '{}')
  
  db.prepare(`
    INSERT OR REPLACE INTO suppliers (id, institution_id, name, contact, credit_limit, balance)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(testSupplierId, testInstitutionId, 'Test Supplier API', '{}', 10000, 0)
  
  db.prepare(`
    INSERT OR REPLACE INTO products (id, institution_id, name, category, unit, price_per_unit)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(testProductId, testInstitutionId, 'Test Product API', 'raw_milk', 'liter', 5.0)
})

afterAll(() => {
  // Clean up test data
  try {
    db.prepare('DELETE FROM purchase_items WHERE purchase_id IN (SELECT id FROM purchases WHERE institution_id = ?)').run(testInstitutionId)
    db.prepare('DELETE FROM purchases WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM accounts_payable WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM inventory_movements WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM inventory_batches WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM products WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM suppliers WHERE institution_id = ?').run(testInstitutionId)
    db.prepare('DELETE FROM institutions WHERE id = ?').run(testInstitutionId)
  } catch (error) {
    // Ignore cleanup errors
  }
})

beforeEach(() => {
  // Clean up purchase data before each test
  db.prepare('DELETE FROM purchase_items WHERE purchase_id IN (SELECT id FROM purchases WHERE institution_id = ?)').run(testInstitutionId)
  db.prepare('DELETE FROM purchases WHERE institution_id = ?').run(testInstitutionId)
  db.prepare('DELETE FROM accounts_payable WHERE institution_id = ?').run(testInstitutionId)
  db.prepare('DELETE FROM inventory_movements WHERE institution_id = ?').run(testInstitutionId)
  db.prepare('DELETE FROM inventory_batches WHERE institution_id = ?').run(testInstitutionId)
  
  // Reset supplier balance
  db.prepare('UPDATE suppliers SET balance = 0 WHERE id = ?').run(testSupplierId)
})

describe('Purchases API', () => {
  describe('POST /api/purchases', () => {
    it('should create purchase successfully', async () => {
      const requestBody = {
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [
          { product_id: testProductId, qty: 100, unit_price: 5.0 }
        ]
      }

      const request = new NextRequest('http://localhost:3000/api/purchases', {
        method: 'POST',
        body: JSON.stringify(requestBody),
        headers: { 'Content-Type': 'application/json' }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(201)
      expect(data.success).toBe(true)
      expect(data.data.total).toBe(500)
      expect(data.data.items).toHaveLength(1)
    })

    it('should return validation error for missing fields', async () => {
      const requestBody = {
        institution_id: '',
        supplier_id: '',
        date: '',
        items: []
      }

      const request = new NextRequest('http://localhost:3000/api/purchases', {
        method: 'POST',
        body: JSON.stringify(requestBody),
        headers: { 'Content-Type': 'application/json' }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })
  })

  describe('GET /api/purchases', () => {
    beforeEach(async () => {
      // Create test purchases
      const requestBody = {
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [
          { product_id: testProductId, qty: 100, unit_price: 5.0 }
        ]
      }

      const request = new NextRequest('http://localhost:3000/api/purchases', {
        method: 'POST',
        body: JSON.stringify(requestBody),
        headers: { 'Content-Type': 'application/json' }
      })

      await POST(request)
    })

    it('should return purchases for institution', async () => {
      const url = new URL('http://localhost:3000/api/purchases')
      url.searchParams.set('institution_id', testInstitutionId)

      const request = new NextRequest(url.toString())
      const response = await GET(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toHaveLength(1)
      expect(data.data[0].supplier_name).toBe('Test Supplier API')
    })

    it('should return error for missing institution_id', async () => {
      const request = new NextRequest('http://localhost:3000/api/purchases')
      const response = await GET(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })
  })

  describe('POST /api/purchases/[id]/receive', () => {
    let purchaseId: string

    beforeEach(async () => {
      // Create a purchase first
      const requestBody = {
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [
          { product_id: testProductId, qty: 100, unit_price: 5.0 }
        ]
      }

      const request = new NextRequest('http://localhost:3000/api/purchases', {
        method: 'POST',
        body: JSON.stringify(requestBody),
        headers: { 'Content-Type': 'application/json' }
      })

      const response = await POST(request)
      const data = await response.json()
      purchaseId = data.data.id
    })

    it('should mark purchase as received', async () => {
      const request = new NextRequest(`http://localhost:3000/api/purchases/${purchaseId}/receive`, {
        method: 'POST'
      })

      const response = await receivePost(request, { params: { id: purchaseId } })
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.status).toBe('received')
      expect(data.data.received_at).toBeDefined()
    })

    it('should return error for non-existent purchase', async () => {
      const request = new NextRequest('http://localhost:3000/api/purchases/non-existent/receive', {
        method: 'POST'
      })

      const response = await receivePost(request, { params: { id: 'non-existent' } })
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
    })
  })

  describe('POST /api/purchases/[id]/payment', () => {
    let purchaseId: string

    beforeEach(async () => {
      // Create a purchase first
      const requestBody = {
        institution_id: testInstitutionId,
        supplier_id: testSupplierId,
        date: '2024-01-01',
        items: [
          { product_id: testProductId, qty: 100, unit_price: 5.0 }
        ]
      }

      const request = new NextRequest('http://localhost:3000/api/purchases', {
        method: 'POST',
        body: JSON.stringify(requestBody),
        headers: { 'Content-Type': 'application/json' }
      })

      const response = await POST(request)
      const data = await response.json()
      purchaseId = data.data.id
    })

    it('should record payment successfully', async () => {
      const requestBody = { amount: 200 }

      const request = new NextRequest(`http://localhost:3000/api/purchases/${purchaseId}/payment`, {
        method: 'POST',
        body: JSON.stringify(requestBody),
        headers: { 'Content-Type': 'application/json' }
      })

      const response = await paymentPost(request, { params: { id: purchaseId } })
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.paid).toBe(200)
      expect(data.data.status).toBe('partially_paid')
    })

    it('should return error for invalid amount', async () => {
      const requestBody = { amount: 0 }

      const request = new NextRequest(`http://localhost:3000/api/purchases/${purchaseId}/payment`, {
        method: 'POST',
        body: JSON.stringify(requestBody),
        headers: { 'Content-Type': 'application/json' }
      })

      const response = await paymentPost(request, { params: { id: purchaseId } })
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })
  })
})