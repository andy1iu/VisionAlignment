import React, { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Bell, 
  X, 
  AlertTriangle, 
  CheckCircle, 
  XCircle, 
  Info, 
  Volume2,
  VolumeX,
  Send,
  MessageSquare
} from 'lucide-react'
import { smsService } from '../services/smsService'
import './AlertSystem.css'

export interface Alert {
  id: string
  timestamp: Date
  type: 'success' | 'warning' | 'error' | 'info'
  title: string
  message: string
  component: string
  priority: 'low' | 'medium' | 'high' | 'critical'
  acknowledged: boolean
  actions?: AlertAction[]
}

export interface AlertAction {
  id: string
  label: string
  action: () => void
  type: 'primary' | 'secondary' | 'danger'
}

interface AlertSystemProps {
  alerts: Alert[]
  onAcknowledgeAlert?: (alertId: string) => void
  onDismissAlert?: (alertId: string) => void
  onSendNotification?: (alert: Alert) => void
  soundEnabled?: boolean
  onToggleSound?: () => void
  onOpenSMSSettings?: () => void
}

const AlertSystem: React.FC<AlertSystemProps> = ({
  alerts,
  onAcknowledgeAlert,
  onDismissAlert,
  onSendNotification,
  soundEnabled = true,
  onToggleSound,
  onOpenSMSSettings
}) => {
  const [isExpanded, setIsExpanded] = useState(false)
  const [filter, setFilter] = useState<'all' | 'unacknowledged' | 'critical' | 'high'>('unacknowledged')
  const [smsEnabled, setSmsEnabled] = useState(false)

  const unacknowledgedCount = alerts.filter(alert => !alert.acknowledged).length
  const criticalCount = alerts.filter(alert => alert.priority === 'critical' && !alert.acknowledged).length

  // Check SMS status
  useEffect(() => {
    setSmsEnabled(smsService.isEnabled())
  }, [])

  const filteredAlerts = alerts.filter(alert => {
    if (filter === 'unacknowledged' && alert.acknowledged) return false
    if (filter === 'critical' && alert.priority !== 'critical') return false
    if (filter === 'high' && !['critical', 'high'].includes(alert.priority)) return false
    return true
  }).sort((a, b) => {
    // Sort by priority first, then by timestamp
    const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 }
    if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
      return priorityOrder[a.priority] - priorityOrder[b.priority]
    }
    return b.timestamp.getTime() - a.timestamp.getTime()
  })

  const getAlertIcon = (type: string) => {
    switch (type) {
      case 'success': return <CheckCircle size={20} className="alert-icon success" />
      case 'warning': return <AlertTriangle size={20} className="alert-icon warning" />
      case 'error': return <XCircle size={20} className="alert-icon error" />
      case 'info': return <Info size={20} className="alert-icon info" />
      default: return <Bell size={20} className="alert-icon" />
    }
  }

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'critical': return '#d93025'
      case 'high': return '#ea8600'
      case 'medium': return '#1a73e8'
      case 'low': return '#137333'
      default: return '#5f6368'
    }
  }

  const getPriorityLabel = (priority: string) => {
    switch (priority) {
      case 'critical': return 'CRITICAL'
      case 'high': return 'HIGH'
      case 'medium': return 'MEDIUM'
      case 'low': return 'LOW'
      default: return 'UNKNOWN'
    }
  }

  const formatTimestamp = (timestamp: Date) => {
    const now = new Date()
    const diff = now.getTime() - timestamp.getTime()
    const minutes = Math.floor(diff / 60000)
    const hours = Math.floor(diff / 3600000)
    const days = Math.floor(diff / 86400000)

    if (minutes < 1) return 'Just now'
    if (minutes < 60) return `${minutes}m ago`
    if (hours < 24) return `${hours}h ago`
    return `${days}d ago`
  }

  const handleAcknowledge = (alertId: string) => {
    onAcknowledgeAlert?.(alertId)
  }

  const handleDismiss = (alertId: string) => {
    onDismissAlert?.(alertId)
  }

  const handleSendNotification = async (alert: Alert) => {
    onSendNotification?.(alert)
    
    // Send SMS if enabled and alert is high priority
    if (smsEnabled && ['critical', 'high'].includes(alert.priority)) {
      try {
        const phoneNumbers = JSON.parse(localStorage.getItem('sms-phone-numbers') || '[]')
        
        if (phoneNumbers.length > 0) {
          const smsMessages = phoneNumbers.map((phone: string) => ({
            to: phone,
            body: `${alert.title}: ${alert.message}`,
            priority: alert.priority as 'high' | 'critical'
          }))
          
          const results = await smsService.sendBulkSMS(smsMessages)
          const successCount = results.filter(r => r.sent).length
          
          console.log(`SMS sent to ${successCount}/${phoneNumbers.length} numbers`)
        }
      } catch (error) {
        console.error('Failed to send SMS:', error)
      }
    }
  }

  // Play sound for new alerts
  useEffect(() => {
    if (soundEnabled && unacknowledgedCount > 0) {
      // Simple beep sound - in a real app, you'd use a proper audio file
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)()
      const oscillator = audioContext.createOscillator()
      const gainNode = audioContext.createGain()
      
      oscillator.connect(gainNode)
      gainNode.connect(audioContext.destination)
      
      oscillator.frequency.setValueAtTime(800, audioContext.currentTime)
      gainNode.gain.setValueAtTime(0.1, audioContext.currentTime)
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5)
      
      oscillator.start(audioContext.currentTime)
      oscillator.stop(audioContext.currentTime + 0.5)
    }
  }, [unacknowledgedCount, soundEnabled])

  return (
    <div className="alert-system">
      <div className="alert-header">
        <div className="alert-title">
          <Bell size={20} />
          <span>Alerts</span>
          {unacknowledgedCount > 0 && (
            <div className="alert-badge">
              {unacknowledgedCount}
            </div>
          )}
          {criticalCount > 0 && (
            <div className="critical-badge">
              {criticalCount} Critical
            </div>
          )}
        </div>
        <div className="alert-controls">
          <button 
            className="control-button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Disable Sound' : 'Enable Sound'}
          >
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
          <button 
            className={`control-button ${smsEnabled ? 'sms-enabled' : 'sms-disabled'}`}
            onClick={onOpenSMSSettings}
            aria-label="SMS Settings"
            title={smsEnabled ? 'SMS Enabled' : 'SMS Disabled'}
          >
            <MessageSquare size={16} />
          </button>
          <button 
            className="control-button"
            onClick={() => setIsExpanded(!isExpanded)}
            aria-label={isExpanded ? 'Collapse' : 'Expand'}
          >
            {isExpanded ? '−' : '+'}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {isExpanded && (
          <motion.div
            className="alert-content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div className="alert-filters">
              <select 
                value={filter} 
                onChange={(e) => setFilter(e.target.value as any)}
                className="filter-select"
              >
                <option value="unacknowledged">Unacknowledged ({unacknowledgedCount})</option>
                <option value="critical">Critical ({criticalCount})</option>
                <option value="high">High Priority</option>
                <option value="all">All Alerts ({alerts.length})</option>
              </select>
            </div>

            <div className="alert-list">
              {filteredAlerts.length === 0 ? (
                <div className="no-alerts">
                  <Bell size={32} />
                  <span>No alerts found</span>
                </div>
              ) : (
                filteredAlerts.map((alert, index) => (
                  <motion.div
                    key={alert.id}
                    className={`alert-item ${alert.acknowledged ? 'acknowledged' : ''}`}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                  >
                    <div className="alert-icon-container">
                      {getAlertIcon(alert.type)}
                    </div>
                    <div className="alert-content-main">
                      <div className="alert-header-main">
                        <div className="alert-title-main">
                          <span className="alert-title-text">{alert.title}</span>
                          <div 
                            className="priority-badge"
                            style={{ backgroundColor: getPriorityColor(alert.priority) }}
                          >
                            {getPriorityLabel(alert.priority)}
                          </div>
                        </div>
                        <span className="alert-time">{formatTimestamp(alert.timestamp)}</span>
                      </div>
                      <div className="alert-message">{alert.message}</div>
                      <div className="alert-meta">
                        <span className="alert-component">{alert.component}</span>
                        {alert.actions && alert.actions.length > 0 && (
                          <div className="alert-actions">
                            {alert.actions.map(action => (
                              <button
                                key={action.id}
                                className={`action-button ${action.type}`}
                                onClick={action.action}
                              >
                                {action.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="alert-actions-main">
                      {!alert.acknowledged && (
                        <button
                          className="action-button primary"
                          onClick={() => handleAcknowledge(alert.id)}
                          title="Acknowledge"
                        >
                          <CheckCircle size={16} />
                        </button>
                      )}
                      <button
                        className="action-button secondary"
                        onClick={() => handleSendNotification(alert)}
                        title="Send Notification"
                      >
                        <Send size={16} />
                      </button>
                      <button
                        className="action-button danger"
                        onClick={() => handleDismiss(alert.id)}
                        title="Dismiss"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </motion.div>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default AlertSystem
