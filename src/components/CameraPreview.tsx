import React, { useEffect, useRef, useState } from 'react'
import { baslerCameraService, CameraConfig, CameraFrame } from '../services/cameraService'

interface CameraPreviewProps {
  streamUrl?: string
  config: CameraConfig
  onStatusChange?: (hasFeed: boolean) => void
}

const CameraPreview: React.FC<CameraPreviewProps> = ({ streamUrl, config, onStatusChange }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [hasFeed, setHasFeed] = useState(false)
  const feedRef = useRef(false)

  useEffect(() => {
    if (!streamUrl) {
      setHasFeed(false)
      feedRef.current = false
      onStatusChange?.(false)
      return
    }

    let isMounted = true
    let unsubscribe: (() => void) | null = null

    const resetState = () => {
      if (feedRef.current) {
        feedRef.current = false
        onStatusChange?.(false)
      }
      setHasFeed(false)
    }

    resetState()

    const handleFrame = (frame: CameraFrame) => {
      const canvas = canvasRef.current
      if (!canvas) {
        return
      }

      const ctx = canvas.getContext('2d')
      if (!ctx) {
        return
      }

      canvas.width = frame.width
      canvas.height = frame.height
      ctx.putImageData(frame.data, 0, 0)

      if (!feedRef.current && isMounted) {
        feedRef.current = true
        setHasFeed(true)
        onStatusChange?.(true)
      }
    }

    const setup = async () => {
      const success = await baslerCameraService.initializeStream(streamUrl, config)
      if (!isMounted) {
        return
      }

      if (!success) {
        resetState()
        return
      }

      try {
        unsubscribe = await baslerCameraService.subscribe(handleFrame)
      } catch (error) {
        console.error('Failed to subscribe to camera preview:', error)
        resetState()
      }
    }

    setup()

    return () => {
      isMounted = false
      if (unsubscribe) {
        unsubscribe()
      }
      resetState()
    }
  }, [streamUrl, config, onStatusChange])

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
