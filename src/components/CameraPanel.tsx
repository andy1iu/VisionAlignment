import React, { useEffect, useRef, useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Camera, Eye, RotateCcw, ArrowRight, ArrowUp, Move3D, Navigation, Gamepad2 } from 'lucide-react'
import { baslerCameraService, CameraConfig, CameraFrame } from '../services/cameraService'
import { alignmentService } from '../services/alignmentService'
import { timerService } from '../services/timerService'
import AlignmentGameOverlay from './AlignmentGameOverlay'
import './CameraPanel.css'

interface Instructions {
  moveRight: number
  moveUp: number
  rotateCCW: number
  moveCloser: number
}

interface CameraPanelProps {
  isLiveView: boolean
  onToggleView: () => void
  morphValue: number
  percentMatch: number
  cameraId: string
  streamUrl?: string
  templateId?: string
  onTemplateCaptured?: (templateId: string) => void
  instructions?: Instructions
}

const CameraPanel: React.FC<CameraPanelProps> = ({
  isLiveView,
  onToggleView: _unusedToggle,
  morphValue,
  percentMatch,
  cameraId,
  streamUrl,
  templateId,
  onTemplateCaptured,
  instructions = { moveRight: 0, moveUp: 0, rotateCCW: 0, moveCloser: 0 }
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [isCameraConnected, setIsCameraConnected] = useState(false)
  const [isCapturing, setIsCapturing] = useState(false)
  const isCapturingRef = useRef(false)
  const [isCapturingTemplate, setIsCapturingTemplate] = useState(false)
  const [isLoadingTemplate, setIsLoadingTemplate] = useState(false)
  const [cameraSettings] = useState<CameraConfig>({
    width: 720,  // Request 720 width (will become height after 90° CW rotation)
    height: 540,  // Request 540 height (will become width after 90° CW rotation)
    fps: 30
  })
  const [snapshot, setSnapshot] = useState<string | null>(null)
  const [showSnapshot, setShowSnapshot] = useState(false)
  const [masterTemplate, setMasterTemplate] = useState<string | null>(null)
  const [capturedFrame, setCapturedFrame] = useState<string | null>(null)
  const [countdown, setCountdown] = useState<number>(30)
  const [isComparingAlignment, setIsComparingAlignment] = useState(false)
  const [gameMode, setGameMode] = useState(false)

  useEffect(() => {
    const storedSnapshot = baslerCameraService.getMasterSnapshot(cameraId)
    setSnapshot(storedSnapshot)
    const storedCapturedFrame = baslerCameraService.getLatestCapturedFrame(cameraId)
    setCapturedFrame(storedCapturedFrame)
  }, [cameraId])

  useEffect(() => {
    if (!streamUrl) {
      setShowSnapshot(false)
    }
  }, [streamUrl])

  const getMatchColor = (percent: number) => {
    if (percent === 0) return '#5f6368' // N/A state
    if (percent >= 90) return '#137333'
    if (percent >= 70) return '#ea8600'
    return '#d93025'
  }

  // Initialize camera on component mount and auto-start capture
  useEffect(() => {
    let isMounted = true
    let unsubscribe: (() => void) | null = null

    const initializeCamera = async () => {
      const success = streamUrl
        ? await baslerCameraService.initializeStream(cameraId, streamUrl, cameraSettings)
        : await baslerCameraService.initialize(cameraId, cameraSettings)

      if (!isMounted) {
        return
      }

      setIsCameraConnected(success)

      if (!success) {
        setIsCapturing(false)
        return
      }

      try {
        unsubscribe = await baslerCameraService.subscribe(cameraId, handleFrameCapture)
        if (isMounted) {
          setIsCapturing(true)
          isCapturingRef.current = true
        }
      } catch (error) {
        console.error('Failed to subscribe to camera stream:', error)
        if (isMounted) {
          setIsCapturing(false)
          isCapturingRef.current = false
        }
      }
    }

    initializeCamera()

    return () => {
      isMounted = false
      if (unsubscribe) {
        unsubscribe()
      }
      setIsCapturing(false)
      isCapturingRef.current = false
    }
  }, [cameraId, streamUrl])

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

  const captureSnapshot = async () => {
    if (!canvasRef.current || !isCapturing) {
      return
    }

    try {
      const dataUrl = canvasRef.current.toDataURL('image/png')
      setSnapshot(dataUrl)
      setMasterTemplate(dataUrl) // Store as master template
      baslerCameraService.setMasterSnapshot(cameraId, dataUrl)
      setShowSnapshot(true)

      // If we have a templateId, save it as a template to the backend
      if (templateId && templateId !== 'N/A') {
        setIsCapturingTemplate(true)
        try {
          // Convert data URL to base64 (remove data:image/png;base64, prefix)
          const base64Data = dataUrl.split(',')[1]

          const success = await alignmentService.addTemplate(templateId, base64Data, {
            description: `Master template for ${templateId}`,
            created_at: new Date().toISOString(),
            source: 'camera_capture'
          })

          if (success) {
            console.log(`Template ${templateId} saved to backend successfully`)
            if (onTemplateCaptured) {
              onTemplateCaptured(templateId)
            }

            // Start the auto-compare timer after template is captured
            startAutoCompareTimer(true)
          } else {
            console.error(`Failed to save template ${templateId} to backend`)
          }
        } catch (error) {
          console.error('Failed to save template to backend:', error)
        } finally {
          setIsCapturingTemplate(false)
        }
      }
    } catch (error) {
      console.error('Failed to capture snapshot:', error)
    }
  }

  // Stop the auto-compare timer
  const stopAutoCompareTimer = useCallback(() => {
    if (templateId && templateId !== 'N/A') {
      timerService.stopTimer(cameraId, templateId)
    }
  }, [cameraId, templateId])

  // Auto-capture and compare frame every 30 seconds
  const captureAndCompareFrame = useCallback(async () => {
    // Use ref instead of state to get current value
    if (!canvasRef.current || !isCapturingRef.current || !templateId || templateId === 'N/A') {
      console.log(`[CameraPanel] Skipping capture: canvas=${!!canvasRef.current}, capturing=${isCapturingRef.current}, templateId=${templateId}`)
      return
    }

    try {
      setIsComparingAlignment(true)

      // Capture current frame
      const dataUrl = canvasRef.current.toDataURL('image/png')
      setCapturedFrame(dataUrl)
      baslerCameraService.setLatestCapturedFrame(cameraId, dataUrl)

      // Compare with template using backend - PASS THE CAMERA ID
      console.log(`Comparing frame with template ${templateId} on camera ${cameraId}`)
      const result = await alignmentService.detectAlignment(templateId, 'hybrid', cameraId)

      if (result.success) {
        console.log(`✅ Alignment result: ${result.percent_match.toFixed(2)}% match`)
        console.log('📊 Instructions:', result.instructions)
        console.log(`   Move Right: ${result.instructions.moveRight?.toFixed(2) || 'N/A'} mm`)
        console.log(`   Move Up: ${result.instructions.moveUp?.toFixed(2) || 'N/A'} mm`)
        console.log(`   Rotate CCW: ${result.instructions.rotateCCW?.toFixed(2) || 'N/A'}°`)
        console.log(`   Move Closer: ${result.instructions.moveCloser?.toFixed(2) || 'N/A'} mm`)

        // Trigger callback to update parent component with alignment result
        if (alignmentService.onAlignmentResult) {
          alignmentService.onAlignmentResult(result)
        }
      } else {
        console.warn('❌ Alignment comparison failed:', result.error)
      }
    } catch (error) {
      console.error('Failed to capture and compare frame:', error)
    } finally {
      setIsComparingAlignment(false)
    }
  }, [cameraId, templateId])

  // Start the auto-compare timer
  const startAutoCompareTimer = useCallback((reset = false) => {
    if (!templateId || templateId === 'N/A') {
      return
    }

    if (reset) {
      timerService.resetTimer(cameraId, templateId)
    }

    // Start the global timer
    timerService.startTimer(cameraId, templateId, 30000, captureAndCompareFrame)

    console.log(`Started auto-compare timer for ${cameraId}::${templateId} (30s interval)`)
  }, [cameraId, templateId, captureAndCompareFrame])

  // Update the timer callback on mount and whenever captureAndCompareFrame changes
  useEffect(() => {
    if (!templateId || templateId === 'N/A') {
      return
    }

    // Check if a timer is already running for this camera
    if (timerService.isTimerRunning(cameraId, templateId)) {
      // Update the callback to use the latest closure
      // This ensures that when the component remounts (e.g., after navigating away and back),
      // the timer uses the fresh callback with the new canvas ref
      timerService.updateCallback(cameraId, templateId, captureAndCompareFrame)
      console.log(`[CameraPanel] Updated callback for existing timer ${cameraId}::${templateId}`)
    }
  }, [cameraId, templateId, captureAndCompareFrame])

  // Force callback update on every mount (when isCapturing becomes true)
  useEffect(() => {
    if (!templateId || templateId === 'N/A' || !isCapturing) {
      return
    }

    // When the camera starts capturing, update the timer callback if a timer exists
    if (timerService.isTimerRunning(cameraId, templateId)) {
      console.log(`[CameraPanel] Camera is capturing, forcing callback update for ${cameraId}::${templateId}`)
      timerService.updateCallback(cameraId, templateId, captureAndCompareFrame)
    }
  }, [cameraId, templateId, isCapturing, captureAndCompareFrame])

  // Subscribe to countdown updates from the global timer service
  useEffect(() => {
    if (!templateId || templateId === 'N/A') {
      return
    }

    // Subscribe to countdown updates
    const unsubscribe = timerService.subscribeToCountdown(cameraId, templateId, (remaining) => {
      setCountdown(remaining)
    })

    return unsubscribe
  }, [cameraId, templateId])

  // Cleanup timers on unmount (but don't stop them - they persist globally)
  useEffect(() => {
    return () => {
      // Don't stop the timer on unmount - it should persist across navigation
      // The timer will continue running and sync when the component remounts
    }
  }, [])

  // Load template when templateId changes
  useEffect(() => {
    const loadTemplate = async () => {
      if (templateId && templateId !== 'N/A') {
        try {
          const templateData = await alignmentService.getTemplate(templateId)
          if (templateData) {
            const templateImage = `data:image/jpeg;base64,${templateData.image_data}`
            setMasterTemplate(templateImage)
            startAutoCompareTimer(true)
            return
          }
        } catch (error) {
          console.error('Failed to load template:', error)
        }
      }
      // If there is no valid template, reset local state and timers
      setMasterTemplate(null)
      stopAutoCompareTimer()
    }
    loadTemplate()
  }, [templateId, startAutoCompareTimer, stopAutoCompareTimer])

  const openSnapshot = async () => {
    // First try to get the stored template from backend if templateId is available
    if (templateId && templateId !== 'N/A') {
      setIsLoadingTemplate(true);
      try {
        const templateData = await alignmentService.getTemplate(templateId);
        if (templateData) {
          const templateImage = `data:image/jpeg;base64,${templateData.image_data}`;
          setSnapshot(templateImage);
          setShowSnapshot(true);
          console.log(`Showing stored template: ${templateId}`);
          return;
        } else {
          console.log(`Template ${templateId} not found in backend, showing current frame`);
          // If template doesn't exist, show current camera frame
          const frameResponse = await fetch(`http://localhost:8000/camera/${encodeURIComponent(cameraId)}/frame`);
          if (frameResponse.ok) {
            const frameData = await frameResponse.json();
            const templateImage = `data:image/jpeg;base64,${frameData.frame}`;
            setSnapshot(templateImage);
            setShowSnapshot(true);
            return;
          }
        }
      } catch (error) {
        console.error('Failed to get template from backend:', error);
      } finally {
        setIsLoadingTemplate(false);
      }
    }

    // Fallback to local snapshot
    const latest = baslerCameraService.getMasterSnapshot(cameraId)
    if (latest) {
      setSnapshot(latest)
      setShowSnapshot(true)
    }
  }

  return (
    <div className="camera-panel">
      <div className="camera-header">
        <div className="camera-title">
          <Camera size={20} />
          <span>Camera Feed</span>
          {templateId && templateId !== 'N/A' && masterTemplate && (
            <span className="countdown-badge">
              {isComparingAlignment ? 'Comparing...' : `Next capture: ${countdown}s`}
            </span>
          )}
        </div>
        <div className="header-controls">
          <div
            className="match-indicator"
            style={{ backgroundColor: getMatchColor(percentMatch) }}
          >
            {percentMatch === 0 ? 'N/A' : `${Math.round(percentMatch)}% Match`}
          </div>
          <div className="snapshot-controls">
            <button
              className={`snapshot-button secondary ${gameMode ? 'active' : ''}`}
              onClick={() => setGameMode(!gameMode)}
              title="Toggle game mode with directional arrows"
            >
              <Gamepad2 size={16} />
              <span>Game Mode</span>
            </button>
            <button
              className="snapshot-button secondary"
              onClick={openSnapshot}
              disabled={(!snapshot && !templateId) || isLoadingTemplate}
            >
              <Eye size={16} />
              <span>
                {isLoadingTemplate
                  ? 'Loading...'
                  : templateId
                    ? `View Template (${templateId})`
                    : 'View Master'
                }
              </span>
            </button>
            <button
              className="snapshot-button"
              onClick={captureSnapshot}
              disabled={!isCapturing || isCapturingTemplate}
            >
              <Camera size={16} />
              <span>
                {isCapturingTemplate
                  ? (templateId ? `Saving ${templateId}...` : 'Saving Template...')
                  : 'Capture Master'
                }
              </span>
            </button>
          </div>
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
                    objectFit: 'contain'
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
                ) : !isCapturing ? (
                  <div className="camera-status">
                    <RotateCcw size={24} />
                    <span>Initializing Stream…</span>
                  </div>
                ) : null}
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

              {/* Game Mode Overlay */}
              <AlignmentGameOverlay
                instructions={instructions}
                percentMatch={percentMatch}
                isActive={gameMode && percentMatch > 0}
              />
            </div>

          </motion.div>
        </AnimatePresence>

        {/* Movement Instructions Panel */}
        <div className="instructions-sidebar">
          <div className="instructions-sidebar-header">
            <Navigation size={16} />
            <span>Movement Instructions</span>
          </div>
          <div className="instructions-sidebar-content">
            <div className="instruction-card">
              <div className="instruction-icon-small" style={{ color: '#1a73e8' }}>
                <ArrowRight size={20} />
              </div>
              <div className="instruction-info">
                <div className="instruction-name">Move Right</div>
                <div className="instruction-val">
                  {percentMatch === 0 ? 'N/A' : `${instructions.moveRight.toFixed(3)} mm`}
                </div>
              </div>
            </div>

            <div className="instruction-card">
              <div className="instruction-icon-small" style={{ color: '#1a73e8' }}>
                <ArrowUp size={20} />
              </div>
              <div className="instruction-info">
                <div className="instruction-name">Move Up</div>
                <div className="instruction-val">
                  {percentMatch === 0 ? 'N/A' : `${instructions.moveUp.toFixed(3)} mm`}
                </div>
              </div>
            </div>

            <div className="instruction-card">
              <div className="instruction-icon-small" style={{ color: '#ea8600' }}>
                <RotateCcw size={20} />
              </div>
              <div className="instruction-info">
                <div className="instruction-name">Rotate CCW</div>
                <div className="instruction-val">
                  {percentMatch === 0 ? 'N/A' : `${instructions.rotateCCW.toFixed(3)}°`}
                </div>
              </div>
            </div>

            <div className="instruction-card">
              <div className="instruction-icon-small" style={{ color: '#137333' }}>
                <Move3D size={20} />
              </div>
              <div className="instruction-info">
                <div className="instruction-name">Move Closer</div>
                <div className="instruction-val">
                  {percentMatch === 0 ? 'N/A' : `${instructions.moveCloser.toFixed(3)} mm`}
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* Display template and captured frame side by side */}
      <div className="comparison-panel">
        <div className="comparison-item">
          <div className="comparison-label">Master Template</div>
          {masterTemplate ? (
            <img src={masterTemplate} alt="Master Template" className="comparison-image" />
          ) : (
            <div className="comparison-image comparison-placeholder">
              <span>No master template captured</span>
            </div>
          )}
        </div>
        <div className="comparison-item">
          <div className="comparison-label">Captured Frame (Live)</div>
          {capturedFrame ? (
            <img src={capturedFrame} alt="Captured Frame" className="comparison-image" />
          ) : (
            <div className="comparison-image comparison-placeholder">
              <span>No frame captured yet</span>
            </div>
          )}
        </div>
      </div>

      {showSnapshot && snapshot && (
        <div className="snapshot-modal" role="dialog" aria-label="Captured master image">
          <div className="snapshot-modal__content">
            <button className="snapshot-modal__close" onClick={() => setShowSnapshot(false)} aria-label="Close master image">
              ×
            </button>
            <img src={snapshot} alt="Captured master frame" />
          </div>
        </div>
      )}
    </div>
  )
}

export default CameraPanel
