import React, { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Camera, Eye, EyeOff, RotateCcw, Settings, Play, Square } from 'lucide-react'
import { baslerCameraService, CameraConfig, CameraFrame } from '../services/cameraService'
import './CameraPanel.css'

interface CameraPanelProps {
  isLiveView: boolean
  onToggleView: () => void
  morphValue: number
  percentMatch: number
}

const CameraPanel: React.FC<CameraPanelProps> = ({ 
  isLiveView, 
  onToggleView, 
  morphValue, 
  percentMatch 
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [isCameraConnected, setIsCameraConnected] = useState(false)
  const [isCapturing, setIsCapturing] = useState(false)
  const [cameraSettings, setCameraSettings] = useState<CameraConfig>({
    width: 1280,
    height: 720,
    fps: 30
  })

  const getMatchColor = (percent: number) => {
    if (percent >= 90) return '#137333'
    if (percent >= 70) return '#ea8600'
    return '#d93025'
  }

  // Initialize camera on component mount
  useEffect(() => {
    const initializeCamera = async () => {
      const success = await baslerCameraService.initialize(cameraSettings)
      setIsCameraConnected(success)
    }

    initializeCamera()

    return () => {
      baslerCameraService.dispose()
    }
  }, [])

  // Handle camera frame capture
  const handleFrameCapture = (frame: CameraFrame) => {
    if (canvasRef.current && isLiveView) {
      const canvas = canvasRef.current
      const ctx = canvas.getContext('2d')
      
      if (ctx) {
        canvas.width = frame.width
        canvas.height = frame.height
        ctx.putImageData(frame.data, 0, 0)
      }
    }
  }

  // Start/stop camera capture
  const toggleCapture = () => {
    if (isCapturing) {
      baslerCameraService.stopCapture()
      setIsCapturing(false)
    } else {
      baslerCameraService.startCapture(handleFrameCapture)
      setIsCapturing(true)
    }
  }

  return (
    <div className="camera-panel">
      <div className="camera-header">
        <div className="camera-title">
          <Camera size={20} />
          <span>Camera Feed</span>
        </div>
        <div className="header-controls">
          <div 
            className="match-indicator"
            style={{ backgroundColor: getMatchColor(percentMatch) }}
          >
            {Math.round(percentMatch)}% Match
          </div>
          <button 
            className={`capture-button ${isCapturing ? 'capturing' : ''}`}
            onClick={toggleCapture}
            disabled={!isCameraConnected}
            aria-label={isCapturing ? 'Stop Capture' : 'Start Capture'}
          >
            {isCapturing ? <Square size={16} /> : <Play size={16} />}
            <span>{isCapturing ? 'Stop' : 'Start'}</span>
          </button>
          <button 
            className="toggle-button"
            onClick={onToggleView}
            aria-label={isLiveView ? 'Switch to Preview' : 'Switch to Live'}
          >
            {isLiveView ? <Eye size={18} /> : <EyeOff size={18} />}
            <span>{isLiveView ? 'Live' : 'Preview'}</span>
          </button>
        </div>
      </div>

      <div className="camera-container">
        <AnimatePresence mode="wait">
          <motion.div
            key={isLiveView ? 'live' : 'preview'}
            className="camera-feed"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.3 }}
          >
            <div className="feed-background">
              {isCameraConnected && isCapturing ? (
                <canvas
                  ref={canvasRef}
                  className="camera-canvas"
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover'
                  }}
                />
              ) : (
                <div className="factory-scene">
                  <div className="workbench"></div>
                  <div className="machinery"></div>
                  <div className="components">
                    <div className="component"></div>
                    <div className="component"></div>
                    <div className="component"></div>
                  </div>
                </div>
              )}
              
              <div className="feed-overlay">
                {!isCameraConnected ? (
                  <div className="camera-status">
                    <Camera size={32} />
                    <span>Camera Not Connected</span>
                    <small>Please check camera connection</small>
                  </div>
                ) : isLiveView ? (
                  <>
                    <div className="misaligned-indicator">
                      <RotateCcw size={24} />
                      <span>Live View</span>
                    </div>
                    <div className="ghost-outline red">
                      <div className="ghost-feature"></div>
                      <div className="ghost-feature"></div>
                      <div className="ghost-feature"></div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="aligned-indicator">
                      <div className="checkmark">✓</div>
                      <span>Corrected View</span>
                    </div>
                    <div className="ghost-outline green">
                      <div className="ghost-feature"></div>
                      <div className="ghost-feature"></div>
                      <div className="ghost-feature"></div>
                    </div>
                  </>
                )}
              </div>
              
              {morphValue > 0 && (
                <motion.div 
                  className="morph-overlay"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: morphValue / 100 }}
                  style={{
                    background: `linear-gradient(45deg, 
                      rgba(26, 115, 232, ${morphValue / 200}) 0%, 
                      rgba(19, 115, 51, ${morphValue / 200}) 100%)`
                  }}
                />
              )}
            </div>
            
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="camera-controls">
        <div className="control-info">
          <span className="control-label">
            {isLiveView ? 'Current misaligned view' : 'Synthesized corrected view'}
          </span>
          <span className="control-description">
            {isLiveView 
              ? 'Shows current camera position with misalignment indicators' 
              : 'Shows predicted view after applying corrections'
            }
          </span>
        </div>
      </div>
    </div>
  )
}

export default CameraPanel
