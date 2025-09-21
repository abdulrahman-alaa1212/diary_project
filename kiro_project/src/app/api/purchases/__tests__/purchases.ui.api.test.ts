/**
 * API Integration tests for Purchase Management UI
 * Tests the API endpoints used by the purchase management interface
 */

import { describe, it, expect, beforeEach } from '@jest/globals'
import { NextRequest } from 'next/server'
import { GET, POST } from '../route'
import { POST as receivePost } from '../[id]/receive/route'
import { POST as paymentPost } from '../[id]/payment/route'
import { GET as getById } from '../[id]/route'
import InstitutionService from '@/services/institution'
import SupplierService from '@/services/supplier'
import ProductService from '@/services/product'
import PurchaseService from '@/services/purchase'

describe('Purchase Management UI API Tests', () => {
  let institutionId: string
  let supplierId: string
  let productId: string

  beforeEach(async () => {
    // Create test data with unique name
    const institution = await InstitutionService.create({
      name: `Test Factory ${Date.now()}-${Math.random()}`,
      type: 'factory',
      metadata: {}
    })
    institutionId = institution.id

    const supplier = await SupplierService.create({
      institution_id: institutionId,
      name: 'Test Supplier',
      contact: { phone: '123456789' },
      credit_limit: 10000
    })
    supplierId = supplier.id

    const product = await ProductService.create({
      institution_id: institutionId,
      name: 'Raw Milk',
      category: 'raw_milk',
      unit: 'liter',
      price_per_unit: 5.0
    })
    productId = product.id
  })

  describe('GET /api/purchases - Purchase Listing', () => {
    beforeEach(async () => {
      // Create test purchases
      await PurchaseService.create({
        institution_id: institutionId,
        supplier_id: supplierId,
        date: '2024-01-15',
        items: [{ product_id: productId, qty: 100, unit_price: 5.0 }]
      })

      await PurchaseService.create({
        institution_id: institutionId,
        supplier_id: supplierId,
        date: '2024-01-20',
        items: [{ product_id: productId, qty: 200, unit_price: 5.5 }]
      })
    })

    it('should fetch purchases for institution', async () => {
      const request = new NextRequest(`http://localhost/api/purchases?institution_id=${institutionId}`)
      const response = await GET(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toHaveLength(2)
      expect(data.data[0]).toHaveProperty('supplier_name')
      expect(data.data[0]).toHaveProperty('items_count')
    })

    it('should filter purchases by supplier', async () => {
      const request = new NextRequest(`http://localhost/api/purchases?institution_id=${institutionId}&supplier_id=${supplierId}`)
      const response = await GET(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toHaveLength(2)
      data.data.forEach((purchase: any) => {
        expect(purchase.supplier_id).toBe(supplierId)
      })
    })

    it('should filter purchases by status', async () => {
      const request = new NextRequest(`http://localhost/api/purchases?institution_id=${institutionId}&status=pending`)
      const response = await GET(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      data.data.forEach((purchase: any) => {
        expect(purchase.status).toBe('pending')
      })
    })

    it('should filter purchases by date range', async () => {
      const request = new NextRequest(`http://localhost/api/purchases?institution_id=${institutionId}&date_from=2024-01-16&date_to=2024-01-25`)
      const response = await GET(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toHaveLength(1)
      expect(data.data[0].date).toBe('2024-01-20')
    })

    it('should search purchases', async () => {
      const request = new NextRequest(`http://localhost/api/purchases?institution_id=${institutionId}&search=Test`)
      const response = await GET(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toHaveLength(2)
    })

    it('should require institution_id', async () => {
      const request = new NextRequest('http://localhost/api/purchases')
      const response = await GET(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })
  })

  describe('POST /api/purchases - Purchase Creation', () => {
    it('should create a new purchase', async () => {
      const purchaseData = {
        institution_id: institutionId,
        supplier_id: supplierId,
        date: '2024-01-15',
        items: [
          {
            product_id: productId,
            qty: 100,
            unit_price: 5.0
          }
        ]
      }

      const request = new NextRequest('http://localhost/api/purchases', {
        method: 'POST',
        body: JSON.stringify(purchaseData),
        headers: { 'Content-Type': 'application/json' }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(201)
      expect(data.success).toBe(true)
      expect(data.data.total).toBe(500)
      expect(data.data.status).toBe('pending')
      expect(data.data.items).toHaveLength(1)
    })

    it('should validate purchase data', async () => {
      const invalidData = {
        institution_id: institutionId,
        supplier_id: '',
        date: '',
        items: []
      }

      const request = new NextRequest('http://localhost/api/purchases', {
        method: 'POST',
        body: JSON.stringify(invalidData),
        headers: { 'Content-Type': 'application/json' }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
      expect(data.error.details.errors).toContain('Supplier is required')
    })
  })

  describe('GET /api/purchases/[id] - Purchase Details', () => {
    let purchaseId: string

    beforeEach(async () => {
      const purchase = await PurchaseService.create({
        institution_id: institutionId,
        supplier_id: supplierId,
        date: '2024-01-15',
        items: [
          { product_id: productId, qty: 100, unit_price: 5.0 },
          { product_id: productId, qty: 50, unit_price: 5.5 }
        ]
      })
      purchaseId = purchase.id
    })

    it('should fetch purchase details with items', async () => {
      const request = new NextRequest(`http://localhost/api/purchases/${purchaseId}`)
      const response = await getById(request, { params: { id: purchaseId } })
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.supplier_name).toBe('Test Supplier')
      expect(data.data.items).toHaveLength(2)
      expect(data.data.items[0]).toHaveProperty('product_name')
    })

    it('should return 404 for non-existent purchase', async () => {
      const request = new NextRequest('http://localhost/api/purchases/non-existent')
      const response = await getById(request, { params: { id: 'non-existent' } })
      const data = await response.json()

      expect(response.status).toBe(404)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('PURCHASE_NOT_FOUND')
    })
  })

  describe('POST /api/purchases/[id]/receive - Mark as Received', () => {
    let purchaseId: string

    beforeEach(async () => {
      const purchase = await PurchaseService.create({
        institution_id: institutionId,
        supplier_id: supplierId,
        date: '2024-01-15',
        items: [{ product_id: productId, qty: 100, unit_price: 5.0 }]
      })
      purchaseId = purchase.id
    })

    it('should mark purchase as received', async () => {
      const request = new NextRequest(`http://localhost/api/purchases/${purchaseId}/receive`, {
        method: 'POST'
      })

      const response = await receivePost(request, { params: { id: purchaseId } })
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.status).toBe('received')
      expect(data.data.received_at).toBeDefined()
    })

    it('should prevent marking already received purchase', async () => {
      // Mark as received first
      await PurchaseService.markReceived(purchaseId)

      const request = new NextRequest(`http://localhost/api/purchases/${purchaseId}/receive`, {
        method: 'POST'
      })

      const response = await receivePost(request, { params: { id: purchaseId } })
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.message).toContain('already marked as received')
    })
  })

  describe('POST /api/purchases/[id]/payment - Record Payment', () => {
    let purchaseId: string

    beforeEach(async () => {
      const purchase = await PurchaseService.create({
        institution_id: institutionId,
        supplier_id: supplierId,
        date: '2024-01-15',
        items: [{ product_id: productId, qty: 100, unit_price: 5.0 }]
      })
      purchaseId = purchase.id
    })

    it('should record payment', async () => {
      const request = new NextRequest(`http://localhost/api/purchases/${purchaseId}/payment`, {
        method: 'POST',
        body: JSON.stringify({ amount: 200 }),
        headers: { 'Content-Type': 'application/json' }
      })

      const response = await paymentPost(request, { params: { id: purchaseId } })
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.paid).toBe(200)
      expect(data.data.status).toBe('partially_paid')
    })

    it('should validate payment amount', async () => {
      const request = new NextRequest(`http://localhost/api/purchases/${purchaseId}/payment`, {
        method: 'POST',
        body: JSON.stringify({ amount: 0 }),
        headers: { 'Content-Type': 'application/json' }
      })

      const response = await paymentPost(request, { params: { id: purchaseId } })
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })

    it('should prevent overpayment', async () => {
      const request = new NextRequest(`http://localhost/api/purchases/${purchaseId}/payment`, {
        method: 'POST',
        body: JSON.stringify({ amount: 600 }),
        headers: { 'Content-Type': 'application/json' }
      })

      const response = await paymentPost(request, { params: { id: purchaseId } })
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.message).toContain('exceeds purchase total')
    })
  })
})