import fs from 'fs'
import path from 'path'
import { generateId } from './utils'

// JSON Database implementation for demo purposes
const DB_DIR = path.join(process.cwd(), 'data')
const DB_FILE = path.join(DB_DIR, 'database.json')

// Ensure data directory exists
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true })
}

// Database structure
interface Database {
  institutions: any[]
  products: any[]
  suppliers: any[]
  employees: any[]
  purchases: any[]
  purchase_items: any[]
  inventory_batches: any[]
  inventory_movements: any[]
  productions: any[]
  sales: any[]
  sale_items: any[]
  expenses: any[]
  accounts_receivable: any[]
  accounts_payable: any[]
  audit_logs: any[]
  media: any[]
  users: any[]
}

// Initialize empty database
const initDatabase = (): Database => ({
  institutions: [],
  products: [],
  suppliers: [],
  employees: [],
  purchases: [],
  purchase_items: [],
  inventory_batches: [],
  inventory_movements: [],
  productions: [],
  sales: [],
  sale_items: [],
  expenses: [],
  accounts_receivable: [],
  accounts_payable: [],
  audit_logs: [],
  media: [],
  users: []
})

// Load database from file
const loadDatabase = (): Database => {
  try {
    if (fs.existsSync(DB_FILE)) {
      const data = fs.readFileSync(DB_FILE, 'utf8')
      return JSON.parse(data)
    }
  } catch (error) {
    console.error('Error loading database:', error)
  }
  return initDatabase()
}

// Save database to file
const saveDatabase = (db: Database): void => {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2))
  } catch (error) {
    console.error('Error saving database:', error)
  }
}

// Database operations
export class JSONDatabase {
  private static db: Database | null = null

  private static getDB(): Database {
    if (!this.db) {
      this.db = loadDatabase()
    }
    return this.db
  }

  private static save(): void {
    if (this.db) {
      saveDatabase(this.db)
    }
  }

  // Generic CRUD operations
  static insert(table: keyof Database, record: any): any {
    const db = this.getDB()
    const newRecord = {
      ...record,
      id: record.id || generateId(),
      created_at: record.created_at || new Date().toISOString()
    }
    
    db[table].push(newRecord)
    this.save()
    return newRecord
  }

  static findAll(table: keyof Database, filter?: (item: any) => boolean): any[] {
    const db = this.getDB()
    const records = db[table] as any[]
    return filter ? records.filter(filter) : records
  }

  static findOne(table: keyof Database, filter: (item: any) => boolean): any | null {
    const db = this.getDB()
    const records = db[table] as any[]
    return records.find(filter) || null
  }

  static update(table: keyof Database, id: string, updates: any): any | null {
    const db = this.getDB()
    const records = db[table] as any[]
    const index = records.findIndex(r => r.id === id)
    
    if (index !== -1) {
      records[index] = { ...records[index], ...updates }
      this.save()
      return records[index]
    }
    
    return null
  }

  static delete(table: keyof Database, id: string): boolean {
    const db = this.getDB()
    const records = db[table] as any[]
    const index = records.findIndex(r => r.id === id)
    
    if (index !== -1) {
      records.splice(index, 1)
      this.save()
      return true
    }
    
    return false
  }

  // Custom queries
  static query(callback: (db: Database) => any): any {
    const db = this.getDB()
    return callback(db)
  }

  // Transaction simulation
  static transaction<T>(callback: (db: Database) => T): T {
    const db = this.getDB()
    try {
      const result = callback(db)
      this.save()
      return result
    } catch (error) {
      // In a real database, we would rollback here
      throw error
    }
  }

  // Initialize with sample data
  static initSampleData(): void {
    const db = this.getDB()
    
    // Clear existing data
    Object.keys(db).forEach(key => {
      (db as any)[key] = []
    })

    // Add sample institutions
    const factory = this.insert('institutions', {
      name: 'مصنع اللؤلؤة للجبن',
      type: 'factory',
      metadata: {
        capacity: '30 صفيحة جبن يومياً',
        location: 'القاهرة'
      }
    })

    const lab = this.insert('institutions', {
      name: 'معمل الفرز الذهبي',
      type: 'lab',
      metadata: {
        products: ['لبن فرز', 'قشطة', 'زبدة', 'جبنة قريش'],
        location: 'الجيزة'
      }
    })

    // Add sample products
    const factoryProducts = [
      { name: 'لبن خام جاموسي', category: 'raw_milk', unit: 'لتر', price_per_unit: 12.0 },
      { name: 'جبنة بيضاء صفايح', category: 'cheese', unit: 'صفيحة', price_per_unit: 150.0 }
    ]

    const labProducts = [
      { name: 'لبن خام', category: 'raw_milk', unit: 'لتر', price_per_unit: 11.0 },
      { name: 'لبن فرز', category: 'sorted', unit: 'لتر', price_per_unit: 8.0 },
      { name: 'قشطة صفايح', category: 'cream', unit: 'صفيحة', price_per_unit: 80.0 }
    ]

    factoryProducts.forEach(product => {
      this.insert('products', { ...product, institution_id: factory.id })
    })

    labProducts.forEach(product => {
      this.insert('products', { ...product, institution_id: lab.id })
    })

    // Add sample suppliers
    const factorySupplier = this.insert('suppliers', {
      institution_id: factory.id,
      name: 'مزرعة أبو أحمد',
      contact: {
        phone: '01012345678',
        address: 'قرية الخصوص، القليوبية'
      },
      credit_limit: 50000,
      balance: 15000
    })

    const labSupplier = this.insert('suppliers', {
      institution_id: lab.id,
      name: 'مزرعة النيل',
      contact: {
        phone: '01155667788',
        address: 'قرية البراجيل، الجيزة'
      },
      credit_limit: 40000,
      balance: 8500
    })

    // Add more suppliers
    this.insert('suppliers', {
      institution_id: factory.id,
      name: 'مزرعة الفلاح',
      contact: {
        phone: '01098765432',
        address: 'قرية شبرا البلد، الغربية'
      },
      credit_limit: 30000,
      balance: 5200
    })

    this.insert('suppliers', {
      institution_id: lab.id,
      name: 'مزرعة الخير',
      contact: {
        phone: '01122334455',
        address: 'قرية البراجيل، الجيزة'
      },
      credit_limit: 25000,
      balance: 3800
    })

    // Add sample expenses for current week
    const today = new Date()
    const expenseCategories = ['كهرباء', 'مياه', 'وقود', 'صيانة', 'مواد تنظيف', 'رواتب']
    
    for (let i = 0; i < 14; i++) { // Two weeks of data
      const date = new Date(today)
      date.setDate(today.getDate() - i)
      
      // Factory expenses
      const factoryCategory = expenseCategories[Math.floor(Math.random() * expenseCategories.length)]
      const factoryAmount = Math.floor(Math.random() * 2000) + 500
      this.insert('expenses', {
        institution_id: factory.id,
        date: date.toISOString().split('T')[0],
        category: factoryCategory,
        description: `${factoryCategory} - ${factory.name}`,
        amount: factoryAmount,
        paid: Math.floor(factoryAmount * 0.8) // 80% paid
      })

      // Lab expenses
      const labCategory = expenseCategories[Math.floor(Math.random() * expenseCategories.length)]
      const labAmount = Math.floor(Math.random() * 1000) + 300
      this.insert('expenses', {
        institution_id: lab.id,
        date: date.toISOString().split('T')[0],
        category: labCategory,
        description: `${labCategory} - ${lab.name}`,
        amount: labAmount,
        paid: Math.floor(labAmount * 0.9) // 90% paid
      })
    }

    // Add sample purchases
    for (let i = 0; i < 10; i++) {
      const date = new Date(today)
      date.setDate(today.getDate() - i)
      
      // Factory purchase
      const factoryPurchase = this.insert('purchases', {
        institution_id: factory.id,
        supplier_id: factorySupplier.id,
        date: date.toISOString().split('T')[0],
        total: 0, // Will be calculated
        paid: 0,
        status: i < 3 ? 'received' : 'pending'
      })

      // Add purchase items for factory
      let factoryTotal = 0
      factoryProducts.forEach(product => {
        if (product.category === 'raw_milk') {
          const qty = Math.floor(Math.random() * 200) + 100
          const unitPrice = product.price_per_unit + (Math.random() * 2 - 1)
          const totalPrice = qty * unitPrice
          factoryTotal += totalPrice

          this.insert('purchase_items', {
            purchase_id: factoryPurchase.id,
            product_id: product.id,
            qty,
            unit_price: unitPrice,
            total_price: totalPrice
          })
        }
      })

      // Update factory purchase total
      this.update('purchases', factoryPurchase.id, {
        total: Math.round(factoryTotal * 100) / 100,
        paid: Math.round(factoryTotal * 0.7 * 100) / 100
      })

      // Lab purchase
      const labPurchase = this.insert('purchases', {
        institution_id: lab.id,
        supplier_id: labSupplier.id,
        date: date.toISOString().split('T')[0],
        total: 0,
        paid: 0,
        status: i < 5 ? 'received' : 'pending'
      })

      // Add purchase items for lab
      let labTotal = 0
      labProducts.forEach(product => {
        if (product.category === 'raw_milk') {
          const qty = Math.floor(Math.random() * 150) + 80
          const unitPrice = product.price_per_unit + (Math.random() * 1.5 - 0.75)
          const totalPrice = qty * unitPrice
          labTotal += totalPrice

          this.insert('purchase_items', {
            purchase_id: labPurchase.id,
            product_id: product.id,
            qty,
            unit_price: unitPrice,
            total_price: totalPrice
          })
        }
      })

      // Update lab purchase total
      this.update('purchases', labPurchase.id, {
        total: Math.round(labTotal * 100) / 100,
        paid: Math.round(labTotal * 0.6 * 100) / 100
      })
    }

    console.log('✅ تم إنشاء البيانات التجريبية بنجاح!')
  }
}

export default JSONDatabase