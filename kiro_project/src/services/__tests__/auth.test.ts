import { describe, it, expect, beforeEach, afterEach } from '@jest/globals'
import { authService, AuthService } from '../auth'
import { dbService } from '@/lib/database'
import bcrypt from 'bcryptjs'

describe('AuthService', () => {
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

  describe('createUser', () => {
    it('should create a new user successfully', async () => {
      const userData = {
        username: 'testuser',
        password: 'password123',
        role: 'operator' as const,
        institution_id: 'test-institution'
      }

      const user = await authService.createUser(userData)

      expect(user.username).toBe('testuser')
      expect(user.role).toBe('operator')
      expect(user.institution_id).toBe('test-institution')
      expect(user.id).toBeDefined()
      expect(user.created_at).toBeDefined()
      expect('password_hash' in user).toBe(false) // Should not include password hash
    })

    it('should throw error for duplicate username', async () => {
      const userData = {
        username: 'testuser',
        password: 'password123',
        role: 'operator' as const
      }

      await authService.createUser(userData)

      await expect(authService.createUser(userData)).rejects.toThrow('Username already exists')
    })

    it('should throw error for invalid role', async () => {
      const userData = {
        username: 'testuser',
        password: 'password123',
        role: 'invalid' as any
      }

      await expect(authService.createUser(userData)).rejects.toThrow('Invalid role specified')
    })

    it('should throw error for invalid institution_id', async () => {
      const userData = {
        username: 'testuser',
        password: 'password123',
        role: 'operator' as const,
        institution_id: 'nonexistent'
      }

      await expect(authService.createUser(userData)).rejects.toThrow('Institution not found')
    })

    it('should create user without institution_id', async () => {
      const userData = {
        username: 'testuser',
        password: 'password123',
        role: 'admin' as const
      }

      const user = await authService.createUser(userData)

      expect(user.username).toBe('testuser')
      expect(user.role).toBe('admin')
      expect(user.institution_id).toBeNull()
    })
  })

  describe('login', () => {
    beforeEach(async () => {
      // Create test user
      await authService.createUser({
        username: 'testuser',
        password: 'password123',
        role: 'operator',
        institution_id: 'test-institution'
      })
    })

    it('should login successfully with correct credentials', async () => {
      const result = await authService.login({
        username: 'testuser',
        password: 'password123'
      })

      expect(result.user.username).toBe('testuser')
      expect(result.user.role).toBe('operator')
      expect(result.token).toBeDefined()
      expect(typeof result.token).toBe('string')
    })

    it('should throw error for invalid username', async () => {
      await expect(authService.login({
        username: 'nonexistent',
        password: 'password123'
      })).rejects.toThrow('Invalid username or password')
    })

    it('should throw error for invalid password', async () => {
      await expect(authService.login({
        username: 'testuser',
        password: 'wrongpassword'
      })).rejects.toThrow('Invalid username or password')
    })
  })

  describe('verifyToken', () => {
    let token: string

    beforeEach(async () => {
      await authService.createUser({
        username: 'testuser',
        password: 'password123',
        role: 'operator',
        institution_id: 'test-institution'
      })

      const result = await authService.login({
        username: 'testuser',
        password: 'password123'
      })
      token = result.token
    })

    it('should verify valid token', () => {
      const session = authService.verifyToken(token)

      expect(session.username).toBe('testuser')
      expect(session.role).toBe('operator')
      expect(session.institutionId).toBe('test-institution')
      expect(session.userId).toBeDefined()
    })

    it('should throw error for invalid token', () => {
      expect(() => authService.verifyToken('invalid-token')).toThrow('Invalid or expired token')
    })
  })

  describe('updateUser', () => {
    let userId: string

    beforeEach(async () => {
      const user = await authService.createUser({
        username: 'testuser',
        password: 'password123',
        role: 'operator',
        institution_id: 'test-institution'
      })
      userId = user.id
    })

    it('should update user username', async () => {
      const updatedUser = await authService.updateUser(userId, {
        username: 'newusername'
      })

      expect(updatedUser.username).toBe('newusername')
      expect(updatedUser.role).toBe('operator') // Should remain unchanged
    })

    it('should update user role', async () => {
      const updatedUser = await authService.updateUser(userId, {
        role: 'admin'
      })

      expect(updatedUser.role).toBe('admin')
      expect(updatedUser.username).toBe('testuser') // Should remain unchanged
    })

    it('should update user password', async () => {
      await authService.updateUser(userId, {
        password: 'newpassword123'
      })

      // Verify new password works
      const result = await authService.login({
        username: 'testuser',
        password: 'newpassword123'
      })

      expect(result.user.username).toBe('testuser')
    })

    it('should throw error for duplicate username', async () => {
      // Create another user
      await authService.createUser({
        username: 'anotheruser',
        password: 'password123',
        role: 'operator'
      })

      await expect(authService.updateUser(userId, {
        username: 'anotheruser'
      })).rejects.toThrow('Username already exists')
    })
  })

  describe('changePassword', () => {
    let userId: string

    beforeEach(async () => {
      const user = await authService.createUser({
        username: 'testuser',
        password: 'password123',
        role: 'operator'
      })
      userId = user.id
    })

    it('should change password successfully', async () => {
      await authService.changePassword(userId, 'password123', 'newpassword123')

      // Verify new password works
      const result = await authService.login({
        username: 'testuser',
        password: 'newpassword123'
      })

      expect(result.user.username).toBe('testuser')
    })

    it('should throw error for incorrect current password', async () => {
      await expect(authService.changePassword(userId, 'wrongpassword', 'newpassword123'))
        .rejects.toThrow('Current password is incorrect')
    })

    it('should throw error for nonexistent user', async () => {
      await expect(authService.changePassword('nonexistent', 'password123', 'newpassword123'))
        .rejects.toThrow('User not found')
    })
  })

  describe('hasInstitutionAccess', () => {
    it('should allow admin access to any institution', () => {
      const adminUser = {
        userId: 'admin-id',
        username: 'admin',
        role: 'admin',
        institutionId: undefined
      }

      expect(authService.hasInstitutionAccess(adminUser, 'any-institution')).toBe(true)
    })

    it('should allow user access to their assigned institution', () => {
      const user = {
        userId: 'user-id',
        username: 'user',
        role: 'operator',
        institutionId: 'test-institution'
      }

      expect(authService.hasInstitutionAccess(user, 'test-institution')).toBe(true)
    })

    it('should deny user access to other institutions', () => {
      const user = {
        userId: 'user-id',
        username: 'user',
        role: 'operator',
        institutionId: 'test-institution'
      }

      expect(authService.hasInstitutionAccess(user, 'other-institution')).toBe(false)
    })
  })

  describe('hasRolePermission', () => {
    it('should allow admin access to all permissions', () => {
      expect(authService.hasRolePermission('admin', 'operator')).toBe(true)
      expect(authService.hasRolePermission('admin', 'accountant')).toBe(true)
      expect(authService.hasRolePermission('admin', 'auditor')).toBe(true)
    })

    it('should allow accountant access to operator and auditor permissions', () => {
      expect(authService.hasRolePermission('accountant', 'operator')).toBe(true)
      expect(authService.hasRolePermission('accountant', 'auditor')).toBe(true)
      expect(authService.hasRolePermission('accountant', 'admin')).toBe(false)
    })

    it('should allow operator access to auditor permissions only', () => {
      expect(authService.hasRolePermission('operator', 'auditor')).toBe(true)
      expect(authService.hasRolePermission('operator', 'accountant')).toBe(false)
      expect(authService.hasRolePermission('operator', 'admin')).toBe(false)
    })

    it('should deny auditor access to higher permissions', () => {
      expect(authService.hasRolePermission('auditor', 'operator')).toBe(false)
      expect(authService.hasRolePermission('auditor', 'accountant')).toBe(false)
      expect(authService.hasRolePermission('auditor', 'admin')).toBe(false)
    })

    it('should handle array of required roles', () => {
      expect(authService.hasRolePermission('accountant', ['admin', 'accountant'])).toBe(true)
      expect(authService.hasRolePermission('operator', ['admin', 'accountant'])).toBe(false)
    })
  })

  describe('createDefaultAdmin', () => {
    it('should create default admin when no users exist', async () => {
      await authService.createDefaultAdmin()

      const users = authService.getAllUsers()
      expect(users).toHaveLength(1)
      expect(users[0].username).toBe('admin')
      expect(users[0].role).toBe('admin')
    })

    it('should not create default admin when users already exist', async () => {
      // Create a user first
      await authService.createUser({
        username: 'existinguser',
        password: 'password123',
        role: 'operator'
      })

      await authService.createDefaultAdmin()

      const users = authService.getAllUsers()
      expect(users).toHaveLength(1)
      expect(users[0].username).toBe('existinguser')
    })
  })

  describe('deleteUser', () => {
    let userId: string

    beforeEach(async () => {
      const user = await authService.createUser({
        username: 'testuser',
        password: 'password123',
        role: 'operator'
      })
      userId = user.id
    })

    it('should delete user successfully', () => {
      authService.deleteUser(userId)

      const user = authService.getUserById(userId)
      expect(user).toBeNull()
    })

    it('should throw error for nonexistent user', () => {
      expect(() => authService.deleteUser('nonexistent')).toThrow('User not found')
    })
  })

  describe('getAllUsers', () => {
    it('should return all users without password hashes', async () => {
      await authService.createUser({
        username: 'user1',
        password: 'password123',
        role: 'admin'
      })

      await authService.createUser({
        username: 'user2',
        password: 'password123',
        role: 'operator'
      })

      const users = authService.getAllUsers()
      expect(users).toHaveLength(2)
      
      users.forEach(user => {
        expect('password_hash' in user).toBe(false)
        expect(user.username).toBeDefined()
        expect(user.role).toBeDefined()
      })
    })

    it('should return empty array when no users exist', () => {
      const users = authService.getAllUsers()
      expect(users).toHaveLength(0)
    })
  })
})