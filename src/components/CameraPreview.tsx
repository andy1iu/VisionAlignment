import React, { useEffect, useRef, useState } from 'react'
import { baslerCameraService, CameraConfig, CameraFrame } from '../services/cameraService'

interface CameraPreviewProps {
  cameraId: string
  streamUrl?: string
  config: CameraConfig
  onStatusChange?: (hasFeed: boolean) => void
}

const CameraPreview: React.FC<CameraPreviewProps> = ({ cameraId, streamUrl, config, onStatusChange }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [hasFeed, setHasFeed] = useState(false)
  const feedRef = useRef(false)
  const onStatusChangeRef = useRef(onStatusChange)

  // Keep the callback ref updated
  useEffect(() => {
    onStatusChangeRef.current = onStatusChange
  }, [onStatusChange])

  useEffect(() => {
    if (!streamUrl) {
      console.log('[CameraPreview] No stream URL provided')
      setHasFeed(false)
      feedRef.current = false
      onStatusChangeRef.current?.(false)
      return
    }

    console.log('[CameraPreview] Initializing stream:', streamUrl)
    let isMounted = true
    let unsubscribe: (() => void) | null = null

    const resetState = () => {
      if (feedRef.current) {
        feedRef.current = false
        onStatusChange?.(false)
      }
      setHasFeed(false)
    }

    // Don't reset state immediately - let initialization complete first
    // resetState() was causing the status to show "Disconnected" before initialization

    const handleFrame = (frame: CameraFrame) => {
      const canvas = canvasRef.current
      if (!canvas) {
        console.warn('[CameraPreview] Canvas ref is null')
        return
      }

      const ctx = canvas.getContext('2d')
      if (!ctx) {
        console.warn('[CameraPreview] Failed to get 2d context')
        return
      }

      console.log('[CameraPreview] Drawing frame to canvas:', frame.width, 'x', frame.height);
      canvas.width = frame.width
      canvas.height = frame.height
      ctx.putImageData(frame.data, 0, 0)
      console.log('[CameraPreview] Frame drawn, canvas size:', canvas.width, 'x', canvas.height);

      if (!feedRef.current && isMounted) {
        console.log('[CameraPreview] First frame received! Setting hasFeed=true')
        feedRef.current = true
        setHasFeed(true)
        onStatusChangeRef.current?.(true)
      }
    }

    const setup = async () => {
      console.log('[CameraPreview] Starting setup for:', streamUrl)
      const success = await baslerCameraService.initializeStream(cameraId, streamUrl, config)
      console.log('[CameraPreview] Initialize result:', success)

      if (!isMounted) {
        console.log('[CameraPreview] Component unmounted during setup')
        return
      }

      if (!success) {
        console.error('[CameraPreview] Failed to initialize stream')
        resetState()
        return
      }

      try {
        console.log('[CameraPreview] Subscribing to camera frames...')
        unsubscribe = await baslerCameraService.subscribe(cameraId, handleFrame)
        console.log('[CameraPreview] Successfully subscribed to camera stream')
      } catch (error) {
        console.error('[CameraPreview] Failed to subscribe:', error)
        resetState()
      }
    }

    setup()

    return () => {
      console.log('[CameraPreview] Cleanup for:', streamUrl)
      isMounted = false
      if (unsubscribe) {
        unsubscribe()
      }
      // Don't reset state on cleanup - the camera service keeps running
      // and other components may still be using it
      // resetState()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraId, streamUrl, config.width, config.height, config.fps])

  return (
    <div className={`preview-wrapper ${hasFeed ? 'has-feed' : ''}`}>
      <canvas ref={canvasRef} className="camera-preview-canvas" />
      {hasFeed && (
        <div className="live-indicator">
          <div className="pulse-dot" />
          <span>LIVE</span>
        </div>
      )}
      {!hasFeed && (
        <div className="preview-placeholder">
          <div className="placeholder-icon">📷</div>
          <span>No Feed</span>
        </div>
      )}
    </div>
  )
}

export default CameraPreview
