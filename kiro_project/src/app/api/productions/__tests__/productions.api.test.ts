import { describe, it, expect, beforeEach, afterEach } from '@jest/globals'
import { NextRequest } from 'next/server'
import { GET, POST } from '../route'
import { POST as ExecuteProduction } from '../[id]/execute/route'
import { DELETE as CancelProduction } from '../[id]/route'
import { POST as ValidateInputs } from '../validate/route'
import InstitutionService from '@/services/institution'
import ProductService from '@/services/product'
import InventoryService from '@/services/inventory'
import db, { createTables } from '@/lib/database'

describe('/api/productions', () => {
  let institutionId: string
  let rawMilkProductId: string
  let cheeseProductId: string

  beforeEach(async () => {
    // Clean database in correct order to respect foreign key constraints
    createTables()
    db.exec('PRAGMA foreign_keys = OFF')
    db.exec('DELETE FROM audit_logs')
    db.exec('DELETE FROM productions')
    db.exec('DELETE FROM inventory_movements')
    db.exec('DELETE FROM inventory_batches')
    db.exec('DELETE FROM products')
    db.exec('DELETE FROM institutions')
    db.exec('PRAGMA foreign_keys = ON')

    // Create test data
    const institution = await InstitutionService.create({
      name: 'Test Dairy Factory',
      type: 'factory'
    })
    institutionId = institution.id

    const rawMilk = await ProductService.create({
      institution_id: institutionId,
      name: 'Raw Milk',
      category: 'raw_milk',
      unit: 'liters',
      price_per_unit: 1.50
    })
    rawMilkProductId = rawMilk.id

    const cheese = await ProductService.create({
      institution_id: institutionId,
      name: 'Cheese',
      category: 'cheese',
      unit: 'kg',
      price_per_unit: 15.00
    })
    cheeseProductId = cheese.id

    // Create inventory
    await InventoryService.createBatch(
      institutionId,
      rawMilkProductId,
      1000,
      'liters',
      '2024-01-15',
      'purchase',
      'test-purchase-1',
      1.20
    )
  })

  afterEach(() => {
    // Clean up in correct order to respect foreign key constraints
    db.exec('PRAGMA foreign_keys = OFF')
    db.exec('DELETE FROM audit_logs')
    db.exec('DELETE FROM productions')
    db.exec('DELETE FROM inventory_movements')
    db.exec('DELETE FROM inventory_batches')
    db.exec('DELETE FROM products')
    db.exec('DELETE FROM institutions')
    db.exec('PRAGMA foreign_keys = ON')
  })

  describe('GET /api/productions', () => {
    it('should return productions for institution', async () => {
      const url = `http://localhost:3000/api/productions?institution_id=${institutionId}`
      const request = new NextRequest(url)

      const response = await GET(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.productions).toBeDefined()
      expect(data.data.total).toBeDefined()
    })

    it('should return 400 when institution_id is missing', async () => {
      const url = 'http://localhost:3000/api/productions'
      const request = new NextRequest(url)

      const response = await GET(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('MISSING_INSTITUTION_ID')
    })

    it('should filter productions by status', async () => {
      const url = `http://localhost:3000/api/productions?institution_id=${institutionId}&status=completed`
      const request = new NextRequest(url)

      const response = await GET(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
    })
  })

  describe('POST /api/productions', () => {
    it('should create a new production', async () => {
      const productionData = {
        institution_id: institutionId,
        date: '2024-01-16',
        product_id: cheeseProductId,
        inputs: [
          { product_id: rawMilkProductId, qty: 100 }
        ],
        output_qty: 15,
        unit: 'kg'
      }

      const request = new NextRequest('http://localhost:3000/api/productions', {
        method: 'POST',
        body: JSON.stringify(productionData),
        headers: {
          'Content-Type': 'application/json',
          'x-actor-id': 'test-user'
        }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(201)
      expect(data.success).toBe(true)
      expect(data.data.id).toBeDefined()
      expect(data.data.status).toBe('planned')
      expect(data.data.output_qty).toBe(15)
    })

    it('should return 400 for missing required fields', async () => {
      const productionData = {
        institution_id: institutionId,
        date: '2024-01-16'
        // Missing required fields
      }

      const request = new NextRequest('http://localhost:3000/api/productions', {
        method: 'POST',
        body: JSON.stringify(productionData),
        headers: { 'Content-Type': 'application/json' }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })

    it('should return 400 for invalid inputs', async () => {
      const productionData = {
        institution_id: institutionId,
        date: '2024-01-16',
        product_id: cheeseProductId,
        inputs: [], // Empty inputs
        output_qty: 15,
        unit: 'kg'
      }

      const request = new NextRequest('http://localhost:3000/api/productions', {
        method: 'POST',
        body: JSON.stringify(productionData),
        headers: { 'Content-Type': 'application/json' }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })

    it('should return 400 for zero output quantity', async () => {
      const productionData = {
        institution_id: institutionId,
        date: '2024-01-16',
        product_id: cheeseProductId,
        inputs: [{ product_id: rawMilkProductId, qty: 100 }],
        output_qty: 0, // Invalid
        unit: 'kg'
      }

      const request = new NextRequest('http://localhost:3000/api/productions', {
        method: 'POST',
        body: JSON.stringify(productionData),
        headers: { 'Content-Type': 'application/json' }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })

    it('should handle insufficient inventory error', async () => {
      const productionData = {
        institution_id: institutionId,
        date: '2024-01-16',
        product_id: cheeseProductId,
        inputs: [
          { product_id: rawMilkProductId, qty: 2000 } // More than available
        ],
        output_qty: 200,
        unit: 'kg'
      }

      const request = new NextRequest('http://localhost:3000/api/productions', {
        method: 'POST',
        body: JSON.stringify(productionData),
        headers: { 'Content-Type': 'application/json' }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.message).toContain('Insufficient inventory')
    })
  })

  describe('POST /api/productions/validate', () => {
    it('should validate sufficient inputs', async () => {
      const validationData = {
        institution_id: institutionId,
        inputs: [
          { product_id: rawMilkProductId, qty: 100 }
        ]
      }

      const request = new NextRequest('http://localhost:3000/api/productions/validate', {
        method: 'POST',
        body: JSON.stringify(validationData),
        headers: { 'Content-Type': 'application/json' }
      })

      const response = await ValidateInputs(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.valid).toBe(true)
      expect(data.data.issues).toHaveLength(0)
    })

    it('should identify insufficient inputs', async () => {
      const validationData = {
        institution_id: institutionId,
        inputs: [
          { product_id: rawMilkProductId, qty: 2000 } // More than available
        ]
      }

      const request = new NextRequest('http://localhost:3000/api/productions/validate', {
        method: 'POST',
        body: JSON.stringify(validationData),
        headers: { 'Content-Type': 'application/json' }
      })

      const response = await ValidateInputs(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.valid).toBe(false)
      expect(data.data.issues).toHaveLength(1)
      expect(data.data.issues[0].shortage).toBe(1000)
    })

    it('should return 400 for missing fields', async () => {
      const validationData = {
        institution_id: institutionId
        // Missing inputs
      }

      const request = new NextRequest('http://localhost:3000/api/productions/validate', {
        method: 'POST',
        body: JSON.stringify(validationData),
        headers: { 'Content-Type': 'application/json' }
      })

      const response = await ValidateInputs(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })
  })

  describe('POST /api/productions/[id]/execute', () => {
    it('should execute a planned production', async () => {
      // First create a production
      const productionData = {
        institution_id: institutionId,
        date: '2024-01-16',
        product_id: cheeseProductId,
        inputs: [{ product_id: rawMilkProductId, qty: 100 }],
        output_qty: 15,
        unit: 'kg'
      }

      const createRequest = new NextRequest('http://localhost:3000/api/productions', {
        method: 'POST',
        body: JSON.stringify(productionData),
        headers: { 'Content-Type': 'application/json' }
      })

      const createResponse = await POST(createRequest)
      const createData = await createResponse.json()
      const productionId = createData.data.id

      // Execute the production
      const executeRequest = new NextRequest(`http://localhost:3000/api/productions/${productionId}/execute`, {
        method: 'POST',
        headers: { 'x-actor-id': 'test-user' }
      })

      const response = await ExecuteProduction(executeRequest, { params: { id: productionId } })
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.status).toBe('completed')
    })

    it('should return 404 for non-existent production', async () => {
      const request = new NextRequest('http://localhost:3000/api/productions/invalid-id/execute', {
        method: 'POST'
      })

      const response = await ExecuteProduction(request, { params: { id: 'invalid-id' } })
      const data = await response.json()

      expect(response.status).toBe(404)
      expect(data.success).toBe(false)
    })
  })

  describe('DELETE /api/productions/[id]', () => {
    it('should cancel a production', async () => {
      // First create a production
      const productionData = {
        institution_id: institutionId,
        date: '2024-01-16',
        product_id: cheeseProductId,
        inputs: [{ product_id: rawMilkProductId, qty: 100 }],
        output_qty: 15,
        unit: 'kg'
      }

      const createRequest = new NextRequest('http://localhost:3000/api/productions', {
        method: 'POST',
        body: JSON.stringify(productionData),
        headers: { 'Content-Type': 'application/json' }
      })

      const createResponse = await POST(createRequest)
      const createData = await createResponse.json()
      const productionId = createData.data.id

      // Cancel the production
      const cancelRequest = new NextRequest(
        `http://localhost:3000/api/productions/${productionId}?reason=Test cancellation`,
        {
          method: 'DELETE',
          headers: { 'x-actor-id': 'test-user' }
        }
      )

      const response = await CancelProduction(cancelRequest, { params: { id: productionId } })
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.status).toBe('cancelled')
    })

    it('should return 404 for non-existent production', async () => {
      const request = new NextRequest('http://localhost:3000/api/productions/invalid-id', {
        method: 'DELETE'
      })

      const response = await CancelProduction(request, { params: { id: 'invalid-id' } })
      const data = await response.json()

      expect(response.status).toBe(404)
      expect(data.success).toBe(false)
    })
  })
})