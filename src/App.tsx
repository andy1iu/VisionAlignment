import { useState, useEffect } from 'react'
import { Routes, Route } from 'react-router-dom'
import AlignmentView from './components/AlignmentView'
import MainDashboard from './components/MainDashboard'
import DemoView from './components/DemoView'
import { AuditEntry } from './components/AuditTrail'
import { Alert } from './components/AlertSystem'
import { auditService } from './services/auditService'
import { alertService } from './services/alertService'
import { alignmentService, AlignmentResult, AlignmentDebugEntry } from './services/alignmentService'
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
    percentMatch: 0,
    masterId: 'N/A',
    timestamp: 'N/A',
    instructions: {
      moveRight: 0,
      moveUp: 0,
      rotateCCW: 0,
      moveCloser: 0
    }
  })


  const [isLiveView, setIsLiveView] = useState(true)
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([])
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [currentUser] = useState('Operator_001') // In a real app, this would come from authentication
  const [showSMSSettings, setShowSMSSettings] = useState(false)
  const [currentView, setCurrentView] = useState<'alignment' | 'dashboard'>('dashboard')
  const [useRealAlignment, setUseRealAlignment] = useState(false)
  const [availableTemplates, setAvailableTemplates] = useState<string[]>([])
  const [selectedTemplate, setSelectedTemplate] = useState<string>('N/A')
  const [alignmentLogs, setAlignmentLogs] = useState<AlignmentDebugEntry[]>([])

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

  // Load available templates and set up alignment service
  useEffect(() => {
    const loadTemplates = async () => {
      const templates = await alignmentService.getTemplates()
      setAvailableTemplates(templates)
      
      // Set first template as selected if available
      if (templates.length > 0 && selectedTemplate === 'N/A') {
        setSelectedTemplate(templates[0])
      }
      
      // Set up alignment result callback
      alignmentService.onAlignmentResult = (result: AlignmentResult) => {
        // Only update alignment data if detection was successful
        // This ensures previous instructions persist when detection fails
        if (result.success) {
          const uiData = alignmentService.convertToUIFormat(result)
          setAlignmentData(uiData)

          // Log alignment updates
          auditService.logAlignmentAction(currentUser, 'Alignment Update',
            `Real-time alignment: ${result.percent_match.toFixed(1)}% (${alignmentService.getAlignmentStatus(result.percent_match)})`,
            result.percent_match >= 70 ? 'success' : 'warning')
        } else {
          // Log failure but don't update UI - keep previous instructions visible
          console.warn('Alignment detection failed, keeping previous instructions visible')
        }
      }
    }
    
    loadTemplates()
  }, [currentUser, selectedTemplate])

  useEffect(() => {
    const unsubscribe = alignmentService.subscribeDebug(entry => {
      setAlignmentLogs(prev => [entry, ...prev].slice(0, 100))
    })

    return () => {
      unsubscribe()
    }
  }, [])

  // Disable simulation - only use real alignment
  // useEffect(() => {
  //   // Simulation disabled - only real alignment data
  // }, [])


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

  // Real alignment detection handlers
  const handleStartRealAlignment = async () => {
    if (selectedTemplate && availableTemplates.includes(selectedTemplate)) {
      alignmentService.startContinuousDetection(selectedTemplate, 'hybrid', 1000)
      setUseRealAlignment(true)
      auditService.logSystemAction(currentUser, 'Alignment Mode', `Started real-time alignment with template ${selectedTemplate}`)
    } else {
      console.warn('Selected template not available:', selectedTemplate)
    }
  }

  const handleStopRealAlignment = () => {
    alignmentService.stopContinuousDetection()
    setUseRealAlignment(false)
    auditService.logSystemAction(currentUser, 'Alignment Mode', 'Stopped real-time alignment')
  }

  const handleTemplateChange = (templateId: string) => {
    setSelectedTemplate(templateId)
    if (useRealAlignment) {
      // Restart detection with new template
      alignmentService.stopContinuousDetection()
      alignmentService.startContinuousDetection(templateId, 'hybrid', 1000)
    }
  }


  return (
    <Routes>
      <Route path="/demo" element={<DemoView />} />
      <Route path="/*" element={
        currentView === 'dashboard' ? (
          <MainDashboard />
        ) : (
          <AlignmentView
            alignmentData={alignmentData}
            isLiveView={isLiveView}
            auditEntries={auditEntries}
            alerts={alerts}
            showSMSSettings={showSMSSettings}
            alignmentLogs={alignmentLogs}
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
            useRealAlignment={useRealAlignment}
            availableTemplates={availableTemplates}
            selectedTemplate={selectedTemplate}
            onStartRealAlignment={handleStartRealAlignment}
            onStopRealAlignment={handleStopRealAlignment}
            onTemplateChange={handleTemplateChange}
          />
        )
      } />
    </Routes>
  )
}

export default App
