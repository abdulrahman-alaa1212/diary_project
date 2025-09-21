const Database = require('better-sqlite3')
const path = require('path')
const { v4: uuidv4 } = require('uuid')

// Database path
const DB_PATH = path.join(__dirname, '..', 'data', 'dairy_erp.db')

// Initialize database
const db = new Database(DB_PATH)

// Enable foreign keys
db.pragma('foreign_keys = ON')

console.log('🌱 بدء إدخال البيانات التجريبية...')

try {
  // Create sample institutions
  const institutions = [
    {
      id: uuidv4(),
      name: 'مصنع اللؤلؤة للجبن',
      type: 'factory',
      metadata: JSON.stringify({
        capacity: '30 صفيحة جبن يومياً',
        location: 'القاهرة'
      })
    },
    {
      id: uuidv4(),
      name: 'معمل الفرز الذهبي',
      type: 'lab',
      metadata: JSON.stringify({
        products: ['لبن فرز', 'قشطة', 'زبدة', 'جبنة قريش'],
        location: 'الجيزة'
      })
    }
  ]

  console.log('📍 إضافة المؤسسات...')
  const insertInstitution = db.prepare(`
    INSERT INTO institutions (id, name, type, metadata)
    VALUES (?, ?, ?, ?)
  `)

  institutions.forEach(institution => {
    insertInstitution.run(institution.id, institution.name, institution.type, institution.metadata)
  })

  // Create sample products for each institution
  console.log('🥛 إضافة المنتجات...')
  const products = []
  
  // Products for factory
  const factoryProducts = [
    { name: 'لبن خام جاموسي', category: 'raw_milk', unit: 'لتر', price: 12.0 },
    { name: 'لبن خام بقري', category: 'raw_milk', unit: 'لتر', price: 10.0 },
    { name: 'جبنة بيضاء صفايح', category: 'cheese', unit: 'صفيحة', price: 150.0 },
    { name: 'شرش الجبنة', category: 'byproduct', unit: 'لتر', price: 2.0 }
  ]

  // Products for lab
  const labProducts = [
    { name: 'لبن خام', category: 'raw_milk', unit: 'لتر', price: 11.0 },
    { name: 'لبن فرز', category: 'sorted', unit: 'لتر', price: 8.0 },
    { name: 'قشطة صفايح', category: 'cream', unit: 'صفيحة', price: 80.0 },
    { name: 'زبدة جاموسي', category: 'butter', unit: 'كيلو', price: 120.0 },
    { name: 'زبدة بقري', category: 'butter', unit: 'كيلو', price: 100.0 },
    { name: 'جبنة قريش', category: 'cheese', unit: 'كيلو', price: 45.0 },
    { name: 'جبنة قديمة', category: 'cheese', unit: 'كيلو', price: 60.0 }
  ]

  const insertProduct = db.prepare(`
    INSERT INTO products (id, institution_id, name, category, unit, price_per_unit)
    VALUES (?, ?, ?, ?, ?, ?)
  `)

  // Add factory products
  factoryProducts.forEach(product => {
    const productId = uuidv4()
    insertProduct.run(productId, institutions[0].id, product.name, product.category, product.unit, product.price)
    products.push({ id: productId, institution_id: institutions[0].id, ...product })
  })

  // Add lab products
  labProducts.forEach(product => {
    const productId = uuidv4()
    insertProduct.run(productId, institutions[1].id, product.name, product.category, product.unit, product.price)
    products.push({ id: productId, institution_id: institutions[1].id, ...product })
  })

  // Create sample suppliers
  console.log('🚚 إضافة الموردين...')
  const suppliers = [
    {
      id: uuidv4(),
      institution_id: institutions[0].id,
      name: 'مزرعة أبو أحمد',
      contact: JSON.stringify({
        phone: '01012345678',
        address: 'قرية الخصوص، القليوبية'
      }),
      credit_limit: 50000,
      balance: 0
    },
    {
      id: uuidv4(),
      institution_id: institutions[0].id,
      name: 'مزرعة الفلاح',
      contact: JSON.stringify({
        phone: '01098765432',
        address: 'قرية شبرا البلد، الغربية'
      }),
      credit_limit: 30000,
      balance: 0
    },
    {
      id: uuidv4(),
      institution_id: institutions[1].id,
      name: 'مزرعة النيل',
      contact: JSON.stringify({
        phone: '01155667788',
        address: 'قرية البراجيل، الجيزة'
      }),
      credit_limit: 40000,
      balance: 0
    }
  ]

  const insertSupplier = db.prepare(`
    INSERT INTO suppliers (id, institution_id, name, contact, credit_limit, balance)
    VALUES (?, ?, ?, ?, ?, ?)
  `)

  suppliers.forEach(supplier => {
    insertSupplier.run(
      supplier.id,
      supplier.institution_id,
      supplier.name,
      supplier.contact,
      supplier.credit_limit,
      supplier.balance
    )
  })

  // Create sample employees
  console.log('👥 إضافة الموظفين...')
  const employees = [
    {
      id: uuidv4(),
      institution_id: institutions[0].id,
      name: 'محمد أحمد',
      role: 'عامل إنتاج',
      wage: 3000
    },
    {
      id: uuidv4(),
      institution_id: institutions[0].id,
      name: 'علي حسن',
      role: 'مشرف إنتاج',
      wage: 4500
    },
    {
      id: uuidv4(),
      institution_id: institutions[1].id,
      name: 'فاطمة محمود',
      role: 'عاملة فرز',
      wage: 2800
    },
    {
      id: uuidv4(),
      institution_id: institutions[1].id,
      name: 'أحمد سالم',
      role: 'سائق',
      wage: 3200
    }
  ]

  const insertEmployee = db.prepare(`
    INSERT INTO employees (id, institution_id, name, role, wage)
    VALUES (?, ?, ?, ?, ?)
  `)

  employees.forEach(employee => {
    insertEmployee.run(
      employee.id,
      employee.institution_id,
      employee.name,
      employee.role,
      employee.wage
    )
  })

  // Create sample purchases
  console.log('🛒 إضافة المشتريات...')
  const purchases = []
  const today = new Date()
  
  // Create purchases for the last 7 days
  for (let i = 0; i < 7; i++) {
    const purchaseDate = new Date(today)
    purchaseDate.setDate(today.getDate() - i)
    const dateStr = purchaseDate.toISOString().split('T')[0]

    // Factory purchase
    const factoryPurchase = {
      id: uuidv4(),
      institution_id: institutions[0].id,
      supplier_id: suppliers[0].id,
      date: dateStr,
      total: 0,
      paid: 0,
      status: 'received'
    }

    // Lab purchase
    const labPurchase = {
      id: uuidv4(),
      institution_id: institutions[1].id,
      supplier_id: suppliers[2].id,
      date: dateStr,
      total: 0,
      paid: 0,
      status: 'received'
    }

    purchases.push(factoryPurchase, labPurchase)
  }

  const insertPurchase = db.prepare(`
    INSERT INTO purchases (id, institution_id, supplier_id, date, total, paid, status, received_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
  `)

  const insertPurchaseItem = db.prepare(`
    INSERT INTO purchase_items (id, purchase_id, product_id, qty, unit_price, total_price)
    VALUES (?, ?, ?, ?, ?, ?)
  `)

  const insertInventoryBatch = db.prepare(`
    INSERT INTO inventory_batches (id, institution_id, product_id, qty_on_hand, unit, received_date, source_type, source_id, cost_per_unit)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const insertInventoryMovement = db.prepare(`
    INSERT INTO inventory_movements (id, institution_id, batch_id, product_id, movement_type, qty, unit, related_type, related_id, metadata)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  purchases.forEach(purchase => {
    // Get raw milk products for this institution
    const rawMilkProducts = products.filter(p => 
      p.institution_id === purchase.institution_id && p.category === 'raw_milk'
    )

    let purchaseTotal = 0

    rawMilkProducts.forEach(product => {
      const qty = Math.floor(Math.random() * 200) + 100 // 100-300 liters
      const unitPrice = product.price + (Math.random() * 2 - 1) // ±1 EGP variation
      const totalPrice = qty * unitPrice

      purchaseTotal += totalPrice

      // Insert purchase item
      const itemId = uuidv4()
      insertPurchaseItem.run(itemId, purchase.id, product.id, qty, unitPrice, totalPrice)

      // Create inventory batch
      const batchId = uuidv4()
      insertInventoryBatch.run(
        batchId,
        purchase.institution_id,
        product.id,
        qty,
        product.unit,
        purchase.date,
        'purchase',
        purchase.id,
        unitPrice
      )

      // Create inventory movement
      const movementId = uuidv4()
      insertInventoryMovement.run(
        movementId,
        purchase.institution_id,
        batchId,
        product.id,
        'in',
        qty,
        product.unit,
        'purchase',
        purchase.id,
        JSON.stringify({})
      )
    })

    // Update purchase total
    purchase.total = Math.round(purchaseTotal * 100) / 100
    purchase.paid = Math.round(purchaseTotal * 0.7 * 100) / 100 // 70% paid

    insertPurchase.run(
      purchase.id,
      purchase.institution_id,
      purchase.supplier_id,
      purchase.date,
      purchase.total,
      purchase.paid,
      purchase.status
    )

    // Update supplier balance
    const updateSupplierBalance = db.prepare(`
      UPDATE suppliers SET balance = balance + ? WHERE id = ?
    `)
    updateSupplierBalance.run(purchase.total - purchase.paid, purchase.supplier_id)

    // Create accounts payable
    const insertAccountsPayable = db.prepare(`
      INSERT INTO accounts_payable (id, institution_id, ref_id, creditor, amount, paid, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)

    const supplier = suppliers.find(s => s.id === purchase.supplier_id)
    const supplierName = JSON.parse(supplier.contact).name || supplier.name

    insertAccountsPayable.run(
      uuidv4(),
      purchase.institution_id,
      purchase.id,
      supplierName,
      purchase.total,
      purchase.paid,
      purchase.paid >= purchase.total ? 'paid' : 'pending'
    )
  })

  // Create sample expenses
  console.log('💰 إضافة المصروفات...')
  const expenseCategories = [
    'كهرباء',
    'مياه',
    'وقود',
    'صيانة',
    'مواد تنظيف',
    'رواتب',
    'إيجار',
    'تأمينات'
  ]

  const insertExpense = db.prepare(`
    INSERT INTO expenses (id, institution_id, date, category, description, amount, paid)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)

  institutions.forEach(institution => {
    for (let i = 0; i < 10; i++) {
      const expenseDate = new Date(today)
      expenseDate.setDate(today.getDate() - Math.floor(Math.random() * 30))
      const dateStr = expenseDate.toISOString().split('T')[0]

      const category = expenseCategories[Math.floor(Math.random() * expenseCategories.length)]
      const amount = Math.floor(Math.random() * 5000) + 500 // 500-5500 EGP
      const paid = Math.random() > 0.3 ? amount : Math.floor(amount * 0.5) // 70% chance fully paid

      insertExpense.run(
        uuidv4(),
        institution.id,
        dateStr,
        category,
        `مصروف ${category} - ${institution.name}`,
        amount,
        paid
      )
    }
  })

  // Create sample productions (for factory only)
  console.log('🏭 إضافة عمليات الإنتاج...')
  const factoryId = institutions[0].id
  const cheeseProduct = products.find(p => p.institution_id === factoryId && p.category === 'cheese')
  const rawMilkProduct = products.find(p => p.institution_id === factoryId && p.category === 'raw_milk')

  if (cheeseProduct && rawMilkProduct) {
    const insertProduction = db.prepare(`
      INSERT INTO productions (id, institution_id, date, product_id, input_summary, output_qty, unit, cost_total, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)

    for (let i = 0; i < 5; i++) {
      const productionDate = new Date(today)
      productionDate.setDate(today.getDate() - i)
      const dateStr = productionDate.toISOString().split('T')[0]

      const inputQty = Math.floor(Math.random() * 100) + 200 // 200-300 liters
      const outputQty = Math.floor(inputQty * 0.15) // ~15% conversion rate
      const costTotal = inputQty * rawMilkProduct.price + 500 // Raw milk cost + processing cost

      const inputSummary = JSON.stringify([{
        product_id: rawMilkProduct.id,
        qty: inputQty,
        cost_per_unit: rawMilkProduct.price
      }])

      insertProduction.run(
        uuidv4(),
        factoryId,
        dateStr,
        cheeseProduct.id,
        inputSummary,
        outputQty,
        cheeseProduct.unit,
        costTotal,
        'completed'
      )
    }
  }

  console.log('✅ تم إدخال البيانات التجريبية بنجاح!')
  console.log(`📊 تم إنشاء:`)
  console.log(`   - ${institutions.length} مؤسسة`)
  console.log(`   - ${products.length} منتج`)
  console.log(`   - ${suppliers.length} مورد`)
  console.log(`   - ${employees.length} موظف`)
  console.log(`   - ${purchases.length} عملية شراء`)
  console.log(`   - ${institutions.length * 10} مصروف`)
  console.log(`   - 5 عمليات إنتاج`)

} catch (error) {
  console.error('❌ خطأ في إدخال البيانات:', error)
  process.exit(1)
} finally {
  db.close()
}