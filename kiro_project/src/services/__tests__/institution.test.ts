// Using Jest testing framework
import { InstitutionService, InstitutionValidationService } from '../institution'
import { DatabaseService, createTables } from '@/lib/database'
import { CreateInstitutionRequest, Institution } from '@/types'
import fs from 'fs'
import path from 'path'

// Mock the audit service to avoid circular dependencies in tests
jest.mock('../audit', () => ({
  AuditService: {
    logAction: jest.fn().mockResolvedValue('mock-audit-id')
  }
}))

// Test database path
const TEST_DB_PATH = path.join(process.cwd(), 'data', 'test_institution.db')

describe('InstitutionValidationService', () => {
  describe('validateCreateRequest', () => {
    it('should pass validation for valid data', () => {
      const validData: CreateInstitutionRequest = {
        name: 'Test Factory',
        type: 'factory',
        metadata: { location: 'Test City' }
      }

      const errors = InstitutionValidationService.validateCreateRequest(validData)
      expect(errors).toHaveLength(0)
    })

    it('should fail validation for missing name', () => {
      const invalidData = {
        type: 'factory'
      } as CreateInstitutionRequest

      const errors = InstitutionValidationService.validateCreateRequest(invalidData)
      expect(errors).toHaveLength(1)
      expect(errors[0].field).toBe('name')
      expect(errors[0].code).toBe('REQUIRED_FIELD')
    })

    it('should fail validation for empty name', () => {
      const invalidData: CreateInstitutionRequest = {
        name: '   ',
        type: 'factory'
      }

      const errors = InstitutionValidationService.validateCreateRequest(invalidData)
      expect(errors).toHaveLength(1)
      expect(errors[0].field).toBe('name')
      expect(errors[0].code).toBe('EMPTY_VALUE')
    })

    it('should fail validation for name too long', () => {
      const invalidData: CreateInstitutionRequest = {
        name: 'a'.repeat(256),
        type: 'factory'
      }

      const errors = InstitutionValidationService.validateCreateRequest(invalidData)
      expect(errors).toHaveLength(1)
      expect(errors[0].field).toBe('name')
      expect(errors[0].code).toBe('MAX_LENGTH_EXCEEDED')
    })

    it('should fail validation for missing type', () => {
      const invalidData = {
        name: 'Test Factory'
      } as CreateInstitutionRequest

      const errors = InstitutionValidationService.validateCreateRequest(invalidData)
      expect(errors).toHaveLength(1)
      expect(errors[0].field).toBe('type')
      expect(errors[0].code).toBe('REQUIRED_FIELD')
    })

    it('should fail validation for invalid type', () => {
      const invalidData: CreateInstitutionRequest = {
        name: 'Test Factory',
        type: 'invalid' as any
      }

      const errors = InstitutionValidationService.validateCreateRequest(invalidData)
      expect(errors).toHaveLength(1)
      expect(errors[0].field).toBe('type')
      expect(errors[0].code).toBe('INVALID_VALUE')
    })

    it('should fail validation for invalid metadata', () => {
      const invalidData: CreateInstitutionRequest = {
        name: 'Test Factory',
        type: 'factory',
        metadata: 'invalid' as any
      }

      const errors = InstitutionValidationService.validateCreateRequest(invalidData)
      expect(errors).toHaveLength(1)
      expect(errors[0].field).toBe('metadata')
      expect(errors[0].code).toBe('INVALID_TYPE')
    })

    it('should collect multiple validation errors', () => {
      const invalidData = {
        name: '',
        type: 'invalid',
        metadata: []
      } as any

      const errors = InstitutionValidationService.validateCreateRequest(invalidData)
      expect(errors).toHaveLength(3)
      expect(errors.map(e => e.field)).toContain('name')
      expect(errors.map(e => e.field)).toContain('type')
      expect(errors.map(e => e.field)).toContain('metadata')
    })
  })

  describe('validateUpdateRequest', () => {
    it('should pass validation for valid partial data', () => {
      const validData = {
        name: 'Updated Factory'
      }

      const errors = InstitutionValidationService.validateUpdateRequest(validData)
      expect(errors).toHaveLength(0)
    })

    it('should pass validation for empty update', () => {
      const errors = InstitutionValidationService.validateUpdateRequest({})
      expect(errors).toHaveLength(0)
    })

    it('should fail validation for invalid name in update', () => {
      const invalidData = {
        name: ''
      }

      const errors = InstitutionValidationService.validateUpdateRequest(invalidData)
      expect(errors).toHaveLength(1)
      expect(errors[0].field).toBe('name')
      expect(errors[0].code).toBe('EMPTY_VALUE')
    })
  })
})

describe('InstitutionService', () => {
  let db: DatabaseService

  beforeAll(() => {
    // Set test database path
    process.env.DB_PATH = TEST_DB_PATH
    
    // Initialize database
    db = DatabaseService.getInstance()
    createTables()
  })

  beforeEach(() => {
    // Clean up institutions table before each test
    db.executeNonQuery('DELETE FROM institutions')
    db.executeNonQuery('DELETE FROM audit_logs')
  })

  afterAll(() => {
    // Clean up test database
    db.close()
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH)
    }
    if (fs.existsSync(TEST_DB_PATH + '-wal')) {
      fs.unlinkSync(TEST_DB_PATH + '-wal')
    }
    if (fs.existsSync(TEST_DB_PATH + '-shm')) {
      fs.unlinkSync(TEST_DB_PATH + '-shm')
    }
  })

  describe('create', () => {
    it('should create a new institution successfully', async () => {
      const institutionData: CreateInstitutionRequest = {
        name: 'Test Factory',
        type: 'factory',
        metadata: { location: 'Test City', capacity: 1000 }
      }

      const institution = await InstitutionService.create(institutionData, 'test-user')

      expect(institution).toBeDefined()
      expect(institution.id).toBeDefined()
      expect(institution.name).toBe('Test Factory')
      expect(institution.type).toBe('factory')
      expect(institution.metadata).toEqual({ location: 'Test City', capacity: 1000 })
      expect(institution.created_at).toBeInstanceOf(Date)
    })

    it('should trim whitespace from institution name', async () => {
      const institutionData: CreateInstitutionRequest = {
        name: '  Test Factory  ',
        type: 'factory'
      }

      const institution = await InstitutionService.create(institutionData)
      expect(institution.name).toBe('Test Factory')
    })

    it('should set default empty metadata if not provided', async () => {
      const institutionData: CreateInstitutionRequest = {
        name: 'Test Factory',
        type: 'factory'
      }

      const institution = await InstitutionService.create(institutionData)
      expect(institution.metadata).toEqual({})
    })

    it('should throw validation error for invalid data', async () => {
      const invalidData = {
        name: '',
        type: 'invalid'
      } as any

      await expect(InstitutionService.create(invalidData)).rejects.toThrow('Institution validation failed')
    })

    it('should throw error for duplicate institution name', async () => {
      const institutionData: CreateInstitutionRequest = {
        name: 'Test Factory',
        type: 'factory'
      }

      await InstitutionService.create(institutionData)
      
      await expect(InstitutionService.create(institutionData)).rejects.toThrow('Institution with this name already exists')
    })

    it('should throw error for duplicate institution name (case insensitive)', async () => {
      const institutionData1: CreateInstitutionRequest = {
        name: 'Test Factory',
        type: 'factory'
      }

      const institutionData2: CreateInstitutionRequest = {
        name: 'TEST FACTORY',
        type: 'lab'
      }

      await InstitutionService.create(institutionData1)
      
      await expect(InstitutionService.create(institutionData2)).rejects.toThrow('Institution with this name already exists')
    })

    it('should create audit log entry', async () => {
      const institutionData: CreateInstitutionRequest = {
        name: 'Test Factory',
        type: 'factory'
      }

      const institution = await InstitutionService.create(institutionData, 'test-user')

      const auditLogs = db.executeQuery(
        'SELECT * FROM audit_logs WHERE object_type = ? AND object_id = ?',
        ['institution', institution.id]
      )

      expect(auditLogs).toHaveLength(1)
      expect(auditLogs[0].action).toBe('CREATE_INSTITUTION')
      expect(auditLogs[0].actor_id).toBe('test-user')
    })
  })

  describe('getAll', () => {
    it('should return empty array when no institutions exist', () => {
      const institutions = InstitutionService.getAll()
      expect(institutions).toEqual([])
    })

    it('should return all institutions ordered by creation date (newest first)', async () => {
      const institution1 = await InstitutionService.create({
        name: 'Factory 1',
        type: 'factory'
      })

      // Small delay to ensure different timestamps
      await new Promise(resolve => setTimeout(resolve, 10))

      const institution2 = await InstitutionService.create({
        name: 'Lab 1',
        type: 'lab'
      })

      const institutions = InstitutionService.getAll()
      expect(institutions).toHaveLength(2)
      expect(institutions[0].id).toBe(institution2.id) // Newest first
      expect(institutions[1].id).toBe(institution1.id)
    })

    it('should properly parse metadata from database', async () => {
      const metadata = { location: 'Test City', capacity: 1000 }
      await InstitutionService.create({
        name: 'Test Factory',
        type: 'factory',
        metadata
      })

      const institutions = InstitutionService.getAll()
      expect(institutions[0].metadata).toEqual(metadata)
    })
  })

  describe('getById', () => {
    it('should return null for non-existent institution', () => {
      const institution = InstitutionService.getById('non-existent-id')
      expect(institution).toBeNull()
    })

    it('should return null for invalid ID', () => {
      expect(InstitutionService.getById('')).toBeNull()
      expect(InstitutionService.getById(null as any)).toBeNull()
      expect(InstitutionService.getById(undefined as any)).toBeNull()
    })

    it('should return institution by ID', async () => {
      const created = await InstitutionService.create({
        name: 'Test Factory',
        type: 'factory',
        metadata: { location: 'Test City' }
      })

      const institution = InstitutionService.getById(created.id)
      expect(institution).toBeDefined()
      expect(institution!.id).toBe(created.id)
      expect(institution!.name).toBe('Test Factory')
      expect(institution!.type).toBe('factory')
      expect(institution!.metadata).toEqual({ location: 'Test City' })
    })
  })

  describe('update', () => {
    let existingInstitution: Institution

    beforeEach(async () => {
      existingInstitution = await InstitutionService.create({
        name: 'Original Factory',
        type: 'factory',
        metadata: { location: 'Original City' }
      })
    })

    it('should update institution name', async () => {
      const updated = await InstitutionService.update(existingInstitution.id, {
        name: 'Updated Factory'
      }, 'test-user')

      expect(updated.name).toBe('Updated Factory')
      expect(updated.type).toBe('factory') // Unchanged
      expect(updated.metadata).toEqual({ location: 'Original City' }) // Unchanged
    })

    it('should update institution type', async () => {
      const updated = await InstitutionService.update(existingInstitution.id, {
        type: 'lab'
      })

      expect(updated.type).toBe('lab')
      expect(updated.name).toBe('Original Factory') // Unchanged
    })

    it('should update institution metadata', async () => {
      const newMetadata = { location: 'New City', capacity: 2000 }
      const updated = await InstitutionService.update(existingInstitution.id, {
        metadata: newMetadata
      })

      expect(updated.metadata).toEqual(newMetadata)
    })

    it('should update multiple fields at once', async () => {
      const updated = await InstitutionService.update(existingInstitution.id, {
        name: 'Multi Update Factory',
        type: 'shop',
        metadata: { location: 'Multi City' }
      })

      expect(updated.name).toBe('Multi Update Factory')
      expect(updated.type).toBe('shop')
      expect(updated.metadata).toEqual({ location: 'Multi City' })
    })

    it('should return unchanged institution for empty update', async () => {
      const updated = await InstitutionService.update(existingInstitution.id, {})
      expect(updated).toEqual(existingInstitution)
    })

    it('should throw error for non-existent institution', async () => {
      await expect(InstitutionService.update('non-existent-id', {
        name: 'Updated Name'
      })).rejects.toThrow('Institution not found')
    })

    it('should throw error for invalid ID', async () => {
      await expect(InstitutionService.update('', {
        name: 'Updated Name'
      })).rejects.toThrow('Invalid institution ID provided')
    })

    it('should throw validation error for invalid update data', async () => {
      await expect(InstitutionService.update(existingInstitution.id, {
        name: ''
      })).rejects.toThrow('Institution validation failed')
    })

    it('should throw error for duplicate name', async () => {
      await InstitutionService.create({
        name: 'Another Factory',
        type: 'factory'
      })

      await expect(InstitutionService.update(existingInstitution.id, {
        name: 'Another Factory'
      })).rejects.toThrow('Institution with this name already exists')
    })

    it('should allow updating to same name (case insensitive)', async () => {
      const updated = await InstitutionService.update(existingInstitution.id, {
        name: 'ORIGINAL FACTORY'
      })

      expect(updated.name).toBe('ORIGINAL FACTORY')
    })

    it('should create audit log entry', async () => {
      await InstitutionService.update(existingInstitution.id, {
        name: 'Updated Factory'
      }, 'test-user')

      const auditLogs = db.executeQuery(
        'SELECT * FROM audit_logs WHERE object_type = ? AND object_id = ? AND action = ?',
        ['institution', existingInstitution.id, 'UPDATE_INSTITUTION']
      )

      expect(auditLogs).toHaveLength(1)
      expect(auditLogs[0].actor_id).toBe('test-user')
    })
  })

  describe('delete', () => {
    let existingInstitution: Institution

    beforeEach(async () => {
      existingInstitution = await InstitutionService.create({
        name: 'Test Factory',
        type: 'factory'
      })
    })

    it('should delete institution successfully', async () => {
      await InstitutionService.delete(existingInstitution.id, 'test-user')

      const institution = InstitutionService.getById(existingInstitution.id)
      expect(institution).toBeNull()
    })

    it('should throw error for non-existent institution', async () => {
      await expect(InstitutionService.delete('non-existent-id')).rejects.toThrow('Institution not found')
    })

    it('should throw error for invalid ID', async () => {
      await expect(InstitutionService.delete('')).rejects.toThrow('Invalid institution ID provided')
    })

    it('should throw error when institution has associated data', async () => {
      // Add a product to create associated data
      db.executeNonQuery(
        'INSERT INTO products (id, institution_id, name, category, unit, price_per_unit) VALUES (?, ?, ?, ?, ?, ?)',
        ['test-product', existingInstitution.id, 'Test Product', 'input', 'kg', 10.0]
      )

      await expect(InstitutionService.delete(existingInstitution.id)).rejects.toThrow('Cannot delete institution with associated data')
    })

    it('should create audit log entry', async () => {
      await InstitutionService.delete(existingInstitution.id, 'test-user')

      const auditLogs = db.executeQuery(
        'SELECT * FROM audit_logs WHERE object_type = ? AND object_id = ? AND action = ?',
        ['institution', existingInstitution.id, 'DELETE_INSTITUTION']
      )

      expect(auditLogs).toHaveLength(1)
      expect(auditLogs[0].actor_id).toBe('test-user')
    })
  })

  describe('hasAssociatedData', () => {
    let existingInstitution: Institution

    beforeEach(async () => {
      existingInstitution = await InstitutionService.create({
        name: 'Test Factory',
        type: 'factory'
      })
    })

    it('should return false for institution with no associated data', () => {
      const hasData = InstitutionService.hasAssociatedData(existingInstitution.id)
      expect(hasData).toBe(false)
    })

    it('should return true for institution with products', () => {
      db.executeNonQuery(
        'INSERT INTO products (id, institution_id, name, category, unit, price_per_unit) VALUES (?, ?, ?, ?, ?, ?)',
        ['test-product', existingInstitution.id, 'Test Product', 'input', 'kg', 10.0]
      )

      const hasData = InstitutionService.hasAssociatedData(existingInstitution.id)
      expect(hasData).toBe(true)
    })

    it('should return true for institution with suppliers', () => {
      db.executeNonQuery(
        'INSERT INTO suppliers (id, institution_id, name) VALUES (?, ?, ?)',
        ['test-supplier', existingInstitution.id, 'Test Supplier']
      )

      const hasData = InstitutionService.hasAssociatedData(existingInstitution.id)
      expect(hasData).toBe(true)
    })

    it('should return false for invalid ID', () => {
      expect(InstitutionService.hasAssociatedData('')).toBe(false)
      expect(InstitutionService.hasAssociatedData(null as any)).toBe(false)
    })
  })

  describe('getStatistics', () => {
    let existingInstitution: Institution

    beforeEach(async () => {
      existingInstitution = await InstitutionService.create({
        name: 'Test Factory',
        type: 'factory'
      })
    })

    it('should return zero statistics for empty institution', () => {
      const stats = InstitutionService.getStatistics(existingInstitution.id)
      
      expect(stats).toEqual({
        products: 0,
        suppliers: 0,
        purchases: 0,
        sales: 0,
        expenses: 0,
        inventory_batches: 0,
        employees: 0,
        audit_logs: 1 // One from institution creation
      })
    })

    it('should count associated data correctly', () => {
      // Add test data
      db.executeNonQuery(
        'INSERT INTO products (id, institution_id, name, category, unit, price_per_unit) VALUES (?, ?, ?, ?, ?, ?)',
        ['test-product-1', existingInstitution.id, 'Product 1', 'input', 'kg', 10.0]
      )
      db.executeNonQuery(
        'INSERT INTO products (id, institution_id, name, category, unit, price_per_unit) VALUES (?, ?, ?, ?, ?, ?)',
        ['test-product-2', existingInstitution.id, 'Product 2', 'input', 'kg', 15.0]
      )
      db.executeNonQuery(
        'INSERT INTO suppliers (id, institution_id, name) VALUES (?, ?, ?)',
        ['test-supplier', existingInstitution.id, 'Test Supplier']
      )

      const stats = InstitutionService.getStatistics(existingInstitution.id)
      
      expect(stats.products).toBe(2)
      expect(stats.suppliers).toBe(1)
      expect(stats.purchases).toBe(0)
      expect(stats.sales).toBe(0)
      expect(stats.expenses).toBe(0)
      expect(stats.inventory_batches).toBe(0)
      expect(stats.employees).toBe(0)
      expect(stats.audit_logs).toBe(1) // From institution creation
    })

    it('should throw error for invalid ID', () => {
      expect(() => InstitutionService.getStatistics('')).toThrow('Invalid institution ID provided')
    })
  })

  describe('validateAccess', () => {
    let existingInstitution: Institution

    beforeEach(async () => {
      existingInstitution = await InstitutionService.create({
        name: 'Test Factory',
        type: 'factory'
      })
    })

    it('should return true for valid institution', () => {
      const hasAccess = InstitutionService.validateAccess(existingInstitution.id)
      expect(hasAccess).toBe(true)
    })

    it('should return true for valid institution with user ID', () => {
      const hasAccess = InstitutionService.validateAccess(existingInstitution.id, 'test-user')
      expect(hasAccess).toBe(true)
    })

    it('should return false for non-existent institution', () => {
      const hasAccess = InstitutionService.validateAccess('non-existent-id')
      expect(hasAccess).toBe(false)
    })

    it('should return false for invalid ID', () => {
      expect(InstitutionService.validateAccess('')).toBe(false)
      expect(InstitutionService.validateAccess(null as any)).toBe(false)
    })
  })

  describe('getAccessibleInstitutions', () => {
    it('should return all institutions for any user', async () => {
      const institution1 = await InstitutionService.create({
        name: 'Factory 1',
        type: 'factory'
      })

      const institution2 = await InstitutionService.create({
        name: 'Lab 1',
        type: 'lab'
      })

      const accessible = InstitutionService.getAccessibleInstitutions('test-user')
      expect(accessible).toHaveLength(2)
      expect(accessible.map(i => i.id)).toContain(institution1.id)
      expect(accessible.map(i => i.id)).toContain(institution2.id)
    })
  })

  describe('bulkCreate', () => {
    it('should create multiple institutions successfully', async () => {
      const institutionsData: CreateInstitutionRequest[] = [
        { name: 'Factory 1', type: 'factory' },
        { name: 'Lab 1', type: 'lab' },
        { name: 'Shop 1', type: 'shop' }
      ]

      const institutions = await InstitutionService.bulkCreate(institutionsData, 'test-user')
      
      expect(institutions).toHaveLength(3)
      expect(institutions[0].name).toBe('Factory 1')
      expect(institutions[1].name).toBe('Lab 1')
      expect(institutions[2].name).toBe('Shop 1')
    })

    it('should throw error with partial results when some institutions fail', async () => {
      const institutionsData: CreateInstitutionRequest[] = [
        { name: 'Factory 1', type: 'factory' },
        { name: '', type: 'lab' }, // Invalid
        { name: 'Shop 1', type: 'shop' }
      ]

      await expect(InstitutionService.bulkCreate(institutionsData)).rejects.toThrow('Some institutions failed to create')
    })
  })
})