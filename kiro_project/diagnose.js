const fs = require('fs')
const path = require('path')

console.log('🔍 Dairy ERP System Diagnostics')
console.log('================================')

// Check Node.js version
console.log(`📦 Node.js Version: ${process.version}`)

// Check if required files exist
const requiredFiles = [
  'package.json',
  'next.config.js',
  'src/app/page.tsx',
  'src/app/layout.tsx',
  'src/lib/database.ts'
]

console.log('\n📁 Required Files Check:')
requiredFiles.forEach(file => {
  const exists = fs.existsSync(file)
  console.log(`  ${exists ? '✅' : '❌'} ${file}`)
})

// Check data directory
const dataDir = path.join(process.cwd(), 'data')
console.log(`\n💾 Data Directory: ${fs.existsSync(dataDir) ? '✅ Exists' : '❌ Missing'}`)

// Check for common issues
console.log('\n🔧 Common Issues Check:')

// Check for .next directory
const nextDir = path.join(process.cwd(), '.next')
console.log(`  .next directory: ${fs.existsSync(nextDir) ? '⚠️  Exists (may need clearing)' : '✅ Clean'}`)

// Check for out directory
const outDir = path.join(process.cwd(), 'out')
console.log(`  out directory: ${fs.existsSync(outDir) ? '⚠️  Exists (may need clearing)' : '✅ Clean'}`)

// Check package.json scripts
try {
  const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'))
  console.log(`\n📜 Scripts Check:`)
  console.log(`  dev script: ${packageJson.scripts?.dev || 'Missing'}`)
  console.log(`  build script: ${packageJson.scripts?.build || 'Missing'}`)
} catch (error) {
  console.log('❌ Error reading package.json')
}

// Check for port conflicts
const net = require('net')
const checkPort = (port) => {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.listen(port, () => {
      server.once('close', () => resolve(true))
      server.close()
    })
    server.on('error', () => resolve(false))
  })
}

checkPort(3000).then(available => {
  console.log(`\n🌐 Port 3000: ${available ? '✅ Available' : '❌ In Use'}`)
  
  if (!available) {
    console.log('\n💡 Solutions:')
    console.log('  1. Kill existing processes: taskkill /f /im node.exe')
    console.log('  2. Use different port: npm run dev -- -p 3001')
    console.log('  3. Restart your computer')
  }
  
  console.log('\n🚀 Recommended Actions:')
  console.log('  1. Clear cache: rm -rf .next out (or use start-dev.bat)')
  console.log('  2. Reinstall dependencies: npm install')
  console.log('  3. Use the provided start-dev.bat file')
  console.log('  4. Check Windows Defender/Antivirus settings')
})