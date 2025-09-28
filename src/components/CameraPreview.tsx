import React, { useEffect, useRef, useState } from 'react'
import { baslerCameraService, CameraConfig, CameraFrame } from '../services/cameraService'

interface CameraPreviewProps {
  streamUrl?: string
  config: CameraConfig
}

const CameraPreview: React.FC<CameraPreviewProps> = ({ streamUrl, config }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [hasFeed, setHasFeed] = useState(false)

  useEffect(() => {
    if (!streamUrl) {
      setHasFeed(false)
      return
    }

    let isMounted = true
    let unsubscribe: (() => void) | null = null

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

      if (!hasFeed && isMounted) {
        setHasFeed(true)
      }
    }

    const setup = async () => {
      const success = await baslerCameraService.initializeStream(streamUrl, config)
      if (!isMounted) {
        return
      }

      if (!success) {
        setHasFeed(false)
        return
      }

      try {
        unsubscribe = await baslerCameraService.subscribe(handleFrame)
      } catch (error) {
        console.error('Failed to subscribe to camera preview:', error)
        setHasFeed(false)
      }
    }

    setup()

    return () => {
      isMounted = false
      if (unsubscribe) {
        unsubscribe()
      }
      setHasFeed(false)
    }
  }, [streamUrl, config, hasFeed])

  return (
    <div className={`preview-wrapper ${hasFeed ? 'has-feed' : ''}`}>
      <canvas ref={canvasRef} className="camera-preview-canvas" />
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
