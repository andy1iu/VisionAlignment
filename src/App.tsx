import { useState, useEffect } from 'react'
import AlignmentView from './components/AlignmentView'
import MainDashboard from './components/MainDashboard'
import { AuditEntry } from './components/AuditTrail'
import { Alert } from './components/AlertSystem'
import { auditService } from './services/auditService'
import { alertService } from './services/alertService'
import './App.css'

interface AlignmentData {
  percentMatch: number
  masterId: string
  timestamp: string
  instructions: {
    moveRight: number
    moveUp: number
    rotateCCW: number
    moveCloser: number
  }
}

function App() {
  const [alignmentData, setAlignmentData] = useState<AlignmentData>({
    percentMatch: 68,
    masterId: 'A103',
    timestamp: '14:32:17',
    instructions: {
      moveRight: 3.2,
      moveUp: 1.1,
      rotateCCW: 2.7,
      moveCloser: 12
    }
  })

  const [isLiveView, setIsLiveView] = useState(true)
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([])
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [currentUser] = useState('Operator_001') // In a real app, this would come from authentication
  const [showSMSSettings, setShowSMSSettings] = useState(false)
  const [currentView, setCurrentView] = useState<'alignment' | 'dashboard'>('dashboard')

  // Subscribe to audit and alert services
  useEffect(() => {
    const unsubscribeAudit = auditService.subscribe(setAuditEntries)
    const unsubscribeAlerts = alertService.subscribe(setAlerts)

    // Log initial app start
    auditService.logSystemAction(currentUser, 'App Started', 'Vision Station Alignment System initialized')

    return () => {
      unsubscribeAudit()
      unsubscribeAlerts()
    }
  }, [currentUser])

  // Simulate real-time updates
  useEffect(() => {
    const interval = setInterval(() => {
      const newPercentMatch = Math.max(0, Math.min(100, alignmentData.percentMatch + (Math.random() - 0.5) * 2))
      
      setAlignmentData(prev => ({
        ...prev,
        percentMatch: newPercentMatch,
        timestamp: new Date().toLocaleTimeString('en-US', { 
          hour12: false, 
          hour: '2-digit', 
          minute: '2-digit', 
          second: '2-digit' 
        })
      }))

      // Log alignment updates and create alerts based on match percentage
      if (newPercentMatch >= 90) {
        auditService.logAlignmentAction(currentUser, 'Alignment Update', `Alignment quality: ${newPercentMatch.toFixed(1)}% (Excellent)`, 'success')
      } else if (newPercentMatch >= 70) {
        auditService.logAlignmentAction(currentUser, 'Alignment Update', `Alignment quality: ${newPercentMatch.toFixed(1)}% (Acceptable)`, 'warning')
      } else {
        auditService.logAlignmentAction(currentUser, 'Alignment Update', `Alignment quality: ${newPercentMatch.toFixed(1)}% (Poor)`, 'error')
        
        // Create alert for poor alignment
        if (newPercentMatch < 50) {
          alertService.createAlignmentErrorAlert(`Alignment quality critically low at ${newPercentMatch.toFixed(1)}%`)
        } else if (newPercentMatch < 70) {
          alertService.createAlignmentWarningAlert(newPercentMatch)
        }
      }
    }, 1000)

    return () => clearInterval(interval)
  }, [alignmentData.percentMatch, currentUser])


  // Handler functions
  const handleToggleView = () => {
    const newView = !isLiveView
    setIsLiveView(newView)
    auditService.logCameraAction(currentUser, 'View Toggle', `Switched to ${newView ? 'Live' : 'Preview'} view`)
  }

  const handleClearAuditHistory = () => {
    auditService.clearEntries()
    auditService.logSystemAction(currentUser, 'Audit Cleared', 'Audit trail history cleared')
  }

  const handleExportAuditHistory = () => {
    const csvData = auditService.exportEntriesCSV()
    const blob = new Blob([csvData], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `audit-trail-${new Date().toISOString().split('T')[0]}.csv`
    a.click()
    URL.revokeObjectURL(url)
    auditService.logSystemAction(currentUser, 'Audit Exported', 'Audit trail exported to CSV')
  }

  const handleAcknowledgeAlert = (alertId: string) => {
    alertService.acknowledgeAlert(alertId)
    auditService.logSystemAction(currentUser, 'Alert Acknowledged', `Alert ${alertId} acknowledged`)
  }

  const handleDismissAlert = (alertId: string) => {
    alertService.dismissAlert(alertId)
    auditService.logSystemAction(currentUser, 'Alert Dismissed', `Alert ${alertId} dismissed`)
  }

  const handleSendNotification = (alert: Alert) => {
    alertService.sendNotification(alert)
    auditService.logSystemAction(currentUser, 'Notification Sent', `Notification sent for alert: ${alert.title}`)
  }

  const handleToggleSound = () => {
    const soundEnabled = alertService.toggleSound()
    auditService.logSystemAction(currentUser, 'Sound Toggled', `Alert sound ${soundEnabled ? 'enabled' : 'disabled'}`)
  }

  const handleOpenSMSSettings = () => {
    setShowSMSSettings(true)
    auditService.logSystemAction(currentUser, 'SMS Settings Opened', 'SMS settings dialog opened')
  }

  const handleCloseSMSSettings = () => {
    setShowSMSSettings(false)
    auditService.logSystemAction(currentUser, 'SMS Settings Closed', 'SMS settings dialog closed')
  }

  const handleOpenDashboard = () => {
    setCurrentView('dashboard')
    auditService.logSystemAction(currentUser, 'Dashboard Opened', 'Main dashboard opened')
  }


  if (currentView === 'dashboard') {
    return (
      <MainDashboard />
    )
  }

  return (
    <AlignmentView
      alignmentData={alignmentData}
      isLiveView={isLiveView}
      auditEntries={auditEntries}
      alerts={alerts}
      showSMSSettings={showSMSSettings}
      onToggleView={handleToggleView}
      onClearAuditHistory={handleClearAuditHistory}
      onExportAuditHistory={handleExportAuditHistory}
      onAcknowledgeAlert={handleAcknowledgeAlert}
      onDismissAlert={handleDismissAlert}
      onSendNotification={handleSendNotification}
      onToggleSound={handleToggleSound}
      onOpenSMSSettings={handleOpenSMSSettings}
      onCloseSMSSettings={handleCloseSMSSettings}
      onOpenDashboard={handleOpenDashboard}
    />
  )
}

export default App
