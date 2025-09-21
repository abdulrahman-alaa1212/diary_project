const { authService } = require('../src/services/auth')

async function initializeAuth() {
  try {
    console.log('Initializing authentication system...')
    
    // Create default admin user if no users exist
    await authService.createDefaultAdmin()
    
    console.log('Authentication system initialized successfully!')
    console.log('Default admin credentials: admin / admin123')
    
    process.exit(0)
  } catch (error) {
    console.error('Failed to initialize authentication system:', error)
    process.exit(1)
  }
}

initializeAuth()