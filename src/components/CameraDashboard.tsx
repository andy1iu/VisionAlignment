import React, { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Grid3X3, 
  List, 
  Settings, 
  Play, 
  Square, 
  Maximize2,
  Minimize2,
  ArrowLeft,
  RefreshCw
} from 'lucide-react'
import { baslerCameraService, CameraConfig, CameraFrame } from '../services/cameraService'
import AlignmentView from './AlignmentView'
import './CameraDashboard.css'

export interface CameraView {
  id: string
  name: string
  location: string
  status: 'connected' | 'disconnected' | 'error'
  isActive: boolean
  config: CameraConfig
  lastFrame?: CameraFrame
}

interface CameraDashboardProps {
  onBackToMain: () => void
  onSelectCamera: (cameraId: string) => void
}

const CameraDashboard: React.FC<CameraDashboardProps> = ({ 
  onBackToMain, 
  onSelectCamera
}) => {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [selectedCamera, setSelectedCamera] = useState<string | null>(null)
  
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [cameras, setCameras] = useState<CameraView[]>([
    {
      id: 'camera-1',
      name: 'Station A - Main View',
      location: 'Assembly Line 1',
      status: 'connected',
      isActive: false,
      config: { width: 1280, height: 720, fps: 30 }
    },
    {
      id: 'camera-2', 
      name: 'Station B - Side View',
      location: 'Assembly Line 1',
      status: 'connected',
      isActive: false,
      config: { width: 1280, height: 720, fps: 30 }
    },
    {
      id: 'camera-3',
      name: 'Station C - Detail View', 
      location: 'Assembly Line 2',
      status: 'disconnected',
      isActive: false,
      config: { width: 1920, height: 1080, fps: 30 }
    },
    {
      id: 'camera-4',
      name: 'Station D - Overview',
      location: 'Assembly Line 2', 
      status: 'connected',
      isActive: false,
      config: { width: 1280, height: 720, fps: 30 }
    },
    {
      id: 'camera-5',
      name: 'Station E - Quality Check',
      location: 'Assembly Line 3',
      status: 'error',
      isActive: false,
      config: { width: 1920, height: 1080, fps: 30 }
    },
    {
      id: 'camera-6',
      name: 'Station F - Final Inspection',
      location: 'Assembly Line 3',
      status: 'connected',
      isActive: false,
      config: { width: 1280, height: 720, fps: 30 }
    }
  ])

  const [isRefreshing, setIsRefreshing] = useState(false)

  // Alignment data for the selected camera
  const [alignmentData] = useState({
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
  const [auditEntries, setAuditEntries] = useState([])
  const [alerts] = useState([])
  const [showSMSSettings, setShowSMSSettings] = useState(false)


  // Simulate camera status updates
  useEffect(() => {
    const interval = setInterval(() => {
      setCameras(prev => prev.map(camera => ({
        ...camera,
        status: Math.random() > 0.1 ? camera.status : 
          (Math.random() > 0.5 ? 'connected' : 'disconnected')
      })))
    }, 5000)

    return () => clearInterval(interval)
  }, [])

  const handleCameraSelect = (cameraId: string) => {
    setSelectedCamera(cameraId)
    onSelectCamera(cameraId)
  }

  const handleCameraToggle = async (cameraId: string) => {
    const camera = cameras.find(c => c.id === cameraId)
    if (!camera) return

    if (camera.isActive) {
      // Stop camera
      await baslerCameraService.stopCapture()
      setCameras(prev => prev.map(c => 
        c.id === cameraId ? { ...c, isActive: false } : c
      ))
    } else {
      // Start camera
      const success = await baslerCameraService.startCapture((frame) => {
        setCameras(prev => prev.map(c => 
          c.id === cameraId ? { ...c, lastFrame: frame } : c
        ))
      })
      
      if (success) {
        setCameras(prev => prev.map(c => 
          c.id === cameraId ? { ...c, isActive: true } : c
        ))
      }
    }
  }

  const handleRefresh = async () => {
    setIsRefreshing(true)
    // Simulate refresh delay
    await new Promise(resolve => setTimeout(resolve, 1000))
    setIsRefreshing(false)
  }

  // Handler functions for alignment view
  const handleToggleView = () => {
    const newView = !isLiveView
    setIsLiveView(newView)
  }

  const handleClearAuditHistory = () => {
    setAuditEntries([])
  }

  const handleExportAuditHistory = () => {
    // Export functionality
  }

  const handleAcknowledgeAlert = () => {
    // Alert acknowledgment
  }

  const handleDismissAlert = () => {
    // Alert dismissal
  }

  const handleSendNotification = () => {
    // Send notification
  }

  const handleToggleSound = () => {
    // Toggle sound
  }

  const handleOpenSMSSettings = () => {
    setShowSMSSettings(true)
  }

  const handleCloseSMSSettings = () => {
    setShowSMSSettings(false)
  }

  const handleOpenDashboard = () => {
    setSelectedCamera(null)
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'connected': return '#137333'
      case 'disconnected': return '#ea8600'
      case 'error': return '#d93025'
      default: return '#5f6368'
    }
  }

  const getStatusText = (status: string) => {
    switch (status) {
      case 'connected': return 'Connected'
      case 'disconnected': return 'Disconnected'
      case 'error': return 'Error'
      default: return 'Unknown'
    }
  }

  const connectedCameras = cameras.filter(c => c.status === 'connected').length
  const activeCameras = cameras.filter(c => c.isActive).length

  // If a camera is selected, render only the AlignmentView without any container
  if (selectedCamera) {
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
        onBackToGrid={() => setSelectedCamera(null)}
      />
    )
  }

  // If no camera is selected, render the camera dashboard
  return (
    <div className={`camera-dashboard ${isFullscreen ? 'fullscreen' : ''}`}>
      <div className="dashboard-header">
        <div className="dashboard-title">
          <button className="back-button" onClick={onBackToMain}>
            <ArrowLeft size={20} />
          </button>
          <div className="ford-logo">
            <span className="logo-text">FORD</span>
          </div>
          <span>Camera Dashboard</span>
          <div className="camera-stats">
            <span className="stat">{connectedCameras} Connected</span>
            <span className="stat">{activeCameras} Active</span>
          </div>
        </div>
        
        <div className="dashboard-controls">
          <div className="view-controls">
            <button 
              className={`view-button ${viewMode === 'grid' ? 'active' : ''}`}
              onClick={() => setViewMode('grid')}
            >
              <Grid3X3 size={18} />
            </button>
            <button 
              className={`view-button ${viewMode === 'list' ? 'active' : ''}`}
              onClick={() => setViewMode('list')}
            >
              <List size={18} />
            </button>
          </div>
          
          <button 
            className="control-button"
            onClick={handleRefresh}
            disabled={isRefreshing}
          >
            <RefreshCw size={16} className={isRefreshing ? 'spinning' : ''} />
            Refresh
          </button>
          
          <button 
            className="control-button"
            onClick={() => setIsFullscreen(!isFullscreen)}
          >
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          </button>
        </div>
      </div>

      <div className="dashboard-content">
        <AnimatePresence mode="wait">
          <motion.div
            key={viewMode}
            className={`camera-container ${viewMode}`}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.3 }}
          >
            {cameras.map((camera, index) => (
              <motion.div
                key={camera.id}
                className={`camera-card ${camera.isActive ? 'active' : ''} ${selectedCamera === camera.id ? 'selected' : ''}`}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
                onClick={() => handleCameraSelect(camera.id)}
              >
                <div className="camera-header">
                  <div className="camera-info">
                    <h3 className="camera-name">{camera.name}</h3>
                    <p className="camera-location">{camera.location}</p>
                  </div>
                  <div className="camera-status">
                    <div 
                      className="status-indicator"
                      style={{ backgroundColor: getStatusColor(camera.status) }}
                    />
                    <span className="status-text">{getStatusText(camera.status)}</span>
                  </div>
                </div>

                <div className="camera-preview">
                  {camera.isActive && camera.lastFrame ? (
                    <div className="live-feed">
                      <div className="live-indicator">
                        <div className="pulse-dot" />
                        <span>LIVE</span>
                      </div>
                    </div>
                  ) : (
                    <div className="preview-placeholder">
                      <div className="placeholder-icon">📷</div>
                      <span>No Feed</span>
                    </div>
                  )}
                </div>

                <div className="camera-controls">
                  <button
                    className={`control-button ${camera.isActive ? 'stop' : 'start'}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      handleCameraToggle(camera.id)
                    }}
                    disabled={camera.status !== 'connected'}
                  >
                    {camera.isActive ? <Square size={16} /> : <Play size={16} />}
                    {camera.isActive ? 'Stop' : 'Start'}
                  </button>
                  
                  <button
                    className="control-button secondary"
                    onClick={(e) => {
                      e.stopPropagation()
                      // Open camera settings
                    }}
                    disabled={camera.status !== 'connected'}
                  >
                    <Settings size={16} />
                    Settings
                  </button>
                </div>

                <div className="camera-details">
                  <div className="detail-item">
                    <span className="detail-label">Resolution:</span>
                    <span className="detail-value">{camera.config.width}x{camera.config.height}</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">FPS:</span>
                    <span className="detail-value">{camera.config.fps}</span>
                  </div>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}

export default CameraDashboard
