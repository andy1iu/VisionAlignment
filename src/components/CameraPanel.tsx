import React, { useEffect, useRef, useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Camera, RotateCcw, ArrowRight, ArrowUp, Move3D, Navigation, Gamepad2, Target, Sun, Percent, Hash } from 'lucide-react'
import { baslerCameraService, CameraConfig, CameraFrame } from '../services/cameraService'
import { alignmentService } from '../services/alignmentService'
import { calibrationService, RegionAlignmentResult } from '../services/calibrationService'
import { timerService } from '../services/timerService'
import { cameraStateService } from '../services/cameraStateService'
import AlignmentGameOverlay from './AlignmentGameOverlay'
import './CameraPanel.css'

const CALIBRATION_LABELS = ['Top-Left', 'Top-Right', 'Bottom-Right', 'Bottom-Left']
const CALIBRATION_COLORS = ['#FF5733', '#33FF57', '#3357FF', '#F333FF']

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
  const [cameraSettings] = useState<CameraConfig>({
    width: 720,  // Request 720 width (will become height after 90° CW rotation)
    height: 540,  // Request 540 height (will become width after 90° CW rotation)
    fps: 30
  })
  const [countdown, setCountdown] = useState<number>(30)
  const [isComparingAlignment, setIsComparingAlignment] = useState(false)
  const [calibrationMode, setCalibrationMode] = useState(false)

  // Load initial state from shared service
  const [gameMode, setGameMode] = useState(() => cameraStateService.getGameMode(cameraId))
  const [isCalibrated, setIsCalibrated] = useState(() => cameraStateService.isCalibrated(cameraId))
  type CanvasCalibrationPoint = {
    canvasX: number
    canvasY: number
    originalX: number
    originalY: number
  }

  const [calibrationPoints, setCalibrationPoints] = useState<CanvasCalibrationPoint[]>([])
  const [regionAlignmentData, setRegionAlignmentData] = useState<RegionAlignmentResult | null>(null)
  const [latestFrameBase64, setLatestFrameBase64] = useState<string | null>(null)
  const [metricDisplayMode, setMetricDisplayMode] = useState<'percent' | 'absolute'>('percent')

  // Define helper functions first
  const formatNumber = useCallback((value: unknown, digits = 3) => {
    return typeof value === 'number' && Number.isFinite(value)
      ? value.toFixed(digits)
      : null
  }, [])

  const formatInstructionValue = useCallback((value: unknown, unit: string) => {
    const formatted = formatNumber(value)
    return formatted ? `${formatted} ${unit}` : 'N/A'
  }, [formatNumber])

  const formatLightingMetric = useCallback((
    percentChange: number | undefined,
    currentValue: number | undefined,
    masterValue: number | undefined,
    thresholdGood: number,
    thresholdWarning: number,
    unit: string = ''
  ) => {
    if (typeof percentChange !== 'number' || typeof currentValue !== 'number') {
      return {
        percentDisplay: 'N/A',
        absoluteDisplay: 'N/A',
        masterDisplay: 'N/A',
        currentDisplay: 'N/A',
        color: '#5f6368',
        arrow: ''
      }
    }

    const absChange = Math.abs(percentChange)
    const color = absChange < thresholdGood ? '#137333' : absChange < thresholdWarning ? '#ea8600' : '#d93025'
    const arrow = percentChange > 0 ? '↑' : percentChange < 0 ? '↓' : ''
    
    // Calculate absolute deviation
    const absoluteDeviation = masterValue !== undefined ? currentValue - masterValue : 0
    const absoluteDisplay = absoluteDeviation >= 0 
      ? `+${absoluteDeviation.toFixed(2)}${unit}` 
      : `${absoluteDeviation.toFixed(2)}${unit}`

    return {
      percentDisplay: `${percentChange > 0 ? '+' : ''}${percentChange.toFixed(1)}%`,
      absoluteDisplay,
      masterDisplay: masterValue !== undefined ? `${masterValue.toFixed(2)}${unit}` : 'N/A',
      currentDisplay: `${currentValue.toFixed(2)}${unit}`,
      color,
      arrow
    }
  }, [])

  // Now extract data using the helper functions
  const instructionSource = regionAlignmentData?.instructions ?? instructions
  const matchPercent = regionAlignmentData?.percent_match ?? percentMatch
  const regionStatus = regionAlignmentData?.lighting_offset?.region_status
  const offsetX = regionAlignmentData?.position_offset?.x
  const offsetY = regionAlignmentData?.position_offset?.y
  const rotationOffset = regionAlignmentData?.rotation_offset

  // Extract lighting metrics
  const lightingOffset = regionAlignmentData?.lighting_offset
  const brightnessMetric = formatLightingMetric(
    lightingOffset?.brightness,
    lightingOffset?.brightness_current,
    lightingOffset?.brightness_master,
    5,
    15,
    ' px' // Brightness is 0-255 (pixel intensity)
  )
  const contrastMetric = formatLightingMetric(
    lightingOffset?.contrast,
    lightingOffset?.contrast_current,
    lightingOffset?.contrast_master,
    5,
    15,
    ' px' // Contrast is std dev (pixel units)
  )
  const focusMetric = formatLightingMetric(
    lightingOffset?.focus,
    lightingOffset?.focus_current,
    lightingOffset?.focus_master,
    10,
    25,
    '' // Focus is Laplacian variance (unitless)
  )
  const sharpnessMetric = formatLightingMetric(
    lightingOffset?.sharpness,
    lightingOffset?.sharpness_current,
    lightingOffset?.sharpness_master,
    10,
    25,
    '' // Sharpness is gradient magnitude (unitless)
  )
  const saturationMetric = formatLightingMetric(
    lightingOffset?.saturation,
    lightingOffset?.saturation_current,
    lightingOffset?.saturation_master,
    5,
    15,
    ' bits' // Saturation is entropy (bits)
  )
  const clippingMetric = formatLightingMetric(
    lightingOffset?.clipping,
    lightingOffset?.clipping_current,
    lightingOffset?.clipping_master,
    2,
    5,
    ' ratio' // Clipping is ratio (0-1)
  )

  const getMatchColor = (percent: number | null | undefined) => {
    if (typeof percent !== 'number' || !Number.isFinite(percent)) return '#5f6368'
    if (percent === 0) return '#5f6368' // N/A state
    if (percent >= 90) return '#137333'
    if (percent >= 70) return '#ea8600'
    return '#d93025'
  }

  const normalizeFrameData = useCallback((value: string) => {
    if (!value) {
      return value
    }
    return value.startsWith('data:') ? value : `data:image/jpeg;base64,${value}`
  }, [])

  const renderCalibrationOverlay = useCallback((ctx: CanvasRenderingContext2D, points: CanvasCalibrationPoint[] = calibrationPoints) => {
    if (!canvasRef.current) {
      return
    }

    const canvas = canvasRef.current
    const imgX = parseFloat(canvas.dataset.imageX || '0')
    const imgY = parseFloat(canvas.dataset.imageY || '0')
    const imgW = parseFloat(canvas.dataset.imageWidth || '0')
    const imgH = parseFloat(canvas.dataset.imageHeight || '0')
    const originalWidth = parseFloat(canvas.dataset.originalWidth || '0')
    const originalHeight = parseFloat(canvas.dataset.originalHeight || '0')

    ctx.save()

    if (!points.length || !imgW || !imgH || !originalWidth || !originalHeight) {
      ctx.restore()
      return
    }

    if (!calibrationMode) {
      ctx.restore()
      return
    }
    points.forEach((point, index) => {
      const drawX = imgX + (point.originalX / originalWidth) * imgW
      const drawY = imgY + (point.originalY / originalHeight) * imgH

      ctx.beginPath()
      ctx.arc(drawX, drawY, 10, 0, 2 * Math.PI)
      ctx.fillStyle = CALIBRATION_COLORS[index]
      ctx.fill()
      ctx.strokeStyle = '#FFFFFF'
      ctx.lineWidth = 3
      ctx.stroke()

      ctx.fillStyle = '#FFFFFF'
      ctx.font = 'bold 16px sans-serif'
      ctx.strokeStyle = '#000000'
      ctx.lineWidth = 4
      ctx.strokeText(CALIBRATION_LABELS[index], drawX + 15, drawY - 15)
      ctx.fillText(CALIBRATION_LABELS[index], drawX + 15, drawY - 15)
    })

    if (points.length >= 2) {
      ctx.beginPath()
      const first = points[0]
      const firstX = imgX + (first.originalX / originalWidth) * imgW
      const firstY = imgY + (first.originalY / originalHeight) * imgH
      ctx.moveTo(firstX, firstY)
      for (let i = 1; i < points.length; i++) {
        const point = points[i]
        const drawX = imgX + (point.originalX / originalWidth) * imgW
        const drawY = imgY + (point.originalY / originalHeight) * imgH
        ctx.lineTo(drawX, drawY)
      }
      if (points.length === 4) {
        ctx.closePath()
      }
      ctx.strokeStyle = '#FFD700'
      ctx.lineWidth = 3
      ctx.setLineDash([8, 8])
      ctx.stroke()
      ctx.setLineDash([])
    }
    ctx.restore()
  }, [calibrationPoints, calibrationMode])

  const drawFrameFromBase64 = useCallback((frameBase64: string, points: CanvasCalibrationPoint[] = calibrationPoints) => {
    if (!canvasRef.current) {
      return
    }
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      return
    }

    const img = new Image()
    img.onload = () => {
      const container = canvas.parentElement
      const displayWidth = container?.clientWidth ?? img.width
      const displayHeight = container?.clientHeight ?? img.height

      canvas.width = displayWidth
      canvas.height = displayHeight
      canvas.style.width = `${displayWidth}px`
      canvas.style.height = `${displayHeight}px`

      if (typeof (ctx as any).resetTransform === 'function') {
        ; (ctx as any).resetTransform()
      } else {
        ctx.setTransform(1, 0, 0, 1, 0, 0)
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height)

      const imgAspect = img.width / img.height
      const containerAspect = displayWidth / displayHeight
      let drawWidth = displayWidth
      let drawHeight = displayHeight

      if (imgAspect > containerAspect) {
        drawWidth = displayWidth
        drawHeight = drawWidth / imgAspect
      } else {
        drawHeight = displayHeight
        drawWidth = drawHeight * imgAspect
      }

      const offsetX = (displayWidth - drawWidth) / 2
      const offsetY = (displayHeight - drawHeight) / 2

      ctx.fillStyle = '#000000'
      ctx.fillRect(0, 0, displayWidth, displayHeight)
      ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight)

      canvas.dataset.imageX = String(offsetX)
      canvas.dataset.imageY = String(offsetY)
      canvas.dataset.imageWidth = String(drawWidth)
      canvas.dataset.imageHeight = String(drawHeight)
      canvas.dataset.originalWidth = String(img.width)
      canvas.dataset.originalHeight = String(img.height)

      renderCalibrationOverlay(ctx, points)
    }
    img.src = frameBase64
  }, [calibrationPoints, renderCalibrationOverlay])

  // Define handleFrameCapture BEFORE using it in the useEffect
  const handleFrameCapture = useCallback((frame: CameraFrame) => {
    if (canvasRef.current && isLiveView) {
      const liveFrame = baslerCameraService.getLatestLiveFrame(cameraId)
      if (liveFrame) {
        const normalized = normalizeFrameData(liveFrame)
        setLatestFrameBase64(normalized)
        drawFrameFromBase64(normalized)
      } else {
        const offscreen = document.createElement('canvas')
        offscreen.width = frame.width
        offscreen.height = frame.height
        const offCtx = offscreen.getContext('2d')
        if (offCtx) {
          offCtx.putImageData(frame.data, 0, 0)
          const dataUrl = offscreen.toDataURL('image/jpeg')
          setLatestFrameBase64(dataUrl)
          drawFrameFromBase64(dataUrl)
        }
      }
    }
  }, [isLiveView, cameraId, normalizeFrameData, drawFrameFromBase64])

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
      // NOTE: Do NOT unsubscribe or disconnect camera here!
      // Camera connections should persist across navigation.
      // Only clean up local component state.
      setIsCapturing(false)
      isCapturingRef.current = false
    }
  }, [cameraId, streamUrl, handleFrameCapture, cameraSettings])

  // Stop the auto-compare timer
  const stopAutoCompareTimer = useCallback(() => {
    if (templateId && templateId !== 'N/A') {
      timerService.stopTimer(cameraId, templateId)
    }
  }, [cameraId, templateId])

  // Auto-capture and compare frame every 30 seconds
  const captureAndCompareFrame = useCallback(async () => {
    // Use ref instead of state to get current value
    if (!isCapturingRef.current || !templateId || templateId === 'N/A') {
      console.log(`[CameraPanel] Skipping capture: capturing=${isCapturingRef.current}, templateId=${templateId}`)
      return
    }

    try {
      setIsComparingAlignment(true)

      // Capture current frame
      const fallbackDataUrl = canvasRef.current ? canvasRef.current.toDataURL('image/png') : null
      const frameBase64 = normalizeFrameData(latestFrameBase64 ?? fallbackDataUrl ?? '')
      if (!frameBase64) {
        console.warn('[CameraPanel] No frame available for capture comparison')
        return
      }

      baslerCameraService.setLatestCapturedFrame(cameraId, frameBase64)

      // Compare with template using backend - PASS THE CAMERA ID
      console.log(`Comparing frame with template ${templateId} on camera ${cameraId}`)
      const result = await alignmentService.detectAlignment(templateId, 'region_calibration', cameraId)

      if (result.success) {
        const instructions = result.instructions || {}
        console.log(`✅ Alignment result: ${result.percent_match.toFixed(2)}% match`)
        console.log('📊 Instructions:', instructions)
        console.log(`   Move Right: ${instructions.moveRight ?? 'N/A'}`)
        console.log(`   Move Up: ${instructions.moveUp ?? 'N/A'}`)
        console.log(`   Rotate CCW: ${instructions.rotateCCW ?? 'N/A'}`)
        console.log(`   Move Closer: ${instructions.moveCloser ?? 'N/A'}`)

        // Trigger callback to update parent component with alignment result
        if (alignmentService.onAlignmentResult) {
          const templateId = alignmentService.getCurrentTemplateId() || 'unknown'
          alignmentService.onAlignmentResult(result, templateId)
        }
      } else {
        console.warn('❌ Alignment comparison failed:', result.error)
      }
    } catch (error) {
      console.error('Failed to capture and compare frame:', error)
    } finally {
      setIsComparingAlignment(false)
    }
  }, [cameraId, templateId, latestFrameBase64, normalizeFrameData])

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

  // Restart auto-compare when template changes
  useEffect(() => {
    if (templateId && templateId !== 'N/A') {
      startAutoCompareTimer(true)
    } else {
      stopAutoCompareTimer()
    }
  }, [templateId, startAutoCompareTimer, stopAutoCompareTimer])

  // Subscribe to state changes from other views
  useEffect(() => {
    const unsubscribe = cameraStateService.subscribe((changedCameraId, state) => {
      if (changedCameraId === cameraId) {
        console.log(`[CameraPanel] State updated from external source for ${cameraId}:`, state)
        setGameMode(state.gameMode)
        setIsCalibrated(state.isCalibrated)
      }
    })

    return unsubscribe
  }, [cameraId])

  // Check calibration status on mount
  useEffect(() => {
    const checkCalibrationStatus = async () => {
      if (templateId && templateId !== 'N/A') {
        try {
          const status = await calibrationService.getStatus(templateId)
          const calibrated = status.has_template
          setIsCalibrated(calibrated)
          // Sync to shared state
          cameraStateService.setCalibrated(cameraId, calibrated, templateId)
        } catch (error) {
          console.error('Failed to check calibration status:', error)
        }
      }
    }
    checkCalibrationStatus()
  }, [templateId, cameraId])

  // Start region alignment detection if calibrated
  useEffect(() => {
    let intervalId: number | null = null

    if (isCalibrated && templateId && templateId !== 'N/A' && !calibrationMode) {
      const runDetection = async () => {
        try {
          const frameBase64 =
            baslerCameraService.getLatestLiveFrame(cameraId) ??
            (await baslerCameraService.captureFrameBase64(cameraId))

          if (!frameBase64) {
            return
          }

          const result = await calibrationService.detectAlignment(templateId, cameraId, frameBase64)
          setRegionAlignmentData(result)
        } catch (error) {
          console.error('Region alignment detection error:', error)
        }
      }

      runDetection()
      intervalId = window.setInterval(runDetection, 1000)
    }

    return () => {
      if (intervalId) {
        clearInterval(intervalId)
      }
    }
  }, [isCalibrated, templateId, cameraId, calibrationMode])

  const startCalibration = async () => {
    // Don't need to capture a frame - just enable calibration mode on live feed
    console.log('[CALIBRATION] Starting calibration mode')
    setCalibrationMode(true)
    setCalibrationPoints([])
  }

  const handleCanvasClick = async (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!calibrationMode) {
      return
    }

    if (calibrationPoints.length >= 4) {
      return
    }

    if (!canvasRef.current) {
      return
    }

    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()

    // Get click position - EXACTLY like region_calibration.js lines 128-136
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top

    // Scale to canvas coordinates
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    const canvasX = x * scaleX
    const canvasY = y * scaleY

    console.log(`[CALIBRATION] Click: display(${x.toFixed(1)}, ${y.toFixed(1)}) -> canvas(${canvasX.toFixed(1)}, ${canvasY.toFixed(1)})`)

    const imgX = parseFloat(canvas.dataset.imageX || '0')
    const imgY = parseFloat(canvas.dataset.imageY || '0')
    const imgW = parseFloat(canvas.dataset.imageWidth || String(canvas.width))
    const imgH = parseFloat(canvas.dataset.imageHeight || String(canvas.height))
    const originalWidth = parseFloat(canvas.dataset.originalWidth || String(canvas.width))
    const originalHeight = parseFloat(canvas.dataset.originalHeight || String(canvas.height))

    if (
      canvasX < imgX ||
      canvasX > imgX + imgW ||
      canvasY < imgY ||
      canvasY > imgY + imgH
    ) {
      console.log('[CALIBRATION] Click outside image bounds')
      return
    }

    const originalX = imgW > 0 ? ((canvasX - imgX) / imgW) * originalWidth : canvasX
    const originalY = imgH > 0 ? ((canvasY - imgY) / imgH) * originalHeight : canvasY

    // Store point
    const newPoints = [...calibrationPoints, { canvasX, canvasY, originalX, originalY }]
    setCalibrationPoints(newPoints)

    if (latestFrameBase64) {
      drawFrameFromBase64(normalizeFrameData(latestFrameBase64), newPoints)
    }

    console.log(`[CALIBRATION] Point ${newPoints.length}/4 added`)

    // If we have all 4 points, submit calibration
    if (newPoints.length === 4) {
      try {
        // Prefer the latest raw frame from the camera (without overlays)
        const imageBase64 = normalizeFrameData(
          latestFrameBase64 ?? canvas.toDataURL('image/jpeg')
        )

        if (!imageBase64) {
          console.warn('[CALIBRATION] No image data available for calibration')
          return
        }

        const calibrationPayload = newPoints.map(point => ({
          x: point.originalX,
          y: point.originalY
        }))

        console.log('========================================')
        console.log('[CALIBRATION] Submitting to backend:')
        console.log('[CALIBRATION] Image size:', canvas.width, 'x', canvas.height)
        console.log('[CALIBRATION] Image base64 length:', imageBase64.length)
        console.log('[CALIBRATION] Points (original coords):', calibrationPayload)
        console.log('========================================')

        const result = await calibrationService.calibrate(
          templateId || 'default_template',
          calibrationPayload,
          cameraId,
          imageBase64
        )

        console.log('[CALIBRATION] ✓ Success!', result)

        if (result.template_id && onTemplateCaptured) {
          onTemplateCaptured(result.template_id)
        }

        setIsCalibrated(true)
        setCalibrationMode(false)
        setCalibrationPoints([])

        // Sync to shared state service
        cameraStateService.setCalibrated(cameraId, true, result.template_id)

        if (latestFrameBase64) {
          drawFrameFromBase64(normalizeFrameData(latestFrameBase64), [])
        }

        // Refresh status
        await calibrationService.getStatus(templateId || 'default_template')

        console.log('[CALIBRATION] ✓ Calibration completed successfully!')
      } catch (error) {
        console.error('[CALIBRATION] ✗ Failed:', error)
        setCalibrationPoints([])

        if (latestFrameBase64) {
          drawFrameFromBase64(normalizeFrameData(latestFrameBase64), [])
        }
      }
    }
  }

  const cancelCalibration = () => {
    setCalibrationMode(false)
    setCalibrationPoints([])

    if (latestFrameBase64) {
      drawFrameFromBase64(normalizeFrameData(latestFrameBase64), [])
    }
  }


  const resetCalibration = async () => {
    try {
      await calibrationService.resetCalibration(templateId || 'default_template')
      setIsCalibrated(false)
      setRegionAlignmentData(null)

      // Sync to shared state service
      cameraStateService.setCalibrated(cameraId, false)

      console.log('[CALIBRATION] ✓ Calibration reset successfully')
    } catch (error) {
      console.error('[CALIBRATION] ✗ Failed to reset calibration:', error)
    }
  }

  const matchPercentFormatted = formatNumber(matchPercent, 1)
  const offsetDisplay = formatNumber(offsetX, 1) && formatNumber(offsetY, 1)
    ? `${formatNumber(offsetX, 1)}, ${formatNumber(offsetY, 1)}`
    : null
  const rotationDisplay = formatNumber(rotationOffset, 2)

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
            style={{ backgroundColor: getMatchColor(matchPercent) }}
          >
            {matchPercentFormatted ? `${matchPercentFormatted}% Match` : 'N/A'}
          </div>
          <div className="snapshot-controls">
            <button
              className={`snapshot-button ${isCalibrated ? 'success' : 'secondary'}`}
              onClick={isCalibrated ? resetCalibration : startCalibration}
              disabled={!isCapturing}
              title={isCalibrated ? 'Reset Region Calibration' : 'Start Region Calibration'}
            >
              <Target size={16} />
              <span>
                {isCalibrated ? 'Reset Calibration' : 'Calibrate Region'}
              </span>
            </button>
            <button
              className={`snapshot-button secondary ${gameMode ? 'active' : ''}`}
              onClick={() => {
                const newMode = !gameMode
                setGameMode(newMode)
                cameraStateService.setGameMode(cameraId, newMode)
              }}
              title="Toggle game mode with directional arrows"
            >
              <Gamepad2 size={16} />
              <span>Game Mode</span>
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
                  onClick={handleCanvasClick}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'contain',
                    cursor: calibrationMode ? 'crosshair' : 'default'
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

              <div className="feed-overlay" style={{
                pointerEvents: calibrationMode ? 'none' : 'auto'
              }}>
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
                instructions={instructionSource}
                percentMatch={matchPercent}
                isActive={gameMode && matchPercent > 0}
              />

              {/* Calibration Mode Instruction Overlay - Bottom Left Corner */}
              {calibrationMode && (
                <div style={{
                  position: 'absolute',
                  bottom: '16px',
                  left: '16px',
                  backgroundColor: 'rgba(0, 0, 0, 0.9)',
                  padding: '16px',
                  borderRadius: '8px',
                  color: '#fff',
                  pointerEvents: 'none',
                  maxWidth: '400px',
                  zIndex: 200,
                  border: '2px solid #FFD700'
                }}>
                  <h3 style={{ margin: '0 0 12px 0', fontSize: '16px', color: '#FFD700' }}>
                    📍 Select Calibration Points ({calibrationPoints.length}/4)
                  </h3>
                  <div style={{ fontSize: '12px', marginBottom: '12px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    {['Top-Left', 'Top-Right', 'Bottom-Right', 'Bottom-Left'].map((label, i) => {
                      const colors = ['#FF5733', '#33FF57', '#3357FF', '#F333FF']
                      const isSelected = i < calibrationPoints.length
                      return (
                        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <div style={{
                            width: '12px',
                            height: '12px',
                            borderRadius: '50%',
                            backgroundColor: colors[i],
                            opacity: isSelected ? 1 : 0.3,
                            border: '2px solid #fff'
                          }} />
                          <span style={{ color: isSelected ? '#fff' : '#666', fontSize: '11px' }}>
                            {i + 1}. {label}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                  <button
                    onClick={cancelCalibration}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      backgroundColor: '#f44336',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      pointerEvents: 'auto',
                      fontSize: '12px',
                      fontWeight: 'bold'
                    }}
                  >
                    Cancel Calibration
                  </button>
                </div>
              )}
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
              <div className="instruction-info" style={{ gap: '4px' }}>
                <div className="instruction-name">Alignment Match</div>
                <div className="instruction-val">
                  {matchPercentFormatted ? `${matchPercentFormatted}%` : 'N/A'}
                </div>
                {regionStatus && (
                  <div style={{ fontSize: '11px', color: regionStatus === 'INSIDE' ? '#4CAF50' : '#f44336', fontWeight: 'bold' }}>
                    Status: {regionStatus}
                  </div>
                )}
                {regionAlignmentData && (
                  <div style={{ fontSize: '11px', color: '#888' }}>
                    {offsetDisplay ? `Offset: ${offsetDisplay}` : 'Offset: N/A'}<br />
                    {rotationDisplay ? `Rotation: ${rotationDisplay}°` : 'Rotation: N/A'}
                  </div>
                )}
              </div>
            </div>

            <div className="instruction-card">
              <div className="instruction-icon-small" style={{ color: '#1a73e8' }}>
                <ArrowRight size={20} />
              </div>
              <div className="instruction-info">
                <div className="instruction-name">Move Right</div>
                <div className="instruction-val">
                  {formatInstructionValue(instructionSource.moveRight, 'mm')}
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
                  {formatInstructionValue(instructionSource.moveUp, 'mm')}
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
                  {formatInstructionValue(instructionSource.rotateCCW, '°')}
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
                  {formatInstructionValue(instructionSource.moveCloser, 'mm')}
                </div>
              </div>
            </div>

            {/* Lighting Section */}
            {lightingOffset && (
              <div style={{
                marginTop: '12px',
                width: '100%',
                borderTop: '2px solid rgba(95, 99, 104, 0.15)',
                paddingTop: '8px'
              }}>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '8px',
                  paddingLeft: '8px',
                  paddingRight: '8px'
                }}>
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}>
                    <Sun size={16} style={{ color: '#f9ab00' }} />
                    <span style={{
                      fontSize: '12px',
                      fontWeight: 700,
                      color: '#6A7FDB',
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px'
                    }}>
                      Image Quality Metrics
                    </span>
                  </div>
                  
                  {/* Toggle Switch */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                  }}>
                    <span style={{
                      fontSize: '9px',
                      color: metricDisplayMode === 'percent' ? '#6A7FDB' : '#666',
                      fontWeight: metricDisplayMode === 'percent' ? 700 : 500,
                      transition: 'all 0.2s ease',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '3px'
                    }}>
                      <Percent size={10} />
                      %
                    </span>
                    
                    <div
                      onClick={() => setMetricDisplayMode(prev => prev === 'percent' ? 'absolute' : 'percent')}
                      style={{
                        position: 'relative',
                        width: '36px',
                        height: '18px',
                        backgroundColor: metricDisplayMode === 'absolute' ? '#6A7FDB' : 'rgba(106, 127, 219, 0.3)',
                        borderRadius: '9px',
                        cursor: 'pointer',
                        transition: 'background-color 0.3s ease',
                        border: '1px solid rgba(106, 127, 219, 0.5)'
                      }}
                    >
                      <div style={{
                        position: 'absolute',
                        top: '2px',
                        left: metricDisplayMode === 'absolute' ? '18px' : '2px',
                        width: '12px',
                        height: '12px',
                        backgroundColor: '#fff',
                        borderRadius: '50%',
                        transition: 'left 0.3s ease',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.3)'
                      }} />
                    </div>
                    
                    <span style={{
                      fontSize: '9px',
                      color: metricDisplayMode === 'absolute' ? '#6A7FDB' : '#666',
                      fontWeight: metricDisplayMode === 'absolute' ? 700 : 500,
                      transition: 'all 0.2s ease',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '3px'
                    }}>
                      <Hash size={10} />
                      Δ
                    </span>
                  </div>
                </div>

                <div style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  padding: '0 8px',
                  fontSize: '11px'
                }}>
                  {/* Brightness */}
                  <div style={{
                    borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
                    paddingBottom: '8px'
                  }}>
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '4px'
                    }}>
                      <span style={{ fontSize: '11px', color: '#999' }}>Brightness</span>
                      <span style={{
                        fontSize: '14px',
                        fontWeight: 700,
                        color: brightnessMetric.color
                      }}>
                        {metricDisplayMode === 'percent' ? brightnessMetric.percentDisplay : brightnessMetric.absoluteDisplay}
                      </span>
                    </div>
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '9px',
                      color: '#666'
                    }}>
                      <span>Master: {brightnessMetric.masterDisplay}</span>
                      <span>Current: {brightnessMetric.currentDisplay}</span>
                    </div>
                  </div>

                  {/* Contrast */}
                  <div style={{
                    borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
                    paddingBottom: '8px'
                  }}>
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '4px'
                    }}>
                      <span style={{ fontSize: '11px', color: '#999' }}>Contrast</span>
                      <span style={{
                        fontSize: '14px',
                        fontWeight: 700,
                        color: contrastMetric.color
                      }}>
                        {metricDisplayMode === 'percent' ? contrastMetric.percentDisplay : contrastMetric.absoluteDisplay}
                      </span>
                    </div>
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '9px',
                      color: '#666'
                    }}>
                      <span>Master: {contrastMetric.masterDisplay}</span>
                      <span>Current: {contrastMetric.currentDisplay}</span>
                    </div>
                  </div>

                  {/* Clipping */}
                  <div style={{
                    borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
                    paddingBottom: '8px'
                  }}>
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '4px'
                    }}>
                      <span style={{ fontSize: '11px', color: '#999' }}>Clipping</span>
                      <span style={{
                        fontSize: '14px',
                        fontWeight: 700,
                        color: clippingMetric.color
                      }}>
                        {metricDisplayMode === 'percent' ? clippingMetric.percentDisplay : clippingMetric.absoluteDisplay}
                      </span>
                    </div>
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '9px',
                      color: '#666'
                    }}>
                      <span>Master: {clippingMetric.masterDisplay}</span>
                      <span>Current: {clippingMetric.currentDisplay}</span>
                    </div>
                  </div>

                  {/* Saturation */}
                  <div style={{
                    borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
                    paddingBottom: '8px'
                  }}>
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '4px'
                    }}>
                      <span style={{ fontSize: '11px', color: '#999' }}>Saturation</span>
                      <span style={{
                        fontSize: '14px',
                        fontWeight: 700,
                        color: saturationMetric.color
                      }}>
                        {metricDisplayMode === 'percent' ? saturationMetric.percentDisplay : saturationMetric.absoluteDisplay}
                      </span>
                    </div>
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '9px',
                      color: '#666'
                    }}>
                      <span>Master: {saturationMetric.masterDisplay}</span>
                      <span>Current: {saturationMetric.currentDisplay}</span>
                    </div>
                  </div>

                  {/* Focus */}
                  <div style={{
                    borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
                    paddingBottom: '8px'
                  }}>
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '4px'
                    }}>
                      <span style={{ fontSize: '11px', color: '#999' }}>Focus</span>
                      <span style={{
                        fontSize: '14px',
                        fontWeight: 700,
                        color: focusMetric.color
                      }}>
                        {metricDisplayMode === 'percent' ? focusMetric.percentDisplay : focusMetric.absoluteDisplay}
                      </span>
                    </div>
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '9px',
                      color: '#666'
                    }}>
                      <span>Master: {focusMetric.masterDisplay}</span>
                      <span>Current: {focusMetric.currentDisplay}</span>
                    </div>
                  </div>

                  {/* Sharpness */}
                  <div style={{
                    paddingBottom: '8px'
                  }}>
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '4px'
                    }}>
                      <span style={{ fontSize: '11px', color: '#999' }}>Sharpness</span>
                      <span style={{
                        fontSize: '14px',
                        fontWeight: 700,
                        color: sharpnessMetric.color
                      }}>
                        {metricDisplayMode === 'percent' ? sharpnessMetric.percentDisplay : sharpnessMetric.absoluteDisplay}
                      </span>
                    </div>
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '9px',
                      color: '#666'
                    }}>
                      <span>Master: {sharpnessMetric.masterDisplay}</span>
                      <span>Current: {sharpnessMetric.currentDisplay}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

          </div>
        </div>
      </div>

    </div>
  )
}

export default CameraPanel
