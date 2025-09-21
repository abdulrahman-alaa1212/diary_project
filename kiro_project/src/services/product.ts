import db from '@/lib/database'
import { generateId } from '@/lib/utils'
import { Product, CreateProductRequest } from '@/types'
import AuditService from './audit'

export class ProductService {
  // Create a new product
  static async create(data: CreateProductRequest, actorId?: string): Promise<Product> {
    const product: Omit<Product, 'created_at'> = {
      id: generateId(),
      institution_id: data.institution_id,
      sku: data.sku?.trim() || null,
      name: data.name.trim(),
      category: data.category,
      unit: data.unit.trim(),
      price_per_unit: data.price_per_unit
    }

    const stmt = db.prepare(`
      INSERT INTO products (id, institution_id, sku, name, category, unit, price_per_unit)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)

    stmt.run(
      product.id,
      product.institution_id,
      product.sku,
      product.name,
      product.category,
      product.unit,
      product.price_per_unit
    )

    // Log the creation
    await AuditService.logAction(
      'CREATE_PRODUCT',
      'product',
      product.id,
      {
        name: product.name,
        category: product.category,
        unit: product.unit,
        price_per_unit: product.price_per_unit
      },
      product.institution_id,
      actorId
    )

    return this.getById(product.id)!
  }

  // Get all products for an institution
  static getByInstitution(institutionId: string): Product[] {
    const stmt = db.prepare(`
      SELECT * FROM products 
      WHERE institution_id = ? 
      ORDER BY category, name
    `)
    const rows = stmt.all(institutionId) as any[]
    
    return rows.map(row => ({
      ...row,
      created_at: new Date(row.created_at)
    }))
  }

  // Get products by category
  static getByCategory(institutionId: string, category: string): Product[] {
    const stmt = db.prepare(`
      SELECT * FROM products 
      WHERE institution_id = ? AND category = ?
      ORDER BY name
    `)
    const rows = stmt.all(institutionId, category) as any[]
    
    return rows.map(row => ({
      ...row,
      created_at: new Date(row.created_at)
    }))
  }

  // Get product by ID
  static getById(id: string): Product | null {
    const stmt = db.prepare('SELECT * FROM products WHERE id = ?')
    const row = stmt.get(id) as any
    
    if (!row) return null
    
    return {
      ...row,
      created_at: new Date(row.created_at)
    }
  }

  // Search products
  static search(institutionId: string, query: string): Product[] {
    const stmt = db.prepare(`
      SELECT * FROM products 
      WHERE institution_id = ? AND (
        name LIKE ? OR 
        sku LIKE ? OR 
        category LIKE ?
      )
      ORDER BY name
    `)
    
    const searchTerm = `%${query}%`
    const rows = stmt.all(institutionId, searchTerm, searchTerm, searchTerm) as any[]
    
    return rows.map(row => ({
      ...row,
      created_at: new Date(row.created_at)
    }))
  }

  // Update product
  static async update(
    id: string, 
    data: Partial<CreateProductRequest>, 
    actorId?: string
  ): Promise<Product> {
    const existing = this.getById(id)
    if (!existing) {
      throw new Error('Product not found')
    }

    // Create a complete object for validation
    const updateData: CreateProductRequest = {
      institution_id: existing.institution_id,
      sku: data.sku !== undefined ? data.sku : existing.sku,
      name: data.name !== undefined ? data.name : existing.name,
      category: data.category !== undefined ? data.category : existing.category,
      unit: data.unit !== undefined ? data.unit : existing.unit,
      price_per_unit: data.price_per_unit !== undefined ? data.price_per_unit : existing.price_per_unit
    }

    // Validate the updated data
    const errors = this.validate(updateData, id)
    if (errors.length > 0) {
      throw new Error(`Validation failed: ${errors.join(', ')}`)
    }

    const updates: string[] = []
    const values: any[] = []

    if (data.sku !== undefined) {
      updates.push('sku = ?')
      values.push(data.sku?.trim() || null)
    }

    if (data.name !== undefined) {
      updates.push('name = ?')
      values.push(data.name.trim())
    }

    if (data.category !== undefined) {
      updates.push('category = ?')
      values.push(data.category)
    }

    if (data.unit !== undefined) {
      updates.push('unit = ?')
      values.push(data.unit.trim())
    }

    if (data.price_per_unit !== undefined) {
      updates.push('price_per_unit = ?')
      values.push(data.price_per_unit)
    }

    if (updates.length === 0) {
      return existing
    }

    values.push(id)

    const stmt = db.prepare(`
      UPDATE products 
      SET ${updates.join(', ')}
      WHERE id = ?
    `)

    stmt.run(...values)

    // Log the update
    await AuditService.logAction(
      'UPDATE_PRODUCT',
      'product',
      id,
      { before: existing, after: data },
      existing.institution_id,
      actorId
    )

    return this.getById(id)!
  }

  // Delete product
  static async delete(id: string, actorId?: string): Promise<void> {
    const existing = this.getById(id)
    if (!existing) {
      throw new Error('Product not found')
    }

    // Check if product is used in any transactions
    const isUsed = this.isProductUsed(id)
    if (isUsed) {
      throw new Error('Cannot delete product that is used in transactions')
    }

    const stmt = db.prepare('DELETE FROM products WHERE id = ?')
    stmt.run(id)

    // Log the deletion
    await AuditService.logAction(
      'DELETE_PRODUCT',
      'product',
      id,
      { name: existing.name, category: existing.category },
      existing.institution_id,
      actorId
    )
  }

  // Check if product is used in transactions
  static isProductUsed(productId: string): boolean {
    // Check purchase items
    const purchaseItemCount = db.prepare(
      'SELECT COUNT(*) as count FROM purchase_items WHERE product_id = ?'
    ).get(productId) as { count: number }

    if (purchaseItemCount.count > 0) return true

    // Check sale items
    const saleItemCount = db.prepare(
      'SELECT COUNT(*) as count FROM sale_items WHERE product_id = ?'
    ).get(productId) as { count: number }

    if (saleItemCount.count > 0) return true

    // Check inventory batches
    const batchCount = db.prepare(
      'SELECT COUNT(*) as count FROM inventory_batches WHERE product_id = ?'
    ).get(productId) as { count: number }

    if (batchCount.count > 0) return true

    // Check productions
    const productionCount = db.prepare(
      'SELECT COUNT(*) as count FROM productions WHERE product_id = ?'
    ).get(productId) as { count: number }

    if (productionCount.count > 0) return true

    return false
  }

  // Get product categories for an institution
  static getCategories(institutionId: string): string[] {
    const stmt = db.prepare(`
      SELECT DISTINCT category FROM products 
      WHERE institution_id = ?
      ORDER BY category
    `)
    const rows = stmt.all(institutionId) as { category: string }[]
    
    return rows.map(row => row.category)
  }

  // Get product units for an institution
  static getUnits(institutionId: string): string[] {
    const stmt = db.prepare(`
      SELECT DISTINCT unit FROM products 
      WHERE institution_id = ?
      ORDER BY unit
    `)
    const rows = stmt.all(institutionId) as { unit: string }[]
    
    return rows.map(row => row.unit)
  }

  // Get product with current stock level
  static getWithStock(institutionId: string): Array<Product & { stock_qty: number; stock_value: number }> {
    const stmt = db.prepare(`
      SELECT 
        p.*,
        COALESCE(SUM(ib.qty_on_hand), 0) as stock_qty,
        COALESCE(SUM(ib.qty_on_hand * ib.cost_per_unit), 0) as stock_value
      FROM products p
      LEFT JOIN inventory_batches ib ON p.id = ib.product_id
      WHERE p.institution_id = ?
      GROUP BY p.id
      ORDER BY p.category, p.name
    `)
    
    const rows = stmt.all(institutionId) as any[]
    
    return rows.map(row => ({
      ...row,
      created_at: new Date(row.created_at),
      stock_qty: row.stock_qty || 0,
      stock_value: row.stock_value || 0
    }))
  }

  // Advanced filtering with multiple criteria
  static getFiltered(institutionId: string, filters: {
    category?: string
    unit?: string
    minPrice?: number
    maxPrice?: number
    hasStock?: boolean
    search?: string
    sortBy?: 'name' | 'category' | 'price' | 'stock'
    sortOrder?: 'asc' | 'desc'
  }): Array<Product & { stock_qty?: number; stock_value?: number }> {
    let query = `
      SELECT 
        p.*,
        COALESCE(SUM(ib.qty_on_hand), 0) as stock_qty,
        COALESCE(SUM(ib.qty_on_hand * ib.cost_per_unit), 0) as stock_value
      FROM products p
      LEFT JOIN inventory_batches ib ON p.id = ib.product_id
      WHERE p.institution_id = ?
    `
    
    const params: any[] = [institutionId]
    
    if (filters.category) {
      query += ' AND p.category = ?'
      params.push(filters.category)
    }
    
    if (filters.unit) {
      query += ' AND p.unit = ?'
      params.push(filters.unit)
    }
    
    if (filters.minPrice !== undefined) {
      query += ' AND p.price_per_unit >= ?'
      params.push(filters.minPrice)
    }
    
    if (filters.maxPrice !== undefined) {
      query += ' AND p.price_per_unit <= ?'
      params.push(filters.maxPrice)
    }
    
    if (filters.search) {
      query += ' AND (p.name LIKE ? OR p.sku LIKE ? OR p.category LIKE ?)'
      const searchTerm = `%${filters.search}%`
      params.push(searchTerm, searchTerm, searchTerm)
    }
    
    query += ' GROUP BY p.id'
    
    if (filters.hasStock) {
      query += ' HAVING stock_qty > 0'
    }
    
    // Add sorting
    const sortBy = filters.sortBy || 'name'
    const sortOrder = filters.sortOrder || 'asc'
    
    switch (sortBy) {
      case 'name':
        query += ` ORDER BY p.name ${sortOrder.toUpperCase()}`
        break
      case 'category':
        query += ` ORDER BY p.category ${sortOrder.toUpperCase()}, p.name ASC`
        break
      case 'price':
        query += ` ORDER BY p.price_per_unit ${sortOrder.toUpperCase()}`
        break
      case 'stock':
        query += ` ORDER BY stock_qty ${sortOrder.toUpperCase()}`
        break
      default:
        query += ' ORDER BY p.category, p.name'
    }
    
    const stmt = db.prepare(query)
    const rows = stmt.all(...params) as any[]
    
    return rows.map(row => ({
      ...row,
      created_at: new Date(row.created_at),
      stock_qty: row.stock_qty || 0,
      stock_value: row.stock_value || 0
    }))
  }

  // Get low stock products
  static getLowStock(institutionId: string, threshold: number = 10): Array<Product & { stock_qty: number; stock_value: number }> {
    const stmt = db.prepare(`
      SELECT 
        p.*,
        COALESCE(SUM(ib.qty_on_hand), 0) as stock_qty,
        COALESCE(SUM(ib.qty_on_hand * ib.cost_per_unit), 0) as stock_value
      FROM products p
      LEFT JOIN inventory_batches ib ON p.id = ib.product_id
      WHERE p.institution_id = ?
      GROUP BY p.id
      HAVING stock_qty <= ?
      ORDER BY stock_qty ASC, p.name
    `)
    
    const rows = stmt.all(institutionId, threshold) as any[]
    
    return rows.map(row => ({
      ...row,
      created_at: new Date(row.created_at),
      stock_qty: row.stock_qty || 0,
      stock_value: row.stock_value || 0
    }))
  }

  // Check if SKU is unique within institution
  static isSkuUnique(institutionId: string, sku: string, excludeId?: string): boolean {
    if (!sku?.trim()) return true // Empty SKU is allowed
    
    let query = 'SELECT COUNT(*) as count FROM products WHERE institution_id = ? AND sku = ?'
    const params: any[] = [institutionId, sku.trim()]
    
    if (excludeId) {
      query += ' AND id != ?'
      params.push(excludeId)
    }
    
    const result = db.prepare(query).get(...params) as { count: number }
    return result.count === 0
  }

  // Validate product data
  static validate(data: CreateProductRequest, excludeId?: string): string[] {
    const errors: string[] = []

    if (!data.name?.trim()) {
      errors.push('Product name is required')
    }

    if (!data.category) {
      errors.push('Product category is required')
    } else {
      const validCategories = ['raw_milk', 'cream', 'butter', 'cheese', 'byproduct', 'input', 'sorted']
      if (!validCategories.includes(data.category)) {
        errors.push(`Product category must be one of: ${validCategories.join(', ')}`)
      }
    }

    if (!data.unit?.trim()) {
      errors.push('Product unit is required')
    }

    if (data.price_per_unit < 0) {
      errors.push('Price per unit cannot be negative')
    }

    if (!data.institution_id?.trim()) {
      errors.push('Institution ID is required')
    }

    // Validate SKU format if provided
    if (data.sku && data.sku.trim().length > 50) {
      errors.push('SKU cannot be longer than 50 characters')
    }

    // Validate name length
    if (data.name && data.name.trim().length > 200) {
      errors.push('Product name cannot be longer than 200 characters')
    }

    // Validate unit length
    if (data.unit && data.unit.trim().length > 20) {
      errors.push('Unit cannot be longer than 20 characters')
    }

    // Check SKU uniqueness
    if (data.sku && data.institution_id && !this.isSkuUnique(data.institution_id, data.sku, excludeId)) {
      errors.push('SKU must be unique within the institution')
    }

    return errors
  }
}

export default ProductService