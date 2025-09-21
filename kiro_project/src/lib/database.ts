import Database from 'better-sqlite3'
import path from 'path'
import fs from 'fs'

// Database configuration
const DB_PATH = process.env.DB_PATH || path.join(process.cwd(), 'data', 'dairy_erp.db')
const DB_DIR = path.dirname(DB_PATH)

// Ensure data directory exists
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true })
}

// Initialize database with WAL mode for better concurrency
const db = new Database(DB_PATH)
db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')
db.pragma('synchronous = NORMAL')

// Database schema creation
export const createTables = () => {
  // WhatsApp messages table
  db.exec(`
    CREATE TABLE IF NOT EXISTS whatsapp_messages (
      id TEXT PRIMARY KEY,
      to_number TEXT NOT NULL,
      message TEXT NOT NULL,
      media_id TEXT,
      template_id TEXT,
      status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'delivered', 'failed', 'retry')),
      attempts INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      sent_at DATETIME,
      delivered_at DATETIME,
      error_message TEXT,
      institution_id TEXT NOT NULL,
      related_type TEXT CHECK (related_type IN ('purchase', 'sale', 'expense')),
      related_id TEXT,
      FOREIGN KEY (institution_id) REFERENCES institutions(id)
    )
  `)

  // Queue jobs table
  db.exec(`
    CREATE TABLE IF NOT EXISTS queue_jobs (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL CHECK (type IN ('whatsapp_send', 'whatsapp_retry', 'whatsapp_status_check')),
      payload TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'retry')),
      attempts INTEGER DEFAULT 0,
      max_attempts INTEGER DEFAULT 3,
      next_run_at DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      completed_at DATETIME,
      error_message TEXT,
      institution_id TEXT NOT NULL,
      FOREIGN KEY (institution_id) REFERENCES institutions(id)
    )
  `)

  // Create indexes for WhatsApp tables
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_institution_id ON whatsapp_messages(institution_id);
    CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_status ON whatsapp_messages(status);
    CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_related ON whatsapp_messages(related_type, related_id);
    CREATE INDEX IF NOT EXISTS idx_queue_jobs_status ON queue_jobs(status);
    CREATE INDEX IF NOT EXISTS idx_queue_jobs_next_run ON queue_jobs(next_run_at);
    CREATE INDEX IF NOT EXISTS idx_queue_jobs_institution_id ON queue_jobs(institution_id);
  `)
  // Institutions table
  db.exec(`
    CREATE TABLE IF NOT EXISTS institutions (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('factory', 'lab', 'shop', 'other')),
      metadata TEXT DEFAULT '{}',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)

  // Products table
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      institution_id TEXT NOT NULL,
      sku TEXT,
      name TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('raw_milk', 'cream', 'butter', 'cheese', 'byproduct', 'input', 'sorted')),
      unit TEXT NOT NULL,
      price_per_unit REAL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (institution_id) REFERENCES institutions(id)
    )
  `)

  // Suppliers table
  db.exec(`
    CREATE TABLE IF NOT EXISTS suppliers (
      id TEXT PRIMARY KEY,
      institution_id TEXT NOT NULL,
      name TEXT NOT NULL,
      contact TEXT DEFAULT '{}',
      phone TEXT,
      credit_limit REAL DEFAULT 0,
      balance REAL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (institution_id) REFERENCES institutions(id)
    )
  `)

  // Employees table
  db.exec(`
    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      institution_id TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT,
      wage REAL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (institution_id) REFERENCES institutions(id)
    )
  `)

  // Purchases table
  db.exec(`
    CREATE TABLE IF NOT EXISTS purchases (
      id TEXT PRIMARY KEY,
      institution_id TEXT NOT NULL,
      supplier_id TEXT NOT NULL,
      date DATE NOT NULL,
      total REAL NOT NULL,
      paid REAL DEFAULT 0,
      status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'received', 'partially_paid', 'paid')),
      doc_image_path TEXT,
      received_at DATETIME,
      receipt_sent INTEGER DEFAULT 0,
      receipt_sent_at DATETIME,
      receipt_pdf_id TEXT,
      whatsapp_message_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (institution_id) REFERENCES institutions(id),
      FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
    )
  `)

  // Purchase items table
  db.exec(`
    CREATE TABLE IF NOT EXISTS purchase_items (
      id TEXT PRIMARY KEY,
      purchase_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      qty REAL NOT NULL,
      unit_price REAL NOT NULL,
      total_price REAL NOT NULL,
      FOREIGN KEY (purchase_id) REFERENCES purchases(id),
      FOREIGN KEY (product_id) REFERENCES products(id)
    )
  `)

  // Inventory batches table
  db.exec(`
    CREATE TABLE IF NOT EXISTS inventory_batches (
      id TEXT PRIMARY KEY,
      institution_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      qty_on_hand REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL,
      received_date DATE NOT NULL,
      source_type TEXT NOT NULL CHECK (source_type IN ('purchase', 'production', 'adjustment')),
      source_id TEXT,
      cost_per_unit REAL NOT NULL,
      expiry_date DATE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (institution_id) REFERENCES institutions(id),
      FOREIGN KEY (product_id) REFERENCES products(id)
    )
  `)

  // Inventory movements table
  db.exec(`
    CREATE TABLE IF NOT EXISTS inventory_movements (
      id TEXT PRIMARY KEY,
      institution_id TEXT NOT NULL,
      batch_id TEXT,
      product_id TEXT NOT NULL,
      movement_type TEXT NOT NULL CHECK (movement_type IN ('in', 'out')),
      qty REAL NOT NULL,
      unit TEXT NOT NULL,
      related_type TEXT CHECK (related_type IN ('sale', 'production', 'waste', 'transfer', 'adjustment', 'purchase')),
      related_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      metadata TEXT DEFAULT '{}',
      FOREIGN KEY (institution_id) REFERENCES institutions(id),
      FOREIGN KEY (batch_id) REFERENCES inventory_batches(id),
      FOREIGN KEY (product_id) REFERENCES products(id)
    )
  `)

  // Productions table
  db.exec(`
    CREATE TABLE IF NOT EXISTS productions (
      id TEXT PRIMARY KEY,
      institution_id TEXT NOT NULL,
      date DATE NOT NULL,
      product_id TEXT NOT NULL,
      input_summary TEXT NOT NULL DEFAULT '[]',
      output_qty REAL NOT NULL,
      unit TEXT NOT NULL,
      cost_total REAL NOT NULL DEFAULT 0,
      status TEXT DEFAULT 'completed' CHECK (status IN ('planned', 'in_progress', 'completed', 'cancelled')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (institution_id) REFERENCES institutions(id),
      FOREIGN KEY (product_id) REFERENCES products(id)
    )
  `)

  // Customers table
  db.exec(`
    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      institution_id TEXT NOT NULL,
      name TEXT NOT NULL,
      contact TEXT DEFAULT '{}',
      phone TEXT,
      credit_limit REAL DEFAULT 0,
      balance REAL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (institution_id) REFERENCES institutions(id)
    )
  `)

  // Sales table
  db.exec(`
    CREATE TABLE IF NOT EXISTS sales (
      id TEXT PRIMARY KEY,
      institution_id TEXT NOT NULL,
      customer_id TEXT,
      customer_name TEXT,
      date DATE NOT NULL,
      total REAL NOT NULL,
      paid REAL DEFAULT 0,
      status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'partially_paid', 'paid')),
      doc_image_path TEXT,
      receipt_sent INTEGER DEFAULT 0,
      receipt_sent_at DATETIME,
      receipt_pdf_id TEXT,
      whatsapp_message_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (institution_id) REFERENCES institutions(id),
      FOREIGN KEY (customer_id) REFERENCES customers(id)
    )
  `)

  // Sale items table
  db.exec(`
    CREATE TABLE IF NOT EXISTS sale_items (
      id TEXT PRIMARY KEY,
      sale_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      qty REAL NOT NULL,
      unit_price REAL NOT NULL,
      total_price REAL NOT NULL,
      FOREIGN KEY (sale_id) REFERENCES sales(id),
      FOREIGN KEY (product_id) REFERENCES products(id)
    )
  `)

  // Expenses table
  db.exec(`
    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      institution_id TEXT NOT NULL,
      date DATE NOT NULL,
      category TEXT NOT NULL,
      description TEXT,
      amount REAL NOT NULL,
      paid REAL DEFAULT 0,
      receipt_image TEXT,
      receipt_sent INTEGER DEFAULT 0,
      receipt_sent_at DATETIME,
      receipt_pdf_id TEXT,
      whatsapp_message_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (institution_id) REFERENCES institutions(id)
    )
  `)

  // Accounts receivable table
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts_receivable (
      id TEXT PRIMARY KEY,
      institution_id TEXT NOT NULL,
      ref_id TEXT,
      debtor TEXT NOT NULL,
      amount REAL NOT NULL,
      paid REAL DEFAULT 0,
      due_date DATE,
      status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'overdue')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (institution_id) REFERENCES institutions(id)
    )
  `)

  // Accounts payable table
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts_payable (
      id TEXT PRIMARY KEY,
      institution_id TEXT NOT NULL,
      ref_id TEXT,
      creditor TEXT NOT NULL,
      amount REAL NOT NULL,
      paid REAL DEFAULT 0,
      due_date DATE,
      status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'overdue')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (institution_id) REFERENCES institutions(id)
    )
  `)

  // Audit logs table
  db.exec(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      institution_id TEXT,
      actor_id TEXT,
      action TEXT NOT NULL,
      object_type TEXT NOT NULL,
      object_id TEXT,
      delta TEXT DEFAULT '{}',
      metadata TEXT DEFAULT '{}',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (institution_id) REFERENCES institutions(id)
    )
  `)

  // Media table
  db.exec(`
    CREATE TABLE IF NOT EXISTS media (
      id TEXT PRIMARY KEY,
      institution_id TEXT,
      type TEXT NOT NULL CHECK (type IN ('image', 'pdf', 'document')),
      path TEXT NOT NULL,
      hash TEXT NOT NULL,
      original_name TEXT NOT NULL,
      size INTEGER NOT NULL,
      mime_type TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (institution_id) REFERENCES institutions(id)
    )
  `)

  // Users table
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'accountant', 'operator', 'auditor')),
      institution_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (institution_id) REFERENCES institutions(id)
    )
  `)

  // Create indexes for better performance
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_products_institution ON products(institution_id);
    CREATE INDEX IF NOT EXISTS idx_purchases_institution_date ON purchases(institution_id, date);
    CREATE INDEX IF NOT EXISTS idx_inventory_batches_institution_product ON inventory_batches(institution_id, product_id);
    CREATE INDEX IF NOT EXISTS idx_inventory_movements_institution_date ON inventory_movements(institution_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_customers_institution ON customers(institution_id);
    CREATE INDEX IF NOT EXISTS idx_sales_institution_date ON sales(institution_id, date);
    CREATE INDEX IF NOT EXISTS idx_sales_customer ON sales(customer_id);
    CREATE INDEX IF NOT EXISTS idx_expenses_institution_date ON expenses(institution_id, date);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_institution_date ON audit_logs(institution_id, created_at);
  `)
}

// Enhanced Database Service with transaction management and utilities
export class DatabaseService {
  private static instance: DatabaseService
  private db: Database.Database
  private preparedStatements: Map<string, Database.Statement> = new Map()

  private constructor() {
    this.db = db
  }

  public static getInstance(): DatabaseService {
    if (!DatabaseService.instance) {
      DatabaseService.instance = new DatabaseService()
    }
    return DatabaseService.instance
  }

  // Transaction management
  public beginTransaction(): Database.Transaction {
    return this.db.transaction(() => {})
  }

  public withTransaction<T>(callback: (db: Database.Database) => T): T {
    const transaction = this.db.transaction(callback)
    return transaction(this.db)
  }

  public async withAsyncTransaction<T>(callback: (db: Database.Database) => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(() => {
        callback(this.db).then(resolve).catch(reject)
      })
      try {
        transaction(this.db)
      } catch (error) {
        reject(error)
      }
    })
  }

  // Prepared statement utilities
  public prepare(query: string, key?: string): Database.Statement {
    const statementKey = key || query
    
    if (!this.preparedStatements.has(statementKey)) {
      const statement = this.db.prepare(query)
      this.preparedStatements.set(statementKey, statement)
    }
    
    return this.preparedStatements.get(statementKey)!
  }

  public executeQuery<T = any>(query: string, params: any[] = []): T[] {
    try {
      const statement = this.prepare(query)
      return statement.all(...params) as T[]
    } catch (error) {
      throw new DatabaseError('QUERY_EXECUTION_FAILED', `Failed to execute query: ${error}`, { query, params })
    }
  }

  public executeScalar<T = any>(query: string, params: any[] = []): T | undefined {
    try {
      const statement = this.prepare(query)
      const result = statement.get(...params) as any
      return result ? Object.values(result)[0] as T : undefined
    } catch (error) {
      throw new DatabaseError('SCALAR_EXECUTION_FAILED', `Failed to execute scalar query: ${error}`, { query, params })
    }
  }

  public executeNonQuery(query: string, params: any[] = []): number {
    try {
      const statement = this.prepare(query)
      const result = statement.run(...params)
      return result.changes
    } catch (error) {
      throw new DatabaseError('NON_QUERY_EXECUTION_FAILED', `Failed to execute non-query: ${error}`, { query, params })
    }
  }

  public executeBatch(queries: Array<{ query: string; params: any[] }>): void {
    this.withTransaction(() => {
      for (const { query, params } of queries) {
        this.executeNonQuery(query, params)
      }
    })
  }

  // Query helpers
  public insert(table: string, data: Record<string, any>): string {
    const columns = Object.keys(data)
    const placeholders = columns.map(() => '?').join(', ')
    const values = Object.values(data)
    
    const query = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`
    
    try {
      const statement = this.prepare(query)
      const result = statement.run(...values)
      return result.lastInsertRowid.toString()
    } catch (error) {
      throw new DatabaseError('INSERT_FAILED', `Failed to insert into ${table}: ${error}`, { table, data })
    }
  }

  public update(table: string, data: Record<string, any>, where: Record<string, any>): number {
    const setClause = Object.keys(data).map(key => `${key} = ?`).join(', ')
    const whereClause = Object.keys(where).map(key => `${key} = ?`).join(' AND ')
    const values = [...Object.values(data), ...Object.values(where)]
    
    const query = `UPDATE ${table} SET ${setClause} WHERE ${whereClause}`
    
    try {
      return this.executeNonQuery(query, values)
    } catch (error) {
      throw new DatabaseError('UPDATE_FAILED', `Failed to update ${table}: ${error}`, { table, data, where })
    }
  }

  public delete(table: string, where: Record<string, any>): number {
    const whereClause = Object.keys(where).map(key => `${key} = ?`).join(' AND ')
    const values = Object.values(where)
    
    const query = `DELETE FROM ${table} WHERE ${whereClause}`
    
    try {
      return this.executeNonQuery(query, values)
    } catch (error) {
      throw new DatabaseError('DELETE_FAILED', `Failed to delete from ${table}: ${error}`, { table, where })
    }
  }

  public findById<T = any>(table: string, id: string): T | undefined {
    const query = `SELECT * FROM ${table} WHERE id = ?`
    const results = this.executeQuery<T>(query, [id])
    return results[0]
  }

  public findByField<T = any>(table: string, field: string, value: any): T[] {
    const query = `SELECT * FROM ${table} WHERE ${field} = ?`
    return this.executeQuery<T>(query, [value])
  }

  public count(table: string, where?: Record<string, any>): number {
    let query = `SELECT COUNT(*) as count FROM ${table}`
    const params: any[] = []
    
    if (where && Object.keys(where).length > 0) {
      const whereClause = Object.keys(where).map(key => `${key} = ?`).join(' AND ')
      query += ` WHERE ${whereClause}`
      params.push(...Object.values(where))
    }
    
    const result = this.executeScalar<number>(query, params)
    return result || 0
  }

  public exists(table: string, where: Record<string, any>): boolean {
    return this.count(table, where) > 0
  }

  // Database health and maintenance
  public vacuum(): void {
    this.db.exec('VACUUM')
  }

  public analyze(): void {
    this.db.exec('ANALYZE')
  }

  public checkpoint(): void {
    this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  }

  public getStats(): DatabaseStats {
    const pageCount = this.executeScalar<number>('PRAGMA page_count') || 0
    const pageSize = this.executeScalar<number>('PRAGMA page_size') || 0
    const walSize = this.executeScalar<number>('PRAGMA wal_checkpoint') || 0
    
    return {
      pageCount,
      pageSize,
      databaseSize: pageCount * pageSize,
      walSize,
      totalSize: (pageCount * pageSize) + walSize
    }
  }

  // Close database connection
  public close(): void {
    this.preparedStatements.clear()
    this.db.close()
  }
}

// Database error class
export class DatabaseError extends Error {
  public code: string
  public details?: any

  constructor(code: string, message: string, details?: any) {
    super(message)
    this.name = 'DatabaseError'
    this.code = code
    this.details = details
  }
}

// Database statistics interface
export interface DatabaseStats {
  pageCount: number
  pageSize: number
  databaseSize: number
  walSize: number
  totalSize: number
}

// Transaction wrapper (backward compatibility)
export const withTransaction = <T>(callback: (db: Database.Database) => T): T => {
  const dbService = DatabaseService.getInstance()
  return dbService.withTransaction(callback)
}

// Initialize database
createTables()

// Export singleton instance
export const dbService = DatabaseService.getInstance()

export default db