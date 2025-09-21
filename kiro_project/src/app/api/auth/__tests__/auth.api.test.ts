import { describe, it, expect, beforeEach, afterEach } from '@jest/globals'
import { NextRequest } from 'next/server'
import { POST as loginPost } from '../login/route'
import { GET as meGet } from '../me/route'
import { POST as changePasswordPost } from '../change-password/route'
import { POST as initPost } from '../init/route'
import { dbService } from '@/lib/database'
import { authService } from '@/services/auth'

describe('Auth API Endpoints', () => {
  beforeEach(() => {
    // Disable foreign keys for testing
    dbService.executeNonQuery('PRAGMA foreign_keys = OFF')
    
    // Clean up all related tables
    dbService.executeNonQuery('DELETE FROM audit_logs')
    dbService.executeNonQuery('DELETE FROM users')
    dbService.executeNonQuery('DELETE FROM institutions')
    
    // Re-enable foreign keys
    dbService.executeNonQuery('PRAGMA foreign_keys = ON')
    
    // Create test institution
    dbService.insert('institutions', {
      id: 'test-institution',
      name: 'Test Institution',
      type: 'factory',
      metadata: '{}',
      created_at: new Date().toISOString()
    })
  })

  afterEach(() => {
    // Disable foreign keys for cleanup
    dbService.executeNonQuery('PRAGMA foreign_keys = OFF')
    
    // Clean up all related tables
    dbService.executeNonQuery('DELETE FROM audit_logs')
    dbService.executeNonQuery('DELETE FROM users')
    dbService.executeNonQuery('DELETE FROM institutions')
    
    // Re-enable foreign keys
    dbService.executeNonQuery('PRAGMA foreign_keys = ON')
  })

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      // Create test user
      await authService.createUser({
        username: 'testuser',
        password: 'password123',
        role: 'operator',
        institution_id: 'test-institution'
      })
    })

    it('should login successfully with valid credentials', async () => {
      const request = new NextRequest('http://localhost/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          username: 'testuser',
          password: 'password123'
        }),
        headers: {
          'Content-Type': 'application/json'
        }
      })

      const response = await loginPost(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.user.username).toBe('testuser')
      expect(data.data.user.role).toBe('operator')
      expect(data.data.token).toBeDefined()
      expect(typeof data.data.token).toBe('string')
    })

    it('should return 401 for invalid credentials', async () => {
      const request = new NextRequest('http://localhost/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          username: 'testuser',
          password: 'wrongpassword'
        }),
        headers: {
          'Content-Type': 'application/json'
        }
      })

      const response = await loginPost(request)
      const data = await response.json()

      expect(response.status).toBe(401)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('LOGIN_FAILED')
    })

    it('should return 400 for missing username', async () => {
      const request = new NextRequest('http://localhost/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          password: 'password123'
        }),
        headers: {
          'Content-Type': 'application/json'
        }
      })

      const response = await loginPost(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })

    it('should return 400 for missing password', async () => {
      const request = new NextRequest('http://localhost/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          username: 'testuser'
        }),
        headers: {
          'Content-Type': 'application/json'
        }
      })

      const response = await loginPost(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })
  })

  describe('GET /api/auth/me', () => {
    let token: string

    beforeEach(async () => {
      // Create test user and get token
      await authService.createUser({
        username: 'testuser',
        password: 'password123',
        role: 'operator',
        institution_id: 'test-institution'
      })

      const loginResult = await authService.login({
        username: 'testuser',
        password: 'password123'
      })
      token = loginResult.token
    })

    it('should return user data with valid token', async () => {
      const request = new NextRequest('http://localhost/api/auth/me', {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      })

      const response = await meGet(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.username).toBe('testuser')
      expect(data.data.role).toBe('operator')
      expect(data.data.institution_id).toBe('test-institution')
    })

    it('should return 401 without token', async () => {
      const request = new NextRequest('http://localhost/api/auth/me', {
        method: 'GET'
      })

      const response = await meGet(request)
      const data = await response.json()

      expect(response.status).toBe(401)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('UNAUTHORIZED')
    })

    it('should return 401 with invalid token', async () => {
      const request = new NextRequest('http://localhost/api/auth/me', {
        method: 'GET',
        headers: {
          'Authorization': 'Bearer invalid-token'
        }
      })

      const response = await meGet(request)
      const data = await response.json()

      expect(response.status).toBe(401)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('UNAUTHORIZED')
    })
  })

  describe('POST /api/auth/change-password', () => {
    let token: string

    beforeEach(async () => {
      // Create test user and get token
      await authService.createUser({
        username: 'testuser',
        password: 'password123',
        role: 'operator'
      })

      const loginResult = await authService.login({
        username: 'testuser',
        password: 'password123'
      })
      token = loginResult.token
    })

    it('should change password successfully', async () => {
      const request = new NextRequest('http://localhost/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: 'password123',
          newPassword: 'newpassword123'
        }),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      })

      const response = await changePasswordPost(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.message).toBe('Password changed successfully')

      // Verify new password works
      const loginResult = await authService.login({
        username: 'testuser',
        password: 'newpassword123'
      })
      expect(loginResult.user.username).toBe('testuser')
    })

    it('should return 400 for incorrect current password', async () => {
      const request = new NextRequest('http://localhost/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: 'wrongpassword',
          newPassword: 'newpassword123'
        }),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      })

      const response = await changePasswordPost(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('CHANGE_PASSWORD_FAILED')
    })

    it('should return 400 for short new password', async () => {
      const request = new NextRequest('http://localhost/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: 'password123',
          newPassword: '123'
        }),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      })

      const response = await changePasswordPost(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })

    it('should return 401 without token', async () => {
      const request = new NextRequest('http://localhost/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: 'password123',
          newPassword: 'newpassword123'
        }),
        headers: {
          'Content-Type': 'application/json'
        }
      })

      const response = await changePasswordPost(request)
      const data = await response.json()

      expect(response.status).toBe(401)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('UNAUTHORIZED')
    })
  })

  describe('POST /api/auth/init', () => {
    it('should create default admin when no users exist', async () => {
      const request = new NextRequest('http://localhost/api/auth/init', {
        method: 'POST'
      })

      const response = await initPost(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.message).toBe('Authentication system initialized successfully')

      // Verify admin user was created
      const users = authService.getAllUsers()
      expect(users).toHaveLength(1)
      expect(users[0].username).toBe('admin')
      expect(users[0].role).toBe('admin')
    })

    it('should not create duplicate admin if users already exist', async () => {
      // Create a user first
      await authService.createUser({
        username: 'existinguser',
        password: 'password123',
        role: 'operator'
      })

      const request = new NextRequest('http://localhost/api/auth/init', {
        method: 'POST'
      })

      const response = await initPost(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)

      // Verify no additional users were created
      const users = authService.getAllUsers()
      expect(users).toHaveLength(1)
      expect(users[0].username).toBe('existinguser')
    })
  })
})