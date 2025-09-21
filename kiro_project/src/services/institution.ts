import { DatabaseService, DatabaseError } from '@/lib/database'
import { generateId } from '@/lib/utils'
import { Institution, CreateInstitutionRequest } from '@/types'
import AuditService from './audit'

// Validation schemas
export interface InstitutionValidationError {
  field: string
  message: string
  code: string
}

export class InstitutionValidationService {
  static validateCreateRequest(data: CreateInstitutionRequest): InstitutionValidationError[] {
    const errors: InstitutionValidationError[] = []

    // Validate name
    if (!data.name || typeof data.name !== 'string') {
      errors.push({
        field: 'name',
        message: 'Institution name is required',
        code: 'REQUIRED_FIELD'
      })
    } else if (data.name.trim().length === 0) {
      errors.push({
        field: 'name',
        message: 'Institution name cannot be empty',
        code: 'EMPTY_VALUE'
      })
    } else if (data.name.trim().length > 255) {
      errors.push({
        field: 'name',
        message: 'Institution name cannot exceed 255 characters',
        code: 'MAX_LENGTH_EXCEEDED'
      })
    }

    // Validate type
    const validTypes = ['factory', 'lab', 'shop', 'other'] as const
    if (!data.type || typeof data.type !== 'string') {
      errors.push({
        field: 'type',
        message: 'Institution type is required',
        code: 'REQUIRED_FIELD'
      })
    } else if (!validTypes.includes(data.type as any)) {
      errors.push({
        field: 'type',
        message: `Institution type must be one of: ${validTypes.join(', ')}`,
        code: 'INVALID_VALUE'
      })
    }

    // Validate metadata
    if (data.metadata !== undefined) {
      if (typeof data.metadata !== 'object' || data.metadata === null || Array.isArray(data.metadata)) {
        errors.push({
          field: 'metadata',
          message: 'Metadata must be a valid object',
          code: 'INVALID_TYPE'
        })
      }
    }

    return errors
  }

  static validateUpdateRequest(data: Partial<CreateInstitutionRequest>): InstitutionValidationError[] {
    const errors: InstitutionValidationError[] = []

    // Validate name if provided
    if (data.name !== undefined) {
      if (typeof data.name !== 'string') {
        errors.push({
          field: 'name',
          message: 'Institution name must be a string',
          code: 'INVALID_TYPE'
        })
      } else if (data.name.trim().length === 0) {
        errors.push({
          field: 'name',
          message: 'Institution name cannot be empty',
          code: 'EMPTY_VALUE'
        })
      } else if (data.name.trim().length > 255) {
        errors.push({
          field: 'name',
          message: 'Institution name cannot exceed 255 characters',
          code: 'MAX_LENGTH_EXCEEDED'
        })
      }
    }

    // Validate type if provided
    if (data.type !== undefined) {
      const validTypes = ['factory', 'lab', 'shop', 'other'] as const
      if (typeof data.type !== 'string' || !validTypes.includes(data.type as any)) {
        errors.push({
          field: 'type',
          message: `Institution type must be one of: ${validTypes.join(', ')}`,
          code: 'INVALID_VALUE'
        })
      }
    }

    // Validate metadata if provided
    if (data.metadata !== undefined) {
      if (typeof data.metadata !== 'object' || data.metadata === null || Array.isArray(data.metadata)) {
        errors.push({
          field: 'metadata',
          message: 'Metadata must be a valid object',
          code: 'INVALID_TYPE'
        })
      }
    }

    return errors
  }
}

export class InstitutionService {
  private static db = DatabaseService.getInstance()

  // Create a new institution with proper data isolation
  static async create(data: CreateInstitutionRequest, actorId?: string): Promise<Institution> {
    // Validate input data
    const validationErrors = InstitutionValidationService.validateCreateRequest(data)
    if (validationErrors.length > 0) {
      throw new DatabaseError('VALIDATION_ERROR', 'Institution validation failed', { errors: validationErrors })
    }

    // Check for duplicate names (case-insensitive)
    const existingInstitution = this.db.executeQuery<Institution>(
      'SELECT id, name FROM institutions WHERE LOWER(name) = LOWER(?)',
      [data.name.trim()]
    )[0]

    if (existingInstitution) {
      throw new DatabaseError('DUPLICATE_NAME', 'Institution with this name already exists', { 
        existingId: existingInstitution.id,
        existingName: existingInstitution.name 
      })
    }

    const institutionId = generateId()
    const now = new Date().toISOString()

    try {
      // Insert institution with transaction
      return this.db.withTransaction(() => {
        this.db.executeNonQuery(
          `INSERT INTO institutions (id, name, type, metadata, created_at) 
           VALUES (?, ?, ?, ?, ?)`,
          [
            institutionId,
            data.name.trim(),
            data.type,
            JSON.stringify(data.metadata || {}),
            now
          ]
        )

        // Log the creation
        AuditService.logAction(
          'CREATE_INSTITUTION',
          'institution',
          institutionId,
          { name: data.name.trim(), type: data.type, metadata: data.metadata },
          institutionId,
          actorId
        )

        // Return the created institution
        const institution = this.getById(institutionId)
        if (!institution) {
          throw new DatabaseError('CREATION_FAILED', 'Failed to retrieve created institution')
        }

        return institution
      })
    } catch (error) {
      if (error instanceof DatabaseError) {
        throw error
      }
      throw new DatabaseError('CREATE_INSTITUTION_FAILED', 'Failed to create institution', { originalError: error })
    }
  }

  // Get all institutions with proper ordering
  static getAll(): Institution[] {
    try {
      const institutions = this.db.executeQuery<any>(
        'SELECT * FROM institutions ORDER BY created_at DESC'
      )

      return institutions.map(row => ({
        ...row,
        metadata: typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata,
        created_at: new Date(row.created_at)
      }))
    } catch (error) {
      throw new DatabaseError('FETCH_INSTITUTIONS_FAILED', 'Failed to fetch institutions', { originalError: error })
    }
  }

  // Get institution by ID with proper data isolation
  static getById(id: string): Institution | null {
    if (!id || typeof id !== 'string') {
      return null
    }

    try {
      const institution = this.db.executeQuery<any>(
        'SELECT * FROM institutions WHERE id = ?',
        [id]
      )[0]

      if (!institution) {
        return null
      }

      return {
        ...institution,
        metadata: typeof institution.metadata === 'string' ? JSON.parse(institution.metadata) : institution.metadata,
        created_at: new Date(institution.created_at)
      }
    } catch (error) {
      throw new DatabaseError('FETCH_INSTITUTION_FAILED', 'Failed to fetch institution', { institutionId: id, originalError: error })
    }
  }

  // Update institution with validation and audit trail
  static async update(
    id: string, 
    data: Partial<CreateInstitutionRequest>, 
    actorId?: string
  ): Promise<Institution> {
    if (!id || typeof id !== 'string') {
      throw new DatabaseError('INVALID_ID', 'Invalid institution ID provided')
    }

    // Validate input data
    const validationErrors = InstitutionValidationService.validateUpdateRequest(data)
    if (validationErrors.length > 0) {
      throw new DatabaseError('VALIDATION_ERROR', 'Institution validation failed', { errors: validationErrors })
    }

    const existing = this.getById(id)
    if (!existing) {
      throw new DatabaseError('NOT_FOUND', 'Institution not found', { institutionId: id })
    }

    // Check for duplicate names if name is being updated
    if (data.name && data.name.trim().toLowerCase() !== existing.name.toLowerCase()) {
      const duplicateInstitution = this.db.executeQuery<Institution>(
        'SELECT id, name FROM institutions WHERE LOWER(name) = LOWER(?) AND id != ?',
        [data.name.trim(), id]
      )[0]

      if (duplicateInstitution) {
        throw new DatabaseError('DUPLICATE_NAME', 'Institution with this name already exists', { 
          existingId: duplicateInstitution.id,
          existingName: duplicateInstitution.name 
        })
      }
    }

    const updates: string[] = []
    const values: any[] = []

    if (data.name !== undefined) {
      updates.push('name = ?')
      values.push(data.name.trim())
    }

    if (data.type !== undefined) {
      updates.push('type = ?')
      values.push(data.type)
    }

    if (data.metadata !== undefined) {
      updates.push('metadata = ?')
      values.push(JSON.stringify(data.metadata))
    }

    if (updates.length === 0) {
      return existing
    }

    values.push(id)

    try {
      return this.db.withTransaction(() => {
        const changedRows = this.db.executeNonQuery(
          `UPDATE institutions SET ${updates.join(', ')} WHERE id = ?`,
          values
        )

        if (changedRows === 0) {
          throw new DatabaseError('UPDATE_FAILED', 'No rows were updated')
        }

        // Log the update
        AuditService.logAction(
          'UPDATE_INSTITUTION',
          'institution',
          id,
          { before: existing, after: data },
          id,
          actorId
        )

        // Return updated institution
        const updated = this.getById(id)
        if (!updated) {
          throw new DatabaseError('UPDATE_FAILED', 'Failed to retrieve updated institution')
        }

        return updated
      })
    } catch (error) {
      if (error instanceof DatabaseError) {
        throw error
      }
      throw new DatabaseError('UPDATE_INSTITUTION_FAILED', 'Failed to update institution', { institutionId: id, originalError: error })
    }
  }

  // Delete institution with proper constraint checking
  static async delete(id: string, actorId?: string): Promise<void> {
    if (!id || typeof id !== 'string') {
      throw new DatabaseError('INVALID_ID', 'Invalid institution ID provided')
    }

    const existing = this.getById(id)
    if (!existing) {
      throw new DatabaseError('NOT_FOUND', 'Institution not found', { institutionId: id })
    }

    // Check if institution has any associated data
    const hasData = this.hasAssociatedData(id)
    if (hasData) {
      throw new DatabaseError('CONSTRAINT_VIOLATION', 'Cannot delete institution with associated data', { 
        institutionId: id,
        statistics: this.getStatistics(id)
      })
    }

    try {
      this.db.withTransaction(() => {
        const deletedRows = this.db.executeNonQuery('DELETE FROM institutions WHERE id = ?', [id])
        
        if (deletedRows === 0) {
          throw new DatabaseError('DELETE_FAILED', 'No rows were deleted')
        }

        // Log the deletion
        AuditService.logAction(
          'DELETE_INSTITUTION',
          'institution',
          id,
          { name: existing.name, type: existing.type },
          id,
          actorId
        )
      })
    } catch (error) {
      if (error instanceof DatabaseError) {
        throw error
      }
      throw new DatabaseError('DELETE_INSTITUTION_FAILED', 'Failed to delete institution', { institutionId: id, originalError: error })
    }
  }

  // Check if institution has associated data with detailed breakdown
  static hasAssociatedData(institutionId: string): boolean {
    if (!institutionId || typeof institutionId !== 'string') {
      return false
    }

    try {
      const stats = this.getStatistics(institutionId)
      return Object.values(stats).some(count => count > 0)
    } catch (error) {
      // If we can't get statistics, assume there might be data to be safe
      return true
    }
  }

  // Get comprehensive institution statistics
  static getStatistics(institutionId: string): {
    products: number
    suppliers: number
    purchases: number
    sales: number
    expenses: number
    inventory_batches: number
    employees: number
    audit_logs: number
  } {
    if (!institutionId || typeof institutionId !== 'string') {
      throw new DatabaseError('INVALID_ID', 'Invalid institution ID provided')
    }

    try {
      const stats = {
        products: 0,
        suppliers: 0,
        purchases: 0,
        sales: 0,
        expenses: 0,
        inventory_batches: 0,
        employees: 0,
        audit_logs: 0
      }

      // Count all related entities in a single transaction for consistency
      return this.db.withTransaction(() => {
        stats.products = this.db.executeScalar<number>(
          'SELECT COUNT(*) FROM products WHERE institution_id = ?',
          [institutionId]
        ) || 0

        stats.suppliers = this.db.executeScalar<number>(
          'SELECT COUNT(*) FROM suppliers WHERE institution_id = ?',
          [institutionId]
        ) || 0

        stats.purchases = this.db.executeScalar<number>(
          'SELECT COUNT(*) FROM purchases WHERE institution_id = ?',
          [institutionId]
        ) || 0

        stats.sales = this.db.executeScalar<number>(
          'SELECT COUNT(*) FROM sales WHERE institution_id = ?',
          [institutionId]
        ) || 0

        stats.expenses = this.db.executeScalar<number>(
          'SELECT COUNT(*) FROM expenses WHERE institution_id = ?',
          [institutionId]
        ) || 0

        stats.inventory_batches = this.db.executeScalar<number>(
          'SELECT COUNT(*) FROM inventory_batches WHERE institution_id = ?',
          [institutionId]
        ) || 0

        stats.employees = this.db.executeScalar<number>(
          'SELECT COUNT(*) FROM employees WHERE institution_id = ?',
          [institutionId]
        ) || 0

        stats.audit_logs = this.db.executeScalar<number>(
          'SELECT COUNT(*) FROM audit_logs WHERE institution_id = ?',
          [institutionId]
        ) || 0

        return stats
      })
    } catch (error) {
      throw new DatabaseError('STATISTICS_FAILED', 'Failed to get institution statistics', { institutionId, originalError: error })
    }
  }

  // Validate institution access for user (multi-tenancy support)
  static validateAccess(institutionId: string, userId?: string): boolean {
    if (!institutionId || typeof institutionId !== 'string') {
      return false
    }

    try {
      const institution = this.getById(institutionId)
      if (!institution) {
        return false
      }

      // For now, allow access to all institutions for all users
      // In the future, implement user-institution access control based on user roles and assignments
      if (userId) {
        // TODO: Check user permissions for this institution
        // const userAccess = this.db.executeQuery<any>(
        //   'SELECT * FROM user_institution_access WHERE user_id = ? AND institution_id = ?',
        //   [userId, institutionId]
        // )[0]
        // return !!userAccess
      }

      return true
    } catch (error) {
      // If there's an error checking access, deny access for security
      return false
    }
  }

  // Get institutions accessible by user (for multi-tenancy)
  static getAccessibleInstitutions(userId?: string): Institution[] {
    try {
      // For now, return all institutions
      // In the future, filter based on user permissions
      return this.getAll()
    } catch (error) {
      throw new DatabaseError('FETCH_ACCESSIBLE_INSTITUTIONS_FAILED', 'Failed to fetch accessible institutions', { userId, originalError: error })
    }
  }

  // Bulk operations for administrative purposes
  static async bulkCreate(institutions: CreateInstitutionRequest[], actorId?: string): Promise<Institution[]> {
    const results: Institution[] = []
    const errors: Array<{ index: number; error: DatabaseError }> = []

    for (let i = 0; i < institutions.length; i++) {
      try {
        const institution = await this.create(institutions[i], actorId)
        results.push(institution)
      } catch (error) {
        if (error instanceof DatabaseError) {
          errors.push({ index: i, error })
        } else {
          errors.push({ 
            index: i, 
            error: new DatabaseError('BULK_CREATE_FAILED', 'Failed to create institution in bulk operation', { originalError: error })
          })
        }
      }
    }

    if (errors.length > 0) {
      throw new DatabaseError('BULK_CREATE_PARTIAL_FAILURE', 'Some institutions failed to create', { 
        successCount: results.length,
        errorCount: errors.length,
        errors: errors
      })
    }

    return results
  }
}

export default InstitutionService