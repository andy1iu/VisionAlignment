import { useState, useEffect } from 'react'
import { Routes, Route } from 'react-router-dom'
import AlignmentView from './components/AlignmentView'
import MainDashboard from './components/MainDashboard'
import DemoView from './components/DemoView'
import { auditService } from './services/auditService'
import { alignmentService, AlignmentResult } from './services/alignmentService'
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
  const [currentUser] = useState('Operator_001') // In a real app, this would come from authentication
  const [showSMSSettings, setShowSMSSettings] = useState(false)
  const [currentView, setCurrentView] = useState<'alignment' | 'dashboard'>('dashboard')
  const [_availableTemplates, setAvailableTemplates] = useState<string[]>([])
  const [selectedTemplate, setSelectedTemplate] = useState<string>('N/A')

  // Subscribe to audit and alert services
  useEffect(() => {
    auditService.logSystemAction(currentUser, 'App Started', 'Vision Station Alignment System initialized')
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

  const handleCloseSMSSettings = () => {
    setShowSMSSettings(false)
    auditService.logSystemAction(currentUser, 'SMS Settings Closed', 'SMS settings dialog closed')
  }

  const handleOpenDashboard = () => {
    setCurrentView('dashboard')
    auditService.logSystemAction(currentUser, 'Dashboard Opened', 'Main dashboard opened')
  }

  const handleTemplateCaptured = (templateId: string) => {
    setSelectedTemplate(templateId)
    alignmentService.getTemplates().then(setAvailableTemplates)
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
            showSMSSettings={showSMSSettings}
            onToggleView={handleToggleView}
            onCloseSMSSettings={handleCloseSMSSettings}
            onOpenDashboard={handleOpenDashboard}
            selectedTemplate={selectedTemplate}
            onTemplateCaptured={handleTemplateCaptured}
          />
        )
      } />
    </Routes>
  )
}

export default App
