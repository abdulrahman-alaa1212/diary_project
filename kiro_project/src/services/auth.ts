import { dbService } from '@/lib/database'
import { User } from '@/types'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { v4 as uuidv4 } from 'uuid'

const JWT_SECRET = process.env.JWT_SECRET || 'dairy-erp-secret-key'
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '24h'

export interface CreateUserRequest {
  username: string
  password: string
  role: 'admin' | 'accountant' | 'operator' | 'auditor'
  institution_id?: string
}

export interface LoginRequest {
  username: string
  password: string
}

export interface AuthResponse {
  user: Omit<User, 'password_hash'>
  token: string
}

export interface SessionData {
  userId: string
  username: string
  role: string
  institutionId?: string
}

export class AuthService {
  private static instance: AuthService

  public static getInstance(): AuthService {
    if (!AuthService.instance) {
      AuthService.instance = new AuthService()
    }
    return AuthService.instance
  }

  // Create a new user
  public async createUser(data: CreateUserRequest): Promise<Omit<User, 'password_hash'>> {
    // Check if username already exists
    const existingUser = dbService.findByField<User>('users', 'username', data.username)[0]
    if (existingUser) {
      throw new Error('Username already exists')
    }

    // Validate role
    const validRoles = ['admin', 'accountant', 'operator', 'auditor']
    if (!validRoles.includes(data.role)) {
      throw new Error('Invalid role specified')
    }

    // If institution_id is provided, validate it exists
    if (data.institution_id) {
      const institution = dbService.findById('institutions', data.institution_id)
      if (!institution) {
        throw new Error('Institution not found')
      }
    }

    // Hash password
    const saltRounds = 12
    const passwordHash = await bcrypt.hash(data.password, saltRounds)

    // Create user
    const userId = uuidv4()
    const userData = {
      id: userId,
      username: data.username,
      password_hash: passwordHash,
      role: data.role,
      institution_id: data.institution_id || null,
      created_at: new Date().toISOString()
    }

    dbService.insert('users', userData)

    // Return user without password hash
    const { password_hash, ...userWithoutPassword } = userData
    return {
      ...userWithoutPassword,
      created_at: new Date(userData.created_at)
    }
  }

  // Authenticate user login
  public async login(credentials: LoginRequest): Promise<AuthResponse> {
    // Find user by username
    const user = dbService.findByField<User>('users', 'username', credentials.username)[0]
    if (!user) {
      throw new Error('Invalid username or password')
    }

    // Verify password
    const isValidPassword = await bcrypt.compare(credentials.password, user.password_hash)
    if (!isValidPassword) {
      throw new Error('Invalid username or password')
    }

    // Generate JWT token
    const tokenPayload: SessionData = {
      userId: user.id,
      username: user.username,
      role: user.role,
      institutionId: user.institution_id || undefined
    }

    const token = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN })

    // Return user data and token
    const { password_hash, ...userWithoutPassword } = user
    return {
      user: userWithoutPassword,
      token
    }
  }

  // Verify JWT token and return session data
  public verifyToken(token: string): SessionData {
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as SessionData
      return decoded
    } catch (error) {
      throw new Error('Invalid or expired token')
    }
  }

  // Get user by ID
  public getUserById(userId: string): Omit<User, 'password_hash'> | null {
    const user = dbService.findById<User>('users', userId)
    if (!user) {
      return null
    }

    const { password_hash, ...userWithoutPassword } = user
    return userWithoutPassword
  }

  // Get all users (admin only)
  public getAllUsers(): Omit<User, 'password_hash'>[] {
    const users = dbService.executeQuery<User>('SELECT * FROM users ORDER BY created_at DESC')
    return users.map(user => {
      const { password_hash, ...userWithoutPassword } = user
      return userWithoutPassword
    })
  }

  // Update user
  public async updateUser(userId: string, updates: Partial<CreateUserRequest>): Promise<Omit<User, 'password_hash'>> {
    const existingUser = dbService.findById<User>('users', userId)
    if (!existingUser) {
      throw new Error('User not found')
    }

    const updateData: any = {}

    // Update username if provided
    if (updates.username && updates.username !== existingUser.username) {
      const usernameExists = dbService.findByField<User>('users', 'username', updates.username)[0]
      if (usernameExists) {
        throw new Error('Username already exists')
      }
      updateData.username = updates.username
    }

    // Update password if provided
    if (updates.password) {
      const saltRounds = 12
      updateData.password_hash = await bcrypt.hash(updates.password, saltRounds)
    }

    // Update role if provided
    if (updates.role) {
      const validRoles = ['admin', 'accountant', 'operator', 'auditor']
      if (!validRoles.includes(updates.role)) {
        throw new Error('Invalid role specified')
      }
      updateData.role = updates.role
    }

    // Update institution_id if provided
    if (updates.institution_id !== undefined) {
      if (updates.institution_id) {
        const institution = dbService.findById('institutions', updates.institution_id)
        if (!institution) {
          throw new Error('Institution not found')
        }
      }
      updateData.institution_id = updates.institution_id || null
    }

    // Perform update
    if (Object.keys(updateData).length > 0) {
      dbService.update('users', updateData, { id: userId })
    }

    // Return updated user
    const updatedUser = dbService.findById<User>('users', userId)!
    const { password_hash, ...userWithoutPassword } = updatedUser
    return userWithoutPassword
  }

  // Delete user
  public deleteUser(userId: string): void {
    const user = dbService.findById<User>('users', userId)
    if (!user) {
      throw new Error('User not found')
    }

    dbService.delete('users', { id: userId })
  }

  // Change password
  public async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    const user = dbService.findById<User>('users', userId)
    if (!user) {
      throw new Error('User not found')
    }

    // Verify current password
    const isValidPassword = await bcrypt.compare(currentPassword, user.password_hash)
    if (!isValidPassword) {
      throw new Error('Current password is incorrect')
    }

    // Hash new password
    const saltRounds = 12
    const newPasswordHash = await bcrypt.hash(newPassword, saltRounds)

    // Update password
    dbService.update('users', { password_hash: newPasswordHash }, { id: userId })
  }

  // Check if user has permission for institution
  public hasInstitutionAccess(user: SessionData, institutionId: string): boolean {
    // Admin users have access to all institutions
    if (user.role === 'admin') {
      return true
    }

    // Other users can only access their assigned institution
    return user.institutionId === institutionId
  }

  // Check if user has specific role permission
  public hasRolePermission(userRole: string, requiredRole: string | string[]): boolean {
    const roleHierarchy = {
      admin: 4,
      accountant: 3,
      operator: 2,
      auditor: 1
    }

    const userLevel = roleHierarchy[userRole as keyof typeof roleHierarchy] || 0
    
    if (Array.isArray(requiredRole)) {
      return requiredRole.some(role => {
        const requiredLevel = roleHierarchy[role as keyof typeof roleHierarchy] || 0
        return userLevel >= requiredLevel
      })
    }

    const requiredLevel = roleHierarchy[requiredRole as keyof typeof roleHierarchy] || 0
    return userLevel >= requiredLevel
  }

  // Create default admin user if no users exist
  public async createDefaultAdmin(): Promise<void> {
    const userCount = dbService.count('users')
    
    if (userCount === 0) {
      await this.createUser({
        username: 'admin',
        password: 'admin123',
        role: 'admin'
      })
    }
  }
}

export const authService = AuthService.getInstance()