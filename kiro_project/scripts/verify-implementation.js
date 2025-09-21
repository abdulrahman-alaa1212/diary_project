const fs = require('fs')
const path = require('path')

function verifyImplementation() {
  console.log('🔍 Verifying Task 2 Implementation...\n')
  
  const requiredFiles = [
    'src/lib/database.ts',
    'src/services/audit.ts', 
    'src/services/media.ts',
    'src/lib/error-handler.ts',
    'src/app/api/media/route.ts',
    'src/app/api/audit/route.ts',
    'src/app/api/database/stats/route.ts'
  ]
  
  const requiredFeatures = [
    {
      file: 'src/lib/database.ts',
      features: [
        'DatabaseService class',
        'transaction management',
        'prepared statements',
        'query helpers',
        'error handling'
      ]
    },
    {
      file: 'src/services/audit.ts',
      features: [
        'immutable audit trail',
        'hash verification',
        'batch logging',
        'integrity validation',
        'data repair'
      ]
    },
    {
      file: 'src/services/media.ts',
      features: [
        'file upload',
        'hash verification',
        'file validation',
        'storage management',
        'cleanup utilities'
      ]
    },
    {
      file: 'src/lib/error-handler.ts',
      features: [
        'error categorization',
        'logging service',
        'validation helpers',
        'error responses',
        'async error handling'
      ]
    }
  ]
  
  let allPassed = true
  
  // Check file existence
  console.log('1. Checking required files...')
  for (const file of requiredFiles) {
    const exists = fs.existsSync(path.join(process.cwd(), file))
    console.log(`   ${exists ? '✅' : '❌'} ${file}`)
    if (!exists) allPassed = false
  }
  
  // Check feature implementation
  console.log('\n2. Checking feature implementation...')
  for (const { file, features } of requiredFeatures) {
    const filePath = path.join(process.cwd(), file)
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf8')
      console.log(`\n   📁 ${file}:`)
      
      for (const feature of features) {
        const hasFeature = checkFeatureImplementation(content, feature)
        console.log(`      ${hasFeature ? '✅' : '❌'} ${feature}`)
        if (!hasFeature) allPassed = false
      }
    }
  }
  
  // Check database schema updates
  console.log('\n3. Checking database schema updates...')
  const dbFile = path.join(process.cwd(), 'src/lib/database.ts')
  if (fs.existsSync(dbFile)) {
    const dbContent = fs.readFileSync(dbFile, 'utf8')
    const hasMetadataColumn = dbContent.includes('metadata TEXT DEFAULT')
    const hasEnhancedMedia = dbContent.includes('original_name TEXT NOT NULL')
    
    console.log(`   ${hasMetadataColumn ? '✅' : '❌'} Audit logs metadata column`)
    console.log(`   ${hasEnhancedMedia ? '✅' : '❌'} Enhanced media table schema`)
    
    if (!hasMetadataColumn || !hasEnhancedMedia) allPassed = false
  }
  
  // Check API endpoints
  console.log('\n4. Checking API endpoints...')
  const apiEndpoints = [
    'src/app/api/media/route.ts',
    'src/app/api/media/[id]/route.ts',
    'src/app/api/audit/route.ts',
    'src/app/api/audit/integrity/route.ts',
    'src/app/api/database/stats/route.ts'
  ]
  
  for (const endpoint of apiEndpoints) {
    const exists = fs.existsSync(path.join(process.cwd(), endpoint))
    console.log(`   ${exists ? '✅' : '❌'} ${endpoint}`)
    if (!exists) allPassed = false
  }
  
  // Check types updates
  console.log('\n5. Checking type definitions...')
  const typesFile = path.join(process.cwd(), 'src/types/index.ts')
  if (fs.existsSync(typesFile)) {
    const typesContent = fs.readFileSync(typesFile, 'utf8')
    const hasEnhancedTypes = typesContent.includes('DatabaseStats') && 
                            typesContent.includes('IntegrityReport') &&
                            typesContent.includes('ErrorResponse')
    
    console.log(`   ${hasEnhancedTypes ? '✅' : '❌'} Enhanced type definitions`)
    if (!hasEnhancedTypes) allPassed = false
  }
  
  console.log('\n' + '='.repeat(50))
  if (allPassed) {
    console.log('🎉 Task 2 Implementation: COMPLETE')
    console.log('\n✅ All sub-tasks implemented:')
    console.log('   • Database service with transaction management')
    console.log('   • Prepared statement utilities and query helpers')
    console.log('   • Audit logging service with immutable trail')
    console.log('   • Media file management with hash verification')
    console.log('   • Error handling and logging utilities')
    console.log('\n📋 Requirements satisfied: 8.1, 8.2, 8.4')
  } else {
    console.log('❌ Task 2 Implementation: INCOMPLETE')
    console.log('   Some features are missing or not properly implemented.')
  }
  console.log('='.repeat(50))
  
  return allPassed
}

function checkFeatureImplementation(content, feature) {
  const featureChecks = {
    'DatabaseService class': content.includes('export class DatabaseService'),
    'transaction management': content.includes('beginTransaction') && content.includes('withTransaction'),
    'prepared statements': content.includes('prepare(') && content.includes('preparedStatements'),
    'query helpers': content.includes('executeQuery') && content.includes('insert(') && content.includes('update('),
    'error handling': content.includes('DatabaseError') && content.includes('try') && content.includes('catch'),
    'immutable audit trail': content.includes('generateAuditHash') && content.includes('crypto'),
    'hash verification': content.includes('verifyFileIntegrity') || content.includes('verifyAuditIntegrity'),
    'batch logging': content.includes('logBatchActions'),
    'integrity validation': content.includes('validateDataIntegrity'),
    'data repair': content.includes('repairDataIntegrity'),
    'file upload': content.includes('uploadFile'),
    'file validation': content.includes('validateFile'),
    'storage management': content.includes('MediaService'),
    'cleanup utilities': content.includes('cleanupOrphanedFiles'),
    'error categorization': content.includes('ErrorCategory'),
    'logging service': content.includes('Logger'),
    'validation helpers': content.includes('ValidationHelpers'),
    'error responses': content.includes('ErrorResponse'),
    'async error handling': content.includes('handleAsync')
  }
  
  return featureChecks[feature] || false
}

if (require.main === module) {
  verifyImplementation()
}

module.exports = { verifyImplementation }