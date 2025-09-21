// Core entity types
export interface Institution {
  id: string
  name: string
  type: 'factory' | 'lab' | 'shop' | 'other'
  metadata: Record<string, any>
  created_at: Date
}

export interface Product {
  id: string
  institution_id: string
  sku?: string
  name: string
  category: 'raw_milk' | 'cream' | 'butter' | 'cheese' | 'byproduct' | 'input' | 'sorted'
  unit: string
  price_per_unit: number
  created_at: Date
}

export interface Supplier {
  id: string
  institution_id: string
  name: string
  contact: Record<string, any>
  credit_limit: number
  balance: number
  created_at: Date
}

export interface Employee {
  id: string
  institution_id: string
  name: string
  role?: string
  wage: number
  created_at: Date
}

export interface Purchase {
  id: string
  institution_id: string
  supplier_id: string
  date: string
  total: number
  paid: number
  status: 'pending' | 'received' | 'partially_paid' | 'paid'
  doc_image_path?: string
  received_at?: Date
  created_at: Date
  items?: PurchaseItem[]
}

export interface PurchaseItem {
  id: string
  purchase_id: string
  product_id: string
  qty: number
  unit_price: number
  total_price: number
}

export interface InventoryBatch {
  id: string
  institution_id: string
  product_id: string
  qty_on_hand: number
  unit: string
  received_date: string
  source_type: 'purchase' | 'production' | 'adjustment'
  source_id?: string
  cost_per_unit: number
  expiry_date?: string
  created_at: Date
}

export interface InventoryMovement {
  id: string
  institution_id: string
  batch_id?: string
  product_id: string
  movement_type: 'in' | 'out'
  qty: number
  unit: string
  related_type?: 'sale' | 'production' | 'waste' | 'transfer' | 'adjustment' | 'purchase'
  related_id?: string
  created_at: Date
  metadata: Record<string, any>
}

export interface Production {
  id: string
  institution_id: string
  date: string
  product_id: string
  input_summary: ProductionInput[]
  output_qty: number
  unit: string
  cost_total: number
  status: 'planned' | 'in_progress' | 'completed' | 'cancelled'
  created_at: Date
}

export interface ProductionInput {
  product_id: string
  qty: number
  cost_per_unit?: number
}

export interface Customer {
  id: string
  institution_id: string
  name: string
  contact: Record<string, any>
  credit_limit: number
  balance: number
  created_at: Date
}

export interface Sale {
  id: string
  institution_id: string
  customer_id?: string
  customer_name?: string
  date: string
  total: number
  paid: number
  status: 'pending' | 'partially_paid' | 'paid'
  doc_image_path?: string
  created_at: Date
  items?: SaleItem[]
}

export interface SaleItem {
  id: string
  sale_id: string
  product_id: string
  qty: number
  unit_price: number
  total_price: number
}

export interface Expense {
  id: string
  institution_id: string
  date: string
  category: string
  description?: string
  amount: number
  paid: number
  receipt_image?: string
  created_at: Date
}

export interface AccountsReceivable {
  id: string
  institution_id: string
  ref_id?: string
  debtor: string
  amount: number
  paid: number
  due_date?: string
  status: 'pending' | 'paid' | 'overdue'
  created_at: Date
}

export interface AccountsPayable {
  id: string
  institution_id: string
  ref_id?: string
  creditor: string
  amount: number
  paid: number
  due_date?: string
  status: 'pending' | 'paid' | 'overdue'
  created_at: Date
}

export interface AuditLog {
  id: string
  institution_id?: string
  actor_id?: string
  action: string
  object_type: string
  object_id?: string
  delta: Record<string, any>
  metadata: Record<string, any>
  created_at: Date
}

export interface Media {
  id: string
  institution_id?: string
  type: 'image' | 'pdf' | 'document'
  path: string
  hash: string
  original_name: string
  size: number
  mime_type: string
  created_at: Date
}

export interface User {
  id: string
  username: string
  password_hash: string
  role: 'admin' | 'accountant' | 'operator' | 'auditor'
  institution_id?: string
  created_at: Date
}

// KPI Report types
export interface KPIReport {
  title: string
  value: number
  unit?: string
  period: string
  institution_id: string
}

export interface WeeklySummary {
  institution_id: string
  week_start: string
  week_end: string
  total_expenses: number
  total_raw_milk_in: number
  total_production_out: number
  total_debt: number
  total_collections: number
  total_sorting: number
  total_milk_liters: number
  total_milk_price: number
  total_cream_out: number
  supplier_balances: SupplierBalance[]
  total_wages: number
}

export interface SupplierBalance {
  id: string
  name: string
  balance: number
}

// Request/Response types
export interface CreateInstitutionRequest {
  name: string
  type: 'factory' | 'lab' | 'shop' | 'other'
  metadata?: Record<string, any>
}

export interface CreateProductRequest {
  institution_id: string
  sku?: string
  name: string
  category: 'raw_milk' | 'cream' | 'butter' | 'cheese' | 'byproduct' | 'input' | 'sorted'
  unit: string
  price_per_unit: number
}

export interface CreatePurchaseRequest {
  institution_id: string
  supplier_id: string
  date: string
  items: {
    product_id: string
    qty: number
    unit_price: number
  }[]
  doc_image?: File
}

export interface CreateProductionRequest {
  institution_id: string
  date: string
  product_id: string
  inputs: ProductionInput[]
  output_qty: number
  unit: string
}

export interface CreateCustomerRequest {
  institution_id: string
  name: string
  contact?: Record<string, any>
  credit_limit?: number
}

export interface CreateSaleRequest {
  institution_id: string
  customer_id?: string
  customer_name?: string
  date: string
  items: {
    product_id: string
    qty: number
    unit_price: number
  }[]
  doc_image?: File
}

export interface CustomerStatement {
  customer: Customer
  transactions: Array<{
    id: string
    date: string
    type: 'sale' | 'payment'
    description: string
    amount: number
    balance: number
  }>
  summary: {
    total_sales: number
    total_payments: number
    current_balance: number
  }
}

export interface CreateExpenseRequest {
  institution_id: string
  date: string
  category: string
  description?: string
  amount: number
  paid?: number
  receipt_image?: File
}

// API Response types
export interface ApiResponse<T> {
  success: boolean
  data?: T
  error?: {
    code: string
    message: string
    details?: any
  }
}

export interface PaginatedResponse<T> {
  data: T[]
  total: number
  page: number
  limit: number
  hasMore: boolean
}

// Date range type
export interface DateRange {
  from: string
  to: string
}

// Database and utility types
export interface DatabaseStats {
  pageCount: number
  pageSize: number
  databaseSize: number
  walSize: number
  totalSize: number
}

export interface StorageStats {
  totalFiles: number
  totalSize: number
  byType: Record<string, { count: number; size: number }>
}

export interface IntegrityReport {
  valid: boolean
  issues: string[]
  warnings: string[]
  checkedAt: Date
  institutionId: string
}

export interface RepairResult {
  success: boolean
  repairedCount: number
  repairs: string[]
  repairedAt: Date
}

export interface AuditStatistics {
  totalEntries: number
  actionCounts: Record<string, number>
  objectTypeCounts: Record<string, number>
  dailyActivity: Array<{
    action: string
    object_type: string
    count: number
    date: string
  }>
}

// Error handling types
export interface ErrorResponse {
  success: false
  error: {
    code: string
    message: string
    category: string
    severity: string
    details?: any
    timestamp: string
    requestId?: string
  }
}

export interface SuccessResponse<T = any> {
  success: true
  data: T
  timestamp: string
  requestId?: string
}