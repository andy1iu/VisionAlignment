// Audit Service for tracking all user actions and system events
import { AuditEntry } from '../components/AuditTrail'

class AuditService {
  private entries: AuditEntry[] = []
  private maxEntries = 1000 // Keep last 1000 entries
  private listeners: ((entries: AuditEntry[]) => void)[] = []

  constructor() {
    // Load existing entries from localStorage
    this.loadFromStorage()
  }

  private loadFromStorage() {
    try {
      const stored = localStorage.getItem('audit-trail')
      if (stored) {
        const parsed = JSON.parse(stored)
        this.entries = parsed.map((entry: any) => ({
          ...entry,
          timestamp: new Date(entry.timestamp)
        }))
      }
    } catch (error) {
      console.error('Failed to load audit trail from storage:', error)
    }
  }

  private saveToStorage() {
    try {
      localStorage.setItem('audit-trail', JSON.stringify(this.entries))
    } catch (error) {
      console.error('Failed to save audit trail to storage:', error)
    }
  }

  private notifyListeners() {
    this.listeners.forEach(listener => listener([...this.entries]))
  }

  // Add a new audit entry
  addEntry(entry: Omit<AuditEntry, 'id' | 'timestamp'>): void {
    const newEntry: AuditEntry = {
      ...entry,
      id: this.generateId(),
      timestamp: new Date()
    }

    this.entries.unshift(newEntry) // Add to beginning

    // Keep only the last maxEntries
    if (this.entries.length > this.maxEntries) {
      this.entries = this.entries.slice(0, this.maxEntries)
    }

    this.saveToStorage()
    this.notifyListeners()

    console.log('Audit entry added:', newEntry)
  }

  // Get all entries
  getEntries(): AuditEntry[] {
    return [...this.entries]
  }

  // Get entries by component
  getEntriesByComponent(component: string): AuditEntry[] {
    return this.entries.filter(entry => entry.component === component)
  }

  // Get entries by status
  getEntriesByStatus(status: AuditEntry['status']): AuditEntry[] {
    return this.entries.filter(entry => entry.status === status)
  }

  // Get entries by user
  getEntriesByUser(userId: string): AuditEntry[] {
    return this.entries.filter(entry => entry.userId === userId)
  }

  // Clear all entries
  clearEntries(): void {
    this.entries = []
    this.saveToStorage()
    this.notifyListeners()
  }

  // Export entries as JSON
  exportEntries(): string {
    return JSON.stringify(this.entries, null, 2)
  }

  // Export entries as CSV
  exportEntriesCSV(): string {
    const headers = ['Timestamp', 'User', 'Action', 'Details', 'Status', 'Component']
    const rows = this.entries.map(entry => [
      entry.timestamp.toISOString(),
      entry.userId,
      entry.action,
      entry.details,
      entry.status,
      entry.component
    ])

    return [headers, ...rows].map(row => 
      row.map(field => `"${field.toString().replace(/"/g, '""')}"`).join(',')
    ).join('\n')
  }

  // Subscribe to changes
  subscribe(listener: (entries: AuditEntry[]) => void): () => void {
    this.listeners.push(listener)
    // Immediately call with current entries
    listener([...this.entries])

    // Return unsubscribe function
    return () => {
      const index = this.listeners.indexOf(listener)
      if (index > -1) {
        this.listeners.splice(index, 1)
      }
    }
  }

  private generateId(): string {
    return `audit_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  // Helper methods for common audit events
  logCameraAction(userId: string, action: string, details: string, status: AuditEntry['status'] = 'info') {
    this.addEntry({
      userId,
      action,
      details,
      status,
      component: 'Camera'
    })
  }

  logAlignmentAction(userId: string, action: string, details: string, status: AuditEntry['status'] = 'info') {
    this.addEntry({
      userId,
      action,
      details,
      status,
      component: 'Alignment'
    })
  }

  logSystemAction(userId: string, action: string, details: string, status: AuditEntry['status'] = 'info') {
    this.addEntry({
      userId,
      action,
      details,
      status,
      component: 'System'
    })
  }

  logError(userId: string, action: string, error: string, component: string) {
    this.addEntry({
      userId,
      action,
      details: `Error: ${error}`,
      status: 'error',
      component
    })
  }

  logSuccess(userId: string, action: string, details: string, component: string) {
    this.addEntry({
      userId,
      action,
      details,
      status: 'success',
      component
    })
  }

  logWarning(userId: string, action: string, details: string, component: string) {
    this.addEntry({
      userId,
      action,
      details,
      status: 'warning',
      component
    })
  }
}

// Export singleton instance
export const auditService = new AuditService()
