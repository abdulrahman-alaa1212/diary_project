import { describe, it, expect, beforeEach, afterEach } from '@jest/globals'
import { NextRequest } from 'next/server'
import { GET as usersGet, POST as usersPost } from '../route'
import { GET as userGet, PUT as userPut, DELETE as userDelete } from '../[id]/route'
import { dbService } from '@/lib/database'
import { authService } from '@/services/auth'

describe('Users API Endpoints', () => {
  let adminToken: string
  let operatorToken: string
  let testUserId: string

  beforeEach(async () => {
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

    // Create admin user
    const adminUser = await authService.createUser({
      username: 'admin',
      password: 'admin123',
      role: 'admin'
    })

    // Create operator user
    const operatorUser = await authService.createUser({
      username: 'operator',
      password: 'operator123',
      role: 'operator',
      institution_id: 'test-institution'
    })

    testUserId = operatorUser.id

    // Get tokens
    const adminLogin = await authService.login({
      username: 'admin',
      password: 'admin123'
    })
    adminToken = adminLogin.token

    const operatorLogin = await authService.login({
      username: 'operator',
      password: 'operator123'
    })
    operatorToken = operatorLogin.token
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

  describe('GET /api/users', () => {
    it('should return all users for admin', async () => {
      const request = new NextRequest('http://localhost/api/users', {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${adminToken}`
        }
      })

      const response = await usersGet(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data).toHaveLength(2)
      expect(data.data.some((u: any) => u.username === 'admin')).toBe(true)
      expect(data.data.some((u: any) => u.username === 'operator')).toBe(true)
    })

    it('should return 403 for non-admin users', async () => {
      const request = new NextRequest('http://localhost/api/users', {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${operatorToken}`
        }
      })

      const response = await usersGet(request)
      const data = await response.json()

      expect(response.status).toBe(403)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('FORBIDDEN')
    })

    it('should return 401 without token', async () => {
      const request = new NextRequest('http://localhost/api/users', {
        method: 'GET'
      })

      const response = await usersGet(request)
      const data = await response.json()

      expect(response.status).toBe(401)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('UNAUTHORIZED')
    })
  })

  describe('POST /api/users', () => {
    it('should create new user for admin', async () => {
      const request = new NextRequest('http://localhost/api/users', {
        method: 'POST',
        body: JSON.stringify({
          username: 'newuser',
          password: 'password123',
          role: 'accountant',
          institution_id: 'test-institution'
        }),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${adminToken}`
        }
      })

      const response = await usersPost(request)
      const data = await response.json()

      expect(response.status).toBe(201)
      expect(data.success).toBe(true)
      expect(data.data.username).toBe('newuser')
      expect(data.data.role).toBe('accountant')
      expect(data.data.institution_id).toBe('test-institution')
    })

    it('should return 403 for non-admin users', async () => {
      const request = new NextRequest('http://localhost/api/users', {
        method: 'POST',
        body: JSON.stringify({
          username: 'newuser',
          password: 'password123',
          role: 'accountant'
        }),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${operatorToken}`
        }
      })

      const response = await usersPost(request)
      const data = await response.json()

      expect(response.status).toBe(403)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('FORBIDDEN')
    })

    it('should return 400 for duplicate username', async () => {
      const request = new NextRequest('http://localhost/api/users', {
        method: 'POST',
        body: JSON.stringify({
          username: 'admin', // Already exists
          password: 'password123',
          role: 'accountant'
        }),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${adminToken}`
        }
      })

      const response = await usersPost(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('CREATE_USER_FAILED')
    })

    it('should return 400 for invalid role', async () => {
      const request = new NextRequest('http://localhost/api/users', {
        method: 'POST',
        body: JSON.stringify({
          username: 'newuser',
          password: 'password123',
          role: 'invalid'
        }),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${adminToken}`
        }
      })

      const response = await usersPost(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })

    it('should return 400 for short password', async () => {
      const request = new NextRequest('http://localhost/api/users', {
        method: 'POST',
        body: JSON.stringify({
          username: 'newuser',
          password: '123',
          role: 'operator'
        }),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${adminToken}`
        }
      })

      const response = await usersPost(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('VALIDATION_ERROR')
    })
  })

  describe('GET /api/users/[id]', () => {
    it('should return user by ID for admin', async () => {
      const request = new NextRequest(`http://localhost/api/users/${testUserId}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${adminToken}`
        }
      })

      const response = await userGet(request, { params: { id: testUserId } })
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.username).toBe('operator')
      expect(data.data.role).toBe('operator')
    })

    it('should return 404 for nonexistent user', async () => {
      const request = new NextRequest('http://localhost/api/users/nonexistent', {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${adminToken}`
        }
      })

      const response = await userGet(request, { params: { id: 'nonexistent' } })
      const data = await response.json()

      expect(response.status).toBe(404)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('USER_NOT_FOUND')
    })

    it('should return 403 for non-admin users', async () => {
      const request = new NextRequest(`http://localhost/api/users/${testUserId}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${operatorToken}`
        }
      })

      const response = await userGet(request, { params: { id: testUserId } })
      const data = await response.json()

      expect(response.status).toBe(403)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('FORBIDDEN')
    })
  })

  describe('PUT /api/users/[id]', () => {
    it('should update user for admin', async () => {
      const request = new NextRequest(`http://localhost/api/users/${testUserId}`, {
        method: 'PUT',
        body: JSON.stringify({
          username: 'updatedoperator',
          role: 'accountant'
        }),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${adminToken}`
        }
      })

      const response = await userPut(request, { params: { id: testUserId } })
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.username).toBe('updatedoperator')
      expect(data.data.role).toBe('accountant')
    })

    it('should return 403 for non-admin users', async () => {
      const request = new NextRequest(`http://localhost/api/users/${testUserId}`, {
        method: 'PUT',
        body: JSON.stringify({
          username: 'updatedoperator'
        }),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${operatorToken}`
        }
      })

      const response = await userPut(request, { params: { id: testUserId } })
      const data = await response.json()

      expect(response.status).toBe(403)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('FORBIDDEN')
    })

    it('should return 400 for duplicate username', async () => {
      const request = new NextRequest(`http://localhost/api/users/${testUserId}`, {
        method: 'PUT',
        body: JSON.stringify({
          username: 'admin' // Already exists
        }),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${adminToken}`
        }
      })

      const response = await userPut(request, { params: { id: testUserId } })
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('UPDATE_USER_FAILED')
    })
  })

  describe('DELETE /api/users/[id]', () => {
    it('should delete user for admin', async () => {
      const request = new NextRequest(`http://localhost/api/users/${testUserId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${adminToken}`
        }
      })

      const response = await userDelete(request, { params: { id: testUserId } })
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.data.message).toBe('User deleted successfully')

      // Verify user was deleted
      const user = authService.getUserById(testUserId)
      expect(user).toBeNull()
    })

    it('should return 400 when trying to delete self', async () => {
      // Get admin user ID
      const adminUsers = authService.getAllUsers().filter(u => u.username === 'admin')
      const adminUserId = adminUsers[0].id

      const request = new NextRequest(`http://localhost/api/users/${adminUserId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${adminToken}`
        }
      })

      const response = await userDelete(request, { params: { id: adminUserId } })
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('CANNOT_DELETE_SELF')
    })

    it('should return 403 for non-admin users', async () => {
      const request = new NextRequest(`http://localhost/api/users/${testUserId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${operatorToken}`
        }
      })

      const response = await userDelete(request, { params: { id: testUserId } })
      const data = await response.json()

      expect(response.status).toBe(403)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('FORBIDDEN')
    })

    it('should return 400 for nonexistent user', async () => {
      const request = new NextRequest('http://localhost/api/users/nonexistent', {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${adminToken}`
        }
      })

      const response = await userDelete(request, { params: { id: 'nonexistent' } })
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.success).toBe(false)
      expect(data.error.code).toBe('DELETE_USER_FAILED')
    })
  })
})