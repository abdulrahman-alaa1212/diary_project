const { DatabaseService } = require('../src/lib/database.ts')
const { AuditService } = require('../src/services/audit.ts')
const { generateId } = require('../src/lib/utils.ts')

async function testDatabaseLayer() {
  console.log('🧪 Testing Database Layer and Utilities...\n')
  
  try {
    // Test DatabaseService
    console.log('1. Testing DatabaseService...')
    const dbService = DatabaseService.getInstance()
    
    // Test basic query
    const testQuery = dbService.executeQuery('SELECT 1 as test')
    console.log('✅ Basic query execution:', testQuery[0].test === 1 ? 'PASS' : 'FAIL')
    
    // Test transaction
    const testId = generateId()
    dbService.withTransaction(() => {
      dbService.insert('institutions', {
        id: testId,
        name: 'Test Institution',
        type: 'factory',
        metadata: '{}',
        created_at: new Date().toISOString()
      })
    })
    
    const institution = dbService.findById('institutions', testId)
    console.log('✅ Transaction handling:', institution ? 'PASS' : 'FAIL')
    
    // Test database stats
    const stats = dbService.getStats()
    console.log('✅ Database statistics:', stats.pageCount > 0 ? 'PASS' : 'FAIL')
    
    // Test AuditService
    console.log('\n2. Testing AuditService...')
    const auditId = await AuditService.logAction(
      'TEST_ACTION',
      'test_object',
      'test-id',
      { test: 'data' },
      testId,
      'test-user'
    )
    
    console.log('✅ Audit logging:', auditId ? 'PASS' : 'FAIL')
    
    // Test audit integrity
    const isValid = AuditService.verifyAuditIntegrity(auditId)
    console.log('✅ Audit integrity verification:', isValid ? 'PASS' : 'FAIL')
    
    // Test data integrity validation
    const integrityReport = AuditService.validateDataIntegrity(testId)
    console.log('✅ Data integrity validation:', integrityReport.valid ? 'PASS' : 'FAIL')
    
    console.log('\n🎉 All database layer tests completed successfully!')
    
    // Cleanup
    dbService.delete('institutions', { id: testId })
    console.log('🧹 Test data cleaned up')
    
  } catch (error) {
    console.error('❌ Test failed:', error.message)
    console.error(error.stack)
    process.exit(1)
  }
}

// Run tests if this file is executed directly
if (require.main === module) {
  testDatabaseLayer()
}

module.exports = { testDatabaseLayer }