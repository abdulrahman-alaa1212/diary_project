import { DatabaseError } from './database'
import { AuditService } from '@/services/audit'
import fs from 'fs'
import path from 'path'

// Error categories
export enum ErrorCategory {
  VALIDATION = 'VALIDATION',
  DATABASE = 'DATABASE',
  BUSINESS_LOGIC = 'BUSINESS_LOGIC',
  EXTERNAL_SERVICE = 'EXTERNAL_SERVICE',
  AUTHENTICATION = 'AUTHENTICATION',
  AUTHORIZATION = 'AUTHORIZATION',
  SYSTEM = 'SYSTEM'
}

// Error severity levels
export enum ErrorSeverity {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL'
}

// Custom error classes
export class ValidationError extends Error {
  public code: string
  public field?: string
  public value?: any

  constructor(code: string, message: string, field?: string, value?: any) {
    super(message)
    this.name = 'ValidationError'
    this.code = code
    this.field = field
    this.value = value
  }
}

export class BusinessLogicError extends Error {
  public code: string
  public details?: any

  constructor(code: string, message: string, details?: any) {
    super(message)
    this.name = 'BusinessLogicError'
    this.code = code
    this.details = details
  }
}

export class ExternalServiceError extends Error {
  public code: string
  public service: string
  public details?: any

  constructor(code: string, message: string, service: string, details?: any) {
    super(message)
    this.name = 'ExternalServiceError'
    this.code = code
    this.service = service
    this.details = details
  }
}

export class AuthenticationError extends Error {
  public code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'AuthenticationError'
    this.code = code
  }
}

export class AuthorizationError extends Error {
  public code: string
  public requiredRole?: string
  public userRole?: string

  constructor(code: string, message: string, requiredRole?: string, userRole?: string) {
    super(message)
    this.name = 'AuthorizationError'
    this.code = code
    this.requiredRole = requiredRole
    this.userRole = userRole
  }
}

// Error response interface
export interface ErrorResponse {
  success: false
  error: {
    code: string
    message: string
    category: ErrorCategory
    severity: ErrorSeverity
    details?: any
    timestamp: string
    requestId?: string
  }
}

// Success response interface
export interface SuccessResponse<T = any> {
  success: true
  data: T
  timestamp: string
  requestId?: string
}

// Logger class
export class Logger {
  private static instance: Logger
  private logDir: string
  private currentLogFile: string

  private constructor() {
    this.logDir = path.join(process.cwd(), 'data', 'logs')
    this.ensureLogDirectory()
    this.currentLogFile = this.getCurrentLogFile()
  }

  public static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger()
    }
    return Logger.instance
  }

  private ensureLogDirectory(): void {
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true })
    }
  }

  private getCurrentLogFile(): string {
    const today = new Date().toISOString().split('T')[0]
    return path.join(this.logDir, `app-${today}.log`)
  }

  private writeLog(level: string, message: string, data?: any): void {
    const timestamp = new Date().toISOString()
    const logEntry = {
      timestamp,
      level,
      message,
      data: data || null,
      pid: process.pid
    }

    const logLine = JSON.stringify(logEntry) + '\n'
    
    try {
      // Rotate log file if date changed
      const newLogFile = this.getCurrentLogFile()
      if (newLogFile !== this.currentLogFile) {
        this.currentLogFile = newLogFile
      }

      fs.appendFileSync(this.currentLogFile, logLine)
    } catch (error) {
      console.error('Failed to write to log file:', error)
    }
  }

  public info(message: string, data?: any): void {
    this.writeLog('INFO', message, data)
    if (process.env.NODE_ENV === 'development') {
      console.log(`[INFO] ${message}`, data || '')
    }
  }

  public warn(message: string, data?: any): void {
    this.writeLog('WARN', message, data)
    if (process.env.NODE_ENV === 'development') {
      console.warn(`[WARN] ${message}`, data || '')
    }
  }

  public error(message: string, error?: Error | any, data?: any): void {
    const errorData = {
      error: error instanceof Error ? {
        name: error.name,
        message: error.message,
        stack: error.stack
      } : error,
      data
    }

    this.writeLog('ERROR', message, errorData)
    
    if (process.env.NODE_ENV === 'development') {
      console.error(`[ERROR] ${message}`, errorData)
    }
  }

  public debug(message: string, data?: any): void {
    if (process.env.NODE_ENV === 'development') {
      this.writeLog('DEBUG', message, data)
      console.debug(`[DEBUG] ${message}`, data || '')
    }
  }

  public critical(message: string, error?: Error | any, data?: any): void {
    const errorData = {
      error: error instanceof Error ? {
        name: error.name,
        message: error.message,
        stack: error.stack
      } : error,
      data
    }

    this.writeLog('CRITICAL', message, errorData)
    console.error(`[CRITICAL] ${message}`, errorData)
    
    // For critical errors, also create audit log
    try {
      AuditService.logAction(
        'CRITICAL_ERROR',
        'system',
        undefined,
        errorData,
        undefined,
        'system'
      )
    } catch (auditError) {
      console.error('Failed to log critical error to audit trail:', auditError)
    }
  }

  // Clean old log files (keep last 30 days)
  public cleanOldLogs(): number {
    try {
      const files = fs.readdirSync(this.logDir)
      const cutoffDate = new Date()
      cutoffDate.setDate(cutoffDate.getDate() - 30)
      
      let deletedCount = 0
      
      for (const file of files) {
        if (file.startsWith('app-') && file.endsWith('.log')) {
          const dateStr = file.substring(4, 14) // Extract YYYY-MM-DD
          const fileDate = new Date(dateStr)
          
          if (fileDate < cutoffDate) {
            fs.unlinkSync(path.join(this.logDir, file))
            deletedCount++
          }
        }
      }
      
      return deletedCount
    } catch (error) {
      this.error('Failed to clean old logs', error)
      return 0
    }
  }
}

// Error handler class
export class ErrorHandler {
  private static logger = Logger.getInstance()

  // Categorize error
  public static categorizeError(error: Error): ErrorCategory {
    if (error instanceof ValidationError) return ErrorCategory.VALIDATION
    if (error instanceof DatabaseError) return ErrorCategory.DATABASE
    if (error instanceof BusinessLogicError) return ErrorCategory.BUSINESS_LOGIC
    if (error instanceof ExternalServiceError) return ErrorCategory.EXTERNAL_SERVICE
    if (error instanceof AuthenticationError) return ErrorCategory.AUTHENTICATION
    if (error instanceof AuthorizationError) return ErrorCategory.AUTHORIZATION
    
    return ErrorCategory.SYSTEM
  }

  // Determine error severity
  public static determineSeverity(error: Error): ErrorSeverity {
    if (error instanceof ValidationError) return ErrorSeverity.LOW
    if (error instanceof AuthenticationError) return ErrorSeverity.MEDIUM
    if (error instanceof AuthorizationError) return ErrorSeverity.MEDIUM
    if (error instanceof BusinessLogicError) return ErrorSeverity.MEDIUM
    if (error instanceof DatabaseError) return ErrorSeverity.HIGH
    if (error instanceof ExternalServiceError) return ErrorSeverity.MEDIUM
    
    return ErrorSeverity.HIGH
  }

  // Handle error and create response
  public static handleError(error: Error, requestId?: string): ErrorResponse {
    const category = this.categorizeError(error)
    const severity = this.determineSeverity(error)
    
    // Log error
    const logMessage = `${category} Error: ${error.message}`
    if (severity === ErrorSeverity.CRITICAL) {
      this.logger.critical(logMessage, error, { requestId })
    } else if (severity === ErrorSeverity.HIGH) {
      this.logger.error(logMessage, error, { requestId })
    } else {
      this.logger.warn(logMessage, error, { requestId })
    }

    // Create error response
    const errorResponse: ErrorResponse = {
      success: false,
      error: {
        code: this.getErrorCode(error),
        message: this.getSafeErrorMessage(error),
        category,
        severity,
        timestamp: new Date().toISOString(),
        requestId
      }
    }

    // Add details for development
    if (process.env.NODE_ENV === 'development') {
      errorResponse.error.details = {
        originalMessage: error.message,
        stack: error.stack,
        ...(error as any).details
      }
    }

    return errorResponse
  }

  // Get error code
  private static getErrorCode(error: Error): string {
    if ('code' in error && typeof error.code === 'string') {
      return error.code
    }
    
    return `${error.name.toUpperCase()}_ERROR`
  }

  // Get safe error message for production
  private static getSafeErrorMessage(error: Error): string {
    // In production, don't expose internal error details
    if (process.env.NODE_ENV === 'production') {
      if (error instanceof ValidationError) return error.message
      if (error instanceof BusinessLogicError) return error.message
      if (error instanceof AuthenticationError) return 'Authentication failed'
      if (error instanceof AuthorizationError) return 'Access denied'
      
      return 'An internal error occurred'
    }
    
    return error.message
  }

  // Create success response
  public static createSuccessResponse<T>(data: T, requestId?: string): SuccessResponse<T> {
    return {
      success: true,
      data,
      timestamp: new Date().toISOString(),
      requestId
    }
  }

  // Async error wrapper
  public static async handleAsync<T>(
    operation: () => Promise<T>,
    requestId?: string
  ): Promise<SuccessResponse<T> | ErrorResponse> {
    try {
      const result = await operation()
      return this.createSuccessResponse(result, requestId)
    } catch (error) {
      return this.handleError(error as Error, requestId)
    }
  }

  // Sync error wrapper
  public static handleSync<T>(
    operation: () => T,
    requestId?: string
  ): SuccessResponse<T> | ErrorResponse {
    try {
      const result = operation()
      return this.createSuccessResponse(result, requestId)
    } catch (error) {
      return this.handleError(error as Error, requestId)
    }
  }
}

// Validation helpers
export class ValidationHelpers {
  public static required(value: any, fieldName: string): void {
    if (value === undefined || value === null || value === '') {
      throw new ValidationError('FIELD_REQUIRED', `${fieldName} is required`, fieldName, value)
    }
  }

  public static minLength(value: string, minLength: number, fieldName: string): void {
    if (typeof value !== 'string' || value.length < minLength) {
      throw new ValidationError(
        'MIN_LENGTH_VIOLATION',
        `${fieldName} must be at least ${minLength} characters`,
        fieldName,
        value
      )
    }
  }

  public static maxLength(value: string, maxLength: number, fieldName: string): void {
    if (typeof value === 'string' && value.length > maxLength) {
      throw new ValidationError(
        'MAX_LENGTH_VIOLATION',
        `${fieldName} must not exceed ${maxLength} characters`,
        fieldName,
        value
      )
    }
  }

  public static isNumber(value: any, fieldName: string): void {
    if (typeof value !== 'number' || isNaN(value)) {
      throw new ValidationError('INVALID_NUMBER', `${fieldName} must be a valid number`, fieldName, value)
    }
  }

  public static isPositive(value: number, fieldName: string): void {
    this.isNumber(value, fieldName)
    if (value <= 0) {
      throw new ValidationError('MUST_BE_POSITIVE', `${fieldName} must be positive`, fieldName, value)
    }
  }

  public static isEmail(value: string, fieldName: string): void {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(value)) {
      throw new ValidationError('INVALID_EMAIL', `${fieldName} must be a valid email address`, fieldName, value)
    }
  }

  public static isDate(value: any, fieldName: string): void {
    const date = new Date(value)
    if (isNaN(date.getTime())) {
      throw new ValidationError('INVALID_DATE', `${fieldName} must be a valid date`, fieldName, value)
    }
  }

  public static isInEnum<T>(value: T, enumValues: T[], fieldName: string): void {
    if (!enumValues.includes(value)) {
      throw new ValidationError(
        'INVALID_ENUM_VALUE',
        `${fieldName} must be one of: ${enumValues.join(', ')}`,
        fieldName,
        value
      )
    }
  }
}

// API Error handler for Next.js routes
export function handleApiError(error: unknown, defaultCode: string = 'INTERNAL_ERROR') {
  const err = error instanceof Error ? error : new Error(String(error))
  const errorResponse = ErrorHandler.handleError(err)
  
  // Map error categories to HTTP status codes
  let statusCode = 500
  switch (errorResponse.error.category) {
    case ErrorCategory.VALIDATION:
      statusCode = 400
      break
    case ErrorCategory.AUTHENTICATION:
      statusCode = 401
      break
    case ErrorCategory.AUTHORIZATION:
      statusCode = 403
      break
    case ErrorCategory.BUSINESS_LOGIC:
      statusCode = 422
      break
    case ErrorCategory.DATABASE:
    case ErrorCategory.EXTERNAL_SERVICE:
    case ErrorCategory.SYSTEM:
    default:
      statusCode = 500
      break
  }

  return new Response(JSON.stringify(errorResponse), {
    status: statusCode,
    headers: { 'Content-Type': 'application/json' }
  })
}

// Export singleton instances
export const logger = Logger.getInstance()
export const errorHandler = ErrorHandler