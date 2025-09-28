// Alert Service for managing alerts and notifications
import { Alert, AlertAction } from '../components/AlertSystem'

class AlertService {
  private alerts: Alert[] = []
  private listeners: ((alerts: Alert[]) => void)[] = []
  private maxAlerts = 100 // Keep last 100 alerts
  private soundEnabled = true

  constructor() {
    // Load existing alerts from localStorage
    this.loadFromStorage()
  }

  private loadFromStorage() {
    try {
      const stored = localStorage.getItem('alert-system')
      if (stored) {
        const parsed = JSON.parse(stored)
        this.alerts = parsed.map((alert: any) => ({
          ...alert,
          timestamp: new Date(alert.timestamp)
        }))
      }
    } catch (error) {
      console.error('Failed to load alerts from storage:', error)
    }
  }

  private saveToStorage() {
    try {
      localStorage.setItem('alert-system', JSON.stringify(this.alerts))
    } catch (error) {
      console.error('Failed to save alerts to storage:', error)
    }
  }

  private notifyListeners() {
    this.listeners.forEach(listener => listener([...this.alerts]))
  }

  // Add a new alert
  addAlert(alert: Omit<Alert, 'id' | 'timestamp' | 'acknowledged'>): string {
    const newAlert: Alert = {
      ...alert,
      id: this.generateId(),
      timestamp: new Date(),
      acknowledged: false
    }

    this.alerts.unshift(newAlert) // Add to beginning

    // Keep only the last maxAlerts
    if (this.alerts.length > this.maxAlerts) {
      this.alerts = this.alerts.slice(0, this.maxAlerts)
    }

    this.saveToStorage()
    this.notifyListeners()

    console.log('Alert added:', newAlert)
    return newAlert.id
  }

  // Get all alerts
  getAlerts(): Alert[] {
    return [...this.alerts]
  }

  // Get unacknowledged alerts
  getUnacknowledgedAlerts(): Alert[] {
    return this.alerts.filter(alert => !alert.acknowledged)
  }

  // Get alerts by priority
  getAlertsByPriority(priority: Alert['priority']): Alert[] {
    return this.alerts.filter(alert => alert.priority === priority)
  }

  // Get critical alerts
  getCriticalAlerts(): Alert[] {
    return this.alerts.filter(alert => alert.priority === 'critical' && !alert.acknowledged)
  }

  // Acknowledge an alert
  acknowledgeAlert(alertId: string): boolean {
    const alert = this.alerts.find(a => a.id === alertId)
    if (alert) {
      alert.acknowledged = true
      this.saveToStorage()
      this.notifyListeners()
      return true
    }
    return false
  }

  // Dismiss an alert
  dismissAlert(alertId: string): boolean {
    const index = this.alerts.findIndex(a => a.id === alertId)
    if (index > -1) {
      this.alerts.splice(index, 1)
      this.saveToStorage()
      this.notifyListeners()
      return true
    }
    return false
  }

  // Clear all alerts
  clearAllAlerts(): void {
    this.alerts = []
    this.saveToStorage()
    this.notifyListeners()
  }

  // Clear acknowledged alerts
  clearAcknowledgedAlerts(): void {
    this.alerts = this.alerts.filter(alert => !alert.acknowledged)
    this.saveToStorage()
    this.notifyListeners()
  }

  // Toggle sound
  toggleSound(): boolean {
    this.soundEnabled = !this.soundEnabled
    localStorage.setItem('alert-sound-enabled', this.soundEnabled.toString())
    return this.soundEnabled
  }

  // Get sound status
  isSoundEnabled(): boolean {
    return this.soundEnabled
  }

  // Subscribe to changes
  subscribe(listener: (alerts: Alert[]) => void): () => void {
    this.listeners.push(listener)
    // Immediately call with current alerts
    listener([...this.alerts])

    // Return unsubscribe function
    return () => {
      const index = this.listeners.indexOf(listener)
      if (index > -1) {
        this.listeners.splice(index, 1)
      }
    }
  }

  private generateId(): string {
    return `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  // Helper methods for common alert types
  createAlignmentAlert(
    type: Alert['type'],
    priority: Alert['priority'],
    title: string,
    message: string,
    actions?: AlertAction[]
  ): string {
    return this.addAlert({
      type,
      priority,
      title,
      message,
      component: 'Alignment',
      actions
    })
  }

  createCameraAlert(
    type: Alert['type'],
    priority: Alert['priority'],
    title: string,
    message: string,
    actions?: AlertAction[]
  ): string {
    return this.addAlert({
      type,
      priority,
      title,
      message,
      component: 'Camera',
      actions
    })
  }

  createSystemAlert(
    type: Alert['type'],
    priority: Alert['priority'],
    title: string,
    message: string,
    actions?: AlertAction[]
  ): string {
    return this.addAlert({
      type,
      priority,
      title,
      message,
      component: 'System',
      actions
    })
  }

  // Specific alert creators
  createAlignmentSuccessAlert(percentMatch: number): string {
    return this.createAlignmentAlert(
      'success',
      'low',
      'Alignment Successful',
      `Alignment completed with ${percentMatch}% match`,
      [
        {
          id: 'view_details',
          label: 'View Details',
          action: () => console.log('View alignment details'),
          type: 'primary'
        }
      ]
    )
  }

  createAlignmentWarningAlert(percentMatch: number): string {
    return this.createAlignmentAlert(
      'warning',
      'medium',
      'Low Alignment Quality',
      `Alignment quality is low at ${percentMatch}% match. Consider adjusting position.`,
      [
        {
          id: 'retry_alignment',
          label: 'Retry Alignment',
          action: () => console.log('Retry alignment'),
          type: 'primary'
        },
        {
          id: 'adjust_settings',
          label: 'Adjust Settings',
          action: () => console.log('Adjust alignment settings'),
          type: 'secondary'
        }
      ]
    )
  }

  createAlignmentErrorAlert(error: string): string {
    return this.createAlignmentAlert(
      'error',
      'high',
      'Alignment Failed',
      `Alignment failed: ${error}`,
      [
        {
          id: 'retry_alignment',
          label: 'Retry Alignment',
          action: () => console.log('Retry alignment'),
          type: 'primary'
        },
        {
          id: 'check_camera',
          label: 'Check Camera',
          action: () => console.log('Check camera connection'),
          type: 'secondary'
        }
      ]
    )
  }

  createCameraConnectionAlert(connected: boolean): string {
    if (connected) {
      return this.createCameraAlert(
        'success',
        'low',
        'Camera Connected',
        'Camera connection established successfully'
      )
    } else {
      return this.createCameraAlert(
        'error',
        'critical',
        'Camera Disconnected',
        'Camera connection lost. Please check camera connection.',
        [
          {
            id: 'reconnect_camera',
            label: 'Reconnect Camera',
            action: () => console.log('Reconnect camera'),
            type: 'primary'
          }
        ]
      )
    }
  }

  createSystemErrorAlert(error: string): string {
    return this.createSystemAlert(
      'error',
      'high',
      'System Error',
      `System error occurred: ${error}`,
      [
        {
          id: 'restart_system',
          label: 'Restart System',
          action: () => console.log('Restart system'),
          type: 'primary'
        }
      ]
    )
  }

  // Send notification (placeholder for actual notification implementation)
  sendNotification(alert: Alert): void {
    console.log('Sending notification:', alert)
    
    // In a real implementation, this would:
    // 1. Send email notification
    // 2. Send SMS notification
    // 3. Send push notification
    // 4. Send to external monitoring system
    
    // For now, just log to console
    console.log(`Notification sent for alert: ${alert.title} - ${alert.message}`)
  }
}

// Export singleton instance
export const alertService = new AlertService()
