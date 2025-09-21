# Design Document

## Overview

The Dairy ERP System is designed as an offline-first, desktop-focused application that provides comprehensive management capabilities for dairy operations including sorting labs, cheese factories, and retail shops. The system architecture follows a modern web application pattern using Next.js with TypeScript, SQLite for local data storage, and a service-oriented backend design.

The system prioritizes data integrity, audit trails, and real-time reporting while maintaining the ability to operate completely offline. The architecture supports multi-institution management with strict data isolation and role-based access control.

## Architecture

### High-Level Architecture

```mermaid
graph TB
    UI[Next.js Frontend] --> API[API Routes Layer]
    API --> Services[Business Logic Services]
    Services --> DB[SQLite Database]
    Services --> Audit[Audit Service]
    Services --> Media[Media Management]
    
    subgraph "External Integrations"
        WhatsApp[WhatsApp API]
        Export[Export Services]
    end
    
    Services --> WhatsApp
    Services --> Export
    
    subgraph "Future Enhancements"
        Sync[Google Drive Sync]
        Mobile[Mobile App]
    end
    
    Services -.-> Sync
    UI -.-> Mobile
```

### Technology Stack

- **Frontend**: Next.js 14+ with App Router, TypeScript, Tailwind CSS
- **Backend**: Next.js API Routes with TypeScript
- **Database**: SQLite with WAL mode for better concurrency
- **ORM/Query Builder**: Custom lightweight DB layer using better-sqlite3
- **Authentication**: Local user accounts with role-based access
- **File Storage**: Local file system with organized directory structure
- **PDF Generation**: Puppeteer for receipt and report generation
- **Export**: SheetJS (xlsx) for Excel export capabilities
- **Future Packaging**: Electron for desktop executable

### Database Architecture

The database follows a normalized design with strong referential integrity and comprehensive audit trails. Key design principles:

- **Multi-tenancy**: All tables include `institution_id` for data isolation
- **Batch-based inventory**: All inventory operations track batches with FIFO/FEFO support
- **Immutable audit logs**: All changes recorded in append-only audit tables
- **Transactional integrity**: All multi-table operations wrapped in transactions

## Components and Interfaces

### Core Business Services

#### 1. Institution Management Service
```typescript
interface InstitutionService {
  createInstitution(data: CreateInstitutionRequest): Promise<Institution>
  updateInstitution(id: string, data: UpdateInstitutionRequest): Promise<Institution>
  getInstitutions(): Promise<Institution[]>
  getInstitution(id: string): Promise<Institution>
  deleteInstitution(id: string): Promise<void>
}
```

#### 2. Inventory Management Service
```typescript
interface InventoryService {
  createBatch(data: CreateBatchRequest): Promise<InventoryBatch>
  recordMovement(data: MovementRequest): Promise<InventoryMovement>
  getAvailableStock(productId: string, institutionId: string): Promise<StockLevel>
  selectBatchesForConsumption(productId: string, quantity: number, method: 'FIFO' | 'FEFO'): Promise<BatchSelection[]>
  getInventoryReport(institutionId: string, dateRange: DateRange): Promise<InventoryReport>
}
```

#### 3. Purchase Management Service
```typescript
interface PurchaseService {
  createPurchase(data: CreatePurchaseRequest): Promise<Purchase>
  markReceived(purchaseId: string, receivedData: ReceivedData): Promise<void>
  recordPayment(purchaseId: string, amount: number): Promise<void>
  generateReceipt(purchaseId: string): Promise<string> // Returns PDF path
  sendWhatsAppReceipt(purchaseId: string): Promise<void>
}
```

#### 4. Production Management Service
```typescript
interface ProductionService {
  createProductionRun(data: ProductionRunRequest): Promise<Production>
  validateInputAvailability(inputs: ProductionInput[]): Promise<ValidationResult>
  executeProduction(productionId: string): Promise<void>
  cancelProduction(productionId: string, reason: string): Promise<void>
  getProductionReport(institutionId: string, dateRange: DateRange): Promise<ProductionReport>
}
```

#### 5. Sales Management Service
```typescript
interface SalesService {
  createSale(data: CreateSaleRequest): Promise<Sale>
  recordPayment(saleId: string, amount: number): Promise<void>
  generateInvoice(saleId: string): Promise<string>
  getCustomerStatement(customerId: string): Promise<CustomerStatement>
}
```

#### 6. Financial Management Service
```typescript
interface FinancialService {
  recordExpense(data: ExpenseRequest): Promise<Expense>
  calculateSupplierBalance(supplierId: string): Promise<number>
  calculateCustomerBalance(customerId: string): Promise<number>
  reconcileAccounts(institutionId: string): Promise<ReconciliationReport>
  generateFinancialReport(institutionId: string, reportType: string, dateRange: DateRange): Promise<FinancialReport>
}
```

#### 7. Reporting Service
```typescript
interface ReportingService {
  generateKPIReport(institutionId: string, kpiType: KPIType, dateRange: DateRange): Promise<KPIReport>
  exportToExcel(data: any[], filename: string): Promise<string>
  exportToPDF(reportData: ReportData): Promise<string>
  getWeeklySummary(institutionId: string, weekStart: Date): Promise<WeeklySummary>
}
```

### Database Layer Interface

```typescript
interface DatabaseService {
  // Transaction management
  beginTransaction(): Promise<Transaction>
  commitTransaction(transaction: Transaction): Promise<void>
  rollbackTransaction(transaction: Transaction): Promise<void>
  
  // Query execution
  executeQuery<T>(query: string, params: any[]): Promise<T[]>
  executeScalar<T>(query: string, params: any[]): Promise<T>
  executeNonQuery(query: string, params: any[]): Promise<number>
  
  // Prepared statements
  prepare(query: string): PreparedStatement
}
```

### Audit Service Interface

```typescript
interface AuditService {
  logAction(action: AuditAction): Promise<void>
  getAuditTrail(objectType: string, objectId: string): Promise<AuditEntry[]>
  validateDataIntegrity(institutionId: string): Promise<IntegrityReport>
}
```

## Data Models

### Core Entity Models

#### Institution
```typescript
interface Institution {
  id: string
  name: string
  type: 'factory' | 'lab' | 'shop' | 'other'
  metadata: Record<string, any>
  createdAt: Date
}
```

#### Product
```typescript
interface Product {
  id: string
  institutionId: string
  sku: string
  name: string
  category: 'raw_milk' | 'cream' | 'butter' | 'cheese' | 'byproduct' | 'input'
  unit: string
  pricePerUnit: number
  createdAt: Date
}
```

#### Inventory Batch
```typescript
interface InventoryBatch {
  id: string
  institutionId: string
  productId: string
  qtyOnHand: number
  unit: string
  receivedDate: Date
  sourceType: 'purchase' | 'production' | 'adjustment'
  sourceId: string
  costPerUnit: number
  expiryDate?: Date
  createdAt: Date
}
```

#### Purchase
```typescript
interface Purchase {
  id: string
  institutionId: string
  supplierId: string
  date: Date
  total: number
  paid: number
  status: 'pending' | 'received' | 'partially_paid' | 'paid'
  docImagePath?: string
  receivedAt?: Date
  createdAt: Date
  items: PurchaseItem[]
}
```

#### Production
```typescript
interface Production {
  id: string
  institutionId: string
  date: Date
  productId: string // Output product
  inputSummary: ProductionInput[]
  outputQty: number
  unit: string
  costTotal: number
  status: 'planned' | 'in_progress' | 'completed' | 'cancelled'
  createdAt: Date
}
```

### Database Schema Design

The database schema implements the following key tables with proper indexing and constraints:

1. **institutions** - Multi-tenant institution management
2. **products** - Product catalog per institution
3. **suppliers** - Supplier management with balance tracking
4. **employees** - Employee and wage management
5. **purchases** / **purchase_items** - Purchase order management
6. **inventory_batches** - Batch-based inventory tracking
7. **inventory_movements** - All inventory in/out movements
8. **productions** - Production run tracking
9. **sales** / **sale_items** - Sales transaction management
10. **expenses** - Expense tracking and categorization
11. **accounts_payable** / **accounts_receivable** - Financial account management
12. **audit_logs** - Comprehensive audit trail
13. **media** - File attachment management
14. **users** / **user_roles** - Authentication and authorization

## Error Handling

### Error Categories

1. **Validation Errors**: Input validation failures, business rule violations
2. **Database Errors**: Constraint violations, transaction failures
3. **Business Logic Errors**: Insufficient inventory, invalid operations
4. **External Service Errors**: WhatsApp API failures, file system errors
5. **Authentication Errors**: Invalid credentials, insufficient permissions

### Error Handling Strategy

```typescript
interface ErrorResponse {
  error: {
    code: string
    message: string
    details?: any
    timestamp: Date
  }
}

// Error codes follow pattern: DOMAIN_OPERATION_REASON
// Examples: INVENTORY_MOVEMENT_INSUFFICIENT_STOCK, PURCHASE_CREATE_INVALID_SUPPLIER
```

### Transaction Error Handling

All multi-table operations are wrapped in database transactions with proper rollback on failure:

```typescript
async function createPurchaseWithInventory(purchaseData: CreatePurchaseRequest): Promise<Purchase> {
  const transaction = await db.beginTransaction()
  try {
    const purchase = await purchaseService.create(purchaseData, transaction)
    await inventoryService.createBatches(purchase.items, transaction)
    await auditService.logPurchaseCreation(purchase, transaction)
    await db.commitTransaction(transaction)
    return purchase
  } catch (error) {
    await db.rollbackTransaction(transaction)
    throw error
  }
}
```

## Testing Strategy

### Unit Testing
- Service layer business logic testing
- Database query testing with test database
- Validation logic testing
- Calculation accuracy testing

### Integration Testing
- API endpoint testing
- Database transaction testing
- Multi-service workflow testing
- File upload and media handling testing

### End-to-End Testing
- Complete business workflow testing
- Report generation testing
- Export functionality testing
- User role and permission testing

### Test Data Management
- Seed data for consistent testing
- Test database isolation
- Automated test data cleanup
- Performance testing with realistic data volumes

### Key Test Scenarios

1. **Purchase Flow**: Create purchase → Mark received → Generate inventory batches → Send WhatsApp receipt
2. **Production Flow**: Validate inputs → Consume inventory → Create output batches → Update costs
3. **Sales Flow**: Check inventory → Create sale → Update customer balance → Generate invoice
4. **Reporting Flow**: Generate all 15 KPI reports with various date ranges and institutions
5. **Audit Trail**: Verify all operations create proper audit entries
6. **Data Integrity**: Test referential integrity and constraint enforcement
7. **Concurrency**: Test multiple simultaneous operations
8. **Error Recovery**: Test transaction rollback and error handling

The testing strategy ensures data integrity, business rule enforcement, and system reliability across all operational scenarios.