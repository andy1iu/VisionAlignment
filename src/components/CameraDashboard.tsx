import React, { useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Grid3X3, 
  List, 
  Settings, 
  Eye,
  Maximize2,
  Minimize2,
  ArrowLeft,
  RefreshCw
} from 'lucide-react'
import { CameraConfig, CameraFrame, baslerCameraService } from '../services/cameraService'
import { STREAM_URLS } from '../config/streamUrls'
import AlignmentView from './AlignmentView'
import CameraPreview from './CameraPreview'
import './CameraDashboard.css'

export interface CameraView {
  id: string
  name: string
  location: string
  status: 'connected' | 'disconnected' | 'error'
  isActive: boolean
  config: CameraConfig
  lastFrame?: CameraFrame
  streamUrl?: string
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
      id: 'camera-raw-materials',
      name: 'Raw Materials',
      location: 'Material Intake',
      status: STREAM_URLS.rawMaterials ? 'connected' : 'disconnected',
      isActive: Boolean(STREAM_URLS.rawMaterials),
      config: { width: 1280, height: 720, fps: 30 },
      streamUrl: STREAM_URLS.rawMaterials
    },
    {
      id: 'camera-line1-main',
      name: 'Main View',
      location: 'Assembly Line 1',
      status: STREAM_URLS.line1Main ? 'connected' : 'disconnected',
      isActive: Boolean(STREAM_URLS.line1Main),
      config: { width: 1280, height: 720, fps: 30 },
      streamUrl: STREAM_URLS.line1Main
    },
    {
      id: 'camera-line1-side',
      name: 'Side View',
      location: 'Assembly Line 1',
      status: STREAM_URLS.line1Side ? 'connected' : 'disconnected',
      isActive: Boolean(STREAM_URLS.line1Side),
      config: { width: 1280, height: 720, fps: 30 },
      streamUrl: STREAM_URLS.line1Side
    },
    {
      id: 'camera-line2-main',
      name: 'Main View',
      location: 'Assembly Line 2',
      status: STREAM_URLS.line2Main ? 'connected' : 'disconnected',
      isActive: Boolean(STREAM_URLS.line2Main),
      config: { width: 1920, height: 1080, fps: 30 },
      streamUrl: STREAM_URLS.line2Main
    },
    {
      id: 'camera-line2-side',
      name: 'Side View',
      location: 'Assembly Line 2',
      status: STREAM_URLS.line2Side ? 'connected' : 'disconnected',
      isActive: Boolean(STREAM_URLS.line2Side),
      config: { width: 1920, height: 1080, fps: 30 },
      streamUrl: STREAM_URLS.line2Side
    },
    {
      id: 'camera-finished-goods',
      name: 'Finished Goods',
      location: 'Outbound QA',
      status: STREAM_URLS.finishedGoods ? 'connected' : 'disconnected',
      isActive: Boolean(STREAM_URLS.finishedGoods),
      config: { width: 1280, height: 720, fps: 30 },
      streamUrl: STREAM_URLS.finishedGoods
    }
  ])

  const [isRefreshing, setIsRefreshing] = useState(false)

  // Alignment data for the selected camera
  const [alignmentData] = useState({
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
  const [auditEntries, setAuditEntries] = useState([])
  const [alerts] = useState([])
  const [showSMSSettings, setShowSMSSettings] = useState(false)
  const [snapshotModal, setSnapshotModal] = useState<{ title: string; image: string } | null>(null)

  const handlePreviewStatusChange = useCallback((cameraId: string, hasFeed: boolean) => {
    setCameras(prev => prev.map(camera => {
      if (camera.id !== cameraId) {
        return camera
      }

      const nextStatus = hasFeed ? 'connected' : 'disconnected'
      if (camera.status === nextStatus && camera.isActive === hasFeed) {
        return camera
      }

      return {
        ...camera,
        status: nextStatus,
        isActive: hasFeed
      }
    }))
  }, [])


  const handleCameraSelect = (cameraId: string) => {
    setSelectedCamera(cameraId)
    onSelectCamera(cameraId)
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

  const selectedCameraData = selectedCamera
    ? cameras.find(camera => camera.id === selectedCamera) || null
    : null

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
  if (selectedCamera && selectedCameraData) {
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
        cameraId={selectedCameraData.id}
        cameraStreamUrl={selectedCameraData.streamUrl}
      />
    )
  }

  // If no camera is selected, render the camera dashboard
  return (
    <>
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
            {cameras.map((camera, index) => {
              const masterSnapshot = baslerCameraService.getMasterSnapshot(camera.id)

              return (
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

                <div className={`camera-preview ${camera.isActive ? 'has-feed' : ''}`}>
                  {camera.streamUrl ? (
                    <CameraPreview
                      cameraId={camera.id}
                      streamUrl={camera.streamUrl}
                      config={camera.config}
                      onStatusChange={(hasFeed) => handlePreviewStatusChange(camera.id, hasFeed)}
                    />
                  ) : (
                    <div className="preview-placeholder">
                      <div className="placeholder-icon">📷</div>
                      <span>No Feed</span>
                    </div>
                  )}
                </div>

                <div className="camera-controls">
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
                  <button
                    className="control-button"
                    onClick={(e) => {
                      e.stopPropagation()
                      if (!camera.streamUrl) {
                        return
                      }
                      if (masterSnapshot) {
                        setSnapshotModal({ title: `${camera.name} – Master`, image: masterSnapshot })
                      }
                    }}
                    disabled={!masterSnapshot}
                  >
                    <Eye size={16} />
                    View Master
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
              )
            })}
          </motion.div>
        </AnimatePresence>
      </div>
      </div>

      {snapshotModal && (
        <div className="snapshot-modal" role="dialog" aria-label={`${snapshotModal.title} master image`}>
          <div className="snapshot-modal__content">
            <button
              className="snapshot-modal__close"
              onClick={() => setSnapshotModal(null)}
              aria-label="Close master image"
            >
              ×
            </button>
            <h3>{snapshotModal.title}</h3>
            <img src={snapshotModal.image} alt={snapshotModal.title} />
          </div>
        </div>
      )}
    </>
  )
}

export default CameraDashboard
