import React, { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { 
  MessageSquare, 
  Phone, 
  Check, 
  X, 
  Eye, 
  EyeOff,
  TestTube,
  Save,
  AlertTriangle
} from 'lucide-react'
import { smsService, SMSConfig } from '../services/smsService'
import './SMSSettings.css'

interface SMSSettingsProps {
  isOpen: boolean
  onClose: () => void
}

const SMSSettings: React.FC<SMSSettingsProps> = ({ isOpen, onClose }) => {
  const [config, setConfig] = useState<SMSConfig>({
    accountSid: '',
    authToken: '',
    fromNumber: '',
    enabled: false
  })
  const [phoneNumbers, setPhoneNumbers] = useState<string[]>([])
  const [newPhoneNumber, setNewPhoneNumber] = useState('')
  const [showAuthToken, setShowAuthToken] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null)

  useEffect(() => {
    if (isOpen) {
      loadSettings()
    }
  }, [isOpen])

  const loadSettings = () => {
    const smsConfig = smsService.getConfig()
    if (smsConfig) {
      setConfig(smsConfig)
    }
    
    // Load phone numbers from localStorage
    const stored = localStorage.getItem('sms-phone-numbers')
    if (stored) {
      try {
        setPhoneNumbers(JSON.parse(stored))
      } catch (error) {
        console.error('Failed to load phone numbers:', error)
      }
    }
  }

  const saveSettings = async () => {
    setIsLoading(true)
    try {
      const success = smsService.initialize(config)
      
      // Save phone numbers
      localStorage.setItem('sms-phone-numbers', JSON.stringify(phoneNumbers))
      
      if (success) {
        setTestResult({ success: true, message: 'SMS settings saved successfully!' })
      } else {
        setTestResult({ success: false, message: 'Failed to save SMS settings. Please check your credentials.' })
      }
    } catch (error) {
      setTestResult({ 
        success: false, 
        message: `Error saving settings: ${error instanceof Error ? error.message : 'Unknown error'}` 
      })
    } finally {
      setIsLoading(false)
    }
  }

  const testSMS = async () => {
    if (!newPhoneNumber.trim()) {
      setTestResult({ success: false, message: 'Please enter a phone number to test' })
      return
    }

    setIsLoading(true)
    setTestResult(null)

    try {
      const result = await smsService.testSMS(newPhoneNumber)
      
      if (result.sent) {
        setTestResult({ 
          success: true, 
          message: `Test SMS sent successfully! Message ID: ${result.messageId}` 
        })
      } else {
        setTestResult({ 
          success: false, 
          message: `Failed to send test SMS: ${result.error}` 
        })
      }
    } catch (error) {
      setTestResult({ 
        success: false, 
        message: `Test failed: ${error instanceof Error ? error.message : 'Unknown error'}` 
      })
    } finally {
      setIsLoading(false)
    }
  }

  const addPhoneNumber = () => {
    if (newPhoneNumber.trim() && !phoneNumbers.includes(newPhoneNumber.trim())) {
      setPhoneNumbers([...phoneNumbers, newPhoneNumber.trim()])
      setNewPhoneNumber('')
    }
  }

  const removePhoneNumber = (index: number) => {
    setPhoneNumbers(phoneNumbers.filter((_, i) => i !== index))
  }

  const formatPhoneNumber = (phone: string) => {
    // Basic phone number formatting
    const cleaned = phone.replace(/\D/g, '')
    if (cleaned.length === 10) {
      return `+1${cleaned}`
    } else if (cleaned.length === 11 && cleaned.startsWith('1')) {
      return `+${cleaned}`
    }
    return phone.startsWith('+') ? phone : `+${phone}`
  }

  if (!isOpen) return null

  return (
    <motion.div
      className="sms-settings-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className="sms-settings-modal"
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sms-settings-header">
          <div className="sms-settings-title">
            <MessageSquare size={24} />
            <span>SMS Alert Settings</span>
          </div>
          <button className="close-button" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="sms-settings-content">
          <div className="settings-section">
            <h3>Twilio Configuration</h3>
            <div className="form-group">
              <label>Account SID</label>
              <input
                type="text"
                value={config.accountSid}
                onChange={(e) => setConfig({ ...config, accountSid: e.target.value })}
                placeholder="ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                className="form-input"
              />
            </div>
            
            <div className="form-group">
              <label>Auth Token</label>
              <div className="password-input-container">
                <input
                  type={showAuthToken ? 'text' : 'password'}
                  value={config.authToken}
                  onChange={(e) => setConfig({ ...config, authToken: e.target.value })}
                  placeholder="Your Twilio Auth Token"
                  className="form-input"
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowAuthToken(!showAuthToken)}
                >
                  {showAuthToken ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            
            <div className="form-group">
              <label>From Number (Twilio Phone Number)</label>
              <input
                type="tel"
                value={config.fromNumber}
                onChange={(e) => setConfig({ ...config, fromNumber: e.target.value })}
                placeholder="+1234567890"
                className="form-input"
              />
            </div>

            <div className="form-group">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={config.enabled}
                  onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
                />
                <span>Enable SMS Notifications</span>
              </label>
            </div>
          </div>

          <div className="settings-section">
            <h3>Phone Numbers</h3>
            <div className="phone-numbers-list">
              {phoneNumbers.map((phone, index) => (
                <div key={index} className="phone-number-item">
                  <Phone size={16} />
                  <span>{formatPhoneNumber(phone)}</span>
                  <button
                    className="remove-button"
                    onClick={() => removePhoneNumber(index)}
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
            
            <div className="add-phone-form">
              <input
                type="tel"
                value={newPhoneNumber}
                onChange={(e) => setNewPhoneNumber(e.target.value)}
                placeholder="Enter phone number (e.g., +1234567890)"
                className="form-input"
                onKeyPress={(e) => e.key === 'Enter' && addPhoneNumber()}
              />
              <button
                className="add-button"
                onClick={addPhoneNumber}
                disabled={!newPhoneNumber.trim()}
              >
                Add
              </button>
            </div>
          </div>

          <div className="settings-section">
            <h3>Test SMS</h3>
            <div className="test-sms-form">
              <input
                type="tel"
                value={newPhoneNumber}
                onChange={(e) => setNewPhoneNumber(e.target.value)}
                placeholder="Enter phone number to test"
                className="form-input"
              />
              <button
                className="test-button"
                onClick={testSMS}
                disabled={!newPhoneNumber.trim() || isLoading}
              >
                <TestTube size={16} />
                Send Test SMS
              </button>
            </div>
          </div>

          {testResult && (
            <div className={`test-result ${testResult.success ? 'success' : 'error'}`}>
              <div className="result-icon">
                {testResult.success ? <Check size={16} /> : <AlertTriangle size={16} />}
              </div>
              <span>{testResult.message}</span>
            </div>
          )}

          <div className="settings-actions">
            <button
              className="save-button"
              onClick={saveSettings}
              disabled={isLoading}
            >
              <Save size={16} />
              {isLoading ? 'Saving...' : 'Save Settings'}
            </button>
            <button className="cancel-button" onClick={onClose}>
              Cancel
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
}

export default SMSSettings
