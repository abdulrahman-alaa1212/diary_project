import { v4 as uuidv4 } from 'uuid'
import { format, startOfWeek, endOfWeek } from 'date-fns'
import { ar } from 'date-fns/locale'

// Generate UUID
export const generateId = (): string => uuidv4()

// Format currency in Egyptian Pounds
export const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('ar-EG', {
    style: 'currency',
    currency: 'EGP',
    minimumFractionDigits: 2
  }).format(amount)
}

// Format numbers with Arabic locale
export const formatNumber = (num: number, decimals: number = 2): string => {
  return new Intl.NumberFormat('ar-EG', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  }).format(num)
}

// Format dates in Arabic
export const formatDate = (date: string | Date, formatStr: string = 'dd/MM/yyyy'): string => {
  const dateObj = typeof date === 'string' ? new Date(date) : date
  return format(dateObj, formatStr, { locale: ar })
}

// Get week start and end dates
export const getWeekRange = (date: Date = new Date()) => {
  const weekStart = startOfWeek(date, { weekStartsOn: 1 }) // Monday
  const weekEnd = endOfWeek(date, { weekStartsOn: 1 }) // Sunday
  
  return {
    start: format(weekStart, 'yyyy-MM-dd'),
    end: format(weekEnd, 'yyyy-MM-dd')
  }
}

// Calculate percentage
export const calculatePercentage = (value: number, total: number): number => {
  if (total === 0) return 0
  return (value / total) * 100
}

// Round to 2 decimal places
export const roundToTwo = (num: number): number => {
  return Math.round((num + Number.EPSILON) * 100) / 100
}

// Validate Egyptian phone number
export const isValidEgyptianPhone = (phone: string): boolean => {
  const phoneRegex = /^(\+20|0)?1[0125]\d{8}$/
  return phoneRegex.test(phone.replace(/\s/g, ''))
}

// Validate email
export const isValidEmail = (email: string): boolean => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email)
}

// Convert Arabic numerals to English
export const arabicToEnglishNumbers = (str: string): string => {
  const arabicNumbers = '٠١٢٣٤٥٦٧٨٩'
  const englishNumbers = '0123456789'
  
  return str.replace(/[٠-٩]/g, (match) => {
    return englishNumbers[arabicNumbers.indexOf(match)]
  })
}

// Convert English numerals to Arabic
export const englishToArabicNumbers = (str: string): string => {
  const arabicNumbers = '٠١٢٣٤٥٦٧٨٩'
  const englishNumbers = '0123456789'
  
  return str.replace(/[0-9]/g, (match) => {
    return arabicNumbers[englishNumbers.indexOf(match)]
  })
}

// Sanitize filename for safe storage
export const sanitizeFilename = (filename: string): string => {
  return filename
    .replace(/[^a-zA-Z0-9\u0600-\u06FF._-]/g, '_')
    .replace(/_{2,}/g, '_')
    .replace(/^_|_$/g, '')
}

// Calculate FIFO batch consumption
export const calculateFIFOConsumption = (
  batches: Array<{ id: string; qty_on_hand: number; received_date: string; cost_per_unit: number }>,
  requiredQty: number
): Array<{ batch_id: string; qty: number; cost_per_unit: number }> => {
  // Sort by received date (oldest first)
  const sortedBatches = [...batches].sort((a, b) => 
    new Date(a.received_date).getTime() - new Date(b.received_date).getTime()
  )
  
  const consumption: Array<{ batch_id: string; qty: number; cost_per_unit: number }> = []
  let remainingQty = requiredQty
  
  for (const batch of sortedBatches) {
    if (remainingQty <= 0) break
    
    const qtyToConsume = Math.min(batch.qty_on_hand, remainingQty)
    if (qtyToConsume > 0) {
      consumption.push({
        batch_id: batch.id,
        qty: qtyToConsume,
        cost_per_unit: batch.cost_per_unit
      })
      remainingQty -= qtyToConsume
    }
  }
  
  return consumption
}

// Calculate weighted average cost
export const calculateWeightedAverageCost = (
  items: Array<{ qty: number; cost_per_unit: number }>
): number => {
  const totalValue = items.reduce((sum, item) => sum + (item.qty * item.cost_per_unit), 0)
  const totalQty = items.reduce((sum, item) => sum + item.qty, 0)
  
  return totalQty > 0 ? totalValue / totalQty : 0
}

// Validate required fields
export const validateRequired = (obj: Record<string, any>, fields: string[]): string[] => {
  const missing: string[] = []
  
  for (const field of fields) {
    if (!obj[field] || (typeof obj[field] === 'string' && obj[field].trim() === '')) {
      missing.push(field)
    }
  }
  
  return missing
}

// Create error response
export const createErrorResponse = (code: string, message: string, details?: any) => ({
  success: false,
  error: {
    code,
    message,
    details,
    timestamp: new Date().toISOString()
  }
})

// Create success response
export const createSuccessResponse = <T>(data: T) => ({
  success: true,
  data
})

// Debounce function
export const debounce = <T extends (...args: any[]) => any>(
  func: T,
  wait: number
): ((...args: Parameters<T>) => void) => {
  let timeout: NodeJS.Timeout
  
  return (...args: Parameters<T>) => {
    clearTimeout(timeout)
    timeout = setTimeout(() => func(...args), wait)
  }
}

// Deep clone object
export const deepClone = <T>(obj: T): T => {
  return JSON.parse(JSON.stringify(obj))
}

// Check if date is within range
export const isDateInRange = (date: string, startDate: string, endDate: string): boolean => {
  const checkDate = new Date(date)
  const start = new Date(startDate)
  const end = new Date(endDate)
  
  return checkDate >= start && checkDate <= end
}