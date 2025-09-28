// SMS Service for sending text message alerts via Twilio
// This service handles SMS notifications for critical alerts

export interface SMSConfig {
  accountSid: string
  authToken: string
  fromNumber: string
  enabled: boolean
}

export interface SMSMessage {
  to: string
  body: string
  priority: 'low' | 'medium' | 'high' | 'critical'
}

export interface SMSStatus {
  sent: boolean
  messageId?: string
  error?: string
  cost?: number
}

class SMSService {
  private config: SMSConfig | null = null
  private isInitialized = false

  constructor() {
    this.loadConfig()
  }

  private loadConfig() {
    try {
      const stored = localStorage.getItem('sms-config')
      if (stored) {
        this.config = JSON.parse(stored)
        this.isInitialized = !!this.config?.enabled
      }
    } catch (error) {
      console.error('Failed to load SMS config:', error)
    }
  }

  private saveConfig() {
    if (this.config) {
      localStorage.setItem('sms-config', JSON.stringify(this.config))
    }
  }

  // Initialize SMS service with Twilio credentials
  initialize(config: SMSConfig): boolean {
    try {
      this.config = config
      this.isInitialized = config.enabled && !!config.accountSid && !!config.authToken && !!config.fromNumber
      this.saveConfig()
      
      console.log('SMS Service initialized:', this.isInitialized ? 'Enabled' : 'Disabled')
      return this.isInitialized
    } catch (error) {
      console.error('Failed to initialize SMS service:', error)
      return false
    }
  }

  // Check if SMS is enabled and configured
  isEnabled(): boolean {
    return this.isInitialized && this.config?.enabled === true
  }

  // Get current configuration
  getConfig(): SMSConfig | null {
    return this.config
  }

  // Update configuration
  updateConfig(updates: Partial<SMSConfig>): boolean {
    if (!this.config) {
      this.config = {
        accountSid: '',
        authToken: '',
        fromNumber: '',
        enabled: false
      }
    }

    this.config = { ...this.config, ...updates }
    this.isInitialized = this.config.enabled && !!this.config.accountSid && !!this.config.authToken && !!this.config.fromNumber
    this.saveConfig()
    
    return this.isInitialized
  }

  // Send SMS message via Twilio API
  async sendSMS(message: SMSMessage): Promise<SMSStatus> {
    if (!this.isEnabled() || !this.config) {
      return {
        sent: false,
        error: 'SMS service not enabled or not configured'
      }
    }

    try {
      // Format the message body with priority and timestamp
      const formattedBody = this.formatMessageBody(message)
      
      // Create Twilio API request
      const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${this.config.accountSid}/Messages.json`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Authorization': `Basic ${btoa(`${this.config.accountSid}:${this.config.authToken}`)}`
        },
        body: new URLSearchParams({
          From: this.config.fromNumber,
          To: message.to,
          Body: formattedBody
        })
      })

      const result = await response.json()

      if (response.ok) {
        console.log('SMS sent successfully:', result.sid)
        return {
          sent: true,
          messageId: result.sid,
          cost: parseFloat(result.price || '0')
        }
      } else {
        console.error('SMS send failed:', result.message)
        return {
          sent: false,
          error: result.message || 'Unknown error'
        }
      }
    } catch (error) {
      console.error('SMS send error:', error)
      return {
        sent: false,
        error: error instanceof Error ? error.message : 'Network error'
      }
    }
  }

  // Format message body with priority and system info
  private formatMessageBody(message: SMSMessage): string {
    const timestamp = new Date().toLocaleString()
    const priorityEmoji = this.getPriorityEmoji(message.priority)
    
    return `${priorityEmoji} VISION STATION ALERT
${message.body}

Time: ${timestamp}
Priority: ${message.priority.toUpperCase()}

Reply STOP to unsubscribe`
  }

  private getPriorityEmoji(priority: string): string {
    switch (priority) {
      case 'critical': return '🚨'
      case 'high': return '⚠️'
      case 'medium': return '📢'
      case 'low': return 'ℹ️'
      default: return '📱'
    }
  }

  // Send alert to multiple phone numbers
  async sendBulkSMS(messages: SMSMessage[]): Promise<SMSStatus[]> {
    const results: SMSStatus[] = []
    
    for (const message of messages) {
      const result = await this.sendSMS(message)
      results.push(result)
      
      // Add delay between messages to avoid rate limiting
      if (messages.length > 1) {
        await new Promise(resolve => setTimeout(resolve, 1000))
      }
    }
    
    return results
  }

  // Test SMS configuration
  async testSMS(testNumber: string): Promise<SMSStatus> {
    const testMessage: SMSMessage = {
      to: testNumber,
      body: 'This is a test message from the Vision Station Alignment System. SMS notifications are working correctly!',
      priority: 'low'
    }

    return await this.sendSMS(testMessage)
  }

  // Create alert-specific SMS messages
  createAlignmentAlertSMS(phoneNumber: string, percentMatch: number, priority: 'high' | 'critical'): SMSMessage {
    const message = percentMatch < 50 
      ? `CRITICAL: Alignment quality is critically low at ${percentMatch.toFixed(1)}%. Immediate attention required!`
      : `WARNING: Alignment quality is poor at ${percentMatch.toFixed(1)}%. Please check alignment.`

    return {
      to: phoneNumber,
      body: message,
      priority
    }
  }

  createCameraAlertSMS(phoneNumber: string, issue: string): SMSMessage {
    return {
      to: phoneNumber,
      body: `Camera Alert: ${issue}. Please check camera connection and settings.`,
      priority: 'high'
    }
  }

  createSystemAlertSMS(phoneNumber: string, error: string): SMSMessage {
    return {
      to: phoneNumber,
      body: `System Error: ${error}. Please check system status immediately.`,
      priority: 'critical'
    }
  }

  // Disable SMS service
  disable(): void {
    if (this.config) {
      this.config.enabled = false
      this.isInitialized = false
      this.saveConfig()
    }
  }

  // Enable SMS service
  enable(): void {
    if (this.config) {
      this.config.enabled = true
      this.isInitialized = !!this.config.accountSid && !!this.config.authToken && !!this.config.fromNumber
      this.saveConfig()
    }
  }
}

// Export singleton instance
export const smsService = new SMSService()
