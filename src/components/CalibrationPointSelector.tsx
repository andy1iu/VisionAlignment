import React, { useRef, useEffect, useState, useCallback } from 'react'
import { CalibrationPoint } from '../services/calibrationService'

interface CalibrationPointSelectorProps {
  imageUrl: string
  onPointsComplete: (points: CalibrationPoint[]) => void
  onCancel?: () => void
}

type InternalPoint = {
  canvasX: number
  canvasY: number
  originalX: number
  originalY: number
}

const POINT_LABELS = ['Top-Left', 'Top-Right', 'Bottom-Right', 'Bottom-Left']
const POINT_COLORS = ['#FF5733', '#33FF57', '#3357FF', '#F333FF']

const CalibrationPointSelector: React.FC<CalibrationPointSelectorProps> = ({
  imageUrl,
  onPointsComplete,
  onCancel
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null)
  const imageRef = useRef<HTMLImageElement | null>(null)

  const [points, setPoints] = useState<InternalPoint[]>([])
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const drawImageOnCanvas = useCallback((img: HTMLImageElement) => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return

    const ctx = ctxRef.current || canvas.getContext('2d')
    if (!ctx) return
    ctxRef.current = ctx

    // Fit image to container while preserving aspect ratio (same logic as region_calibration.js)
    const containerWidth = container.clientWidth
    const containerHeight = container.clientHeight
    const imgAspect = img.width / img.height
    const containerAspect = containerWidth / containerHeight

    let drawWidth: number
    let drawHeight: number

    if (imgAspect > containerAspect) {
      drawWidth = containerWidth
      drawHeight = containerWidth / imgAspect
    } else {
      drawHeight = containerHeight
      drawWidth = containerHeight * imgAspect
    }

    canvas.width = drawWidth
    canvas.height = drawHeight

    const offsetX = (canvas.width - drawWidth) / 2
    const offsetY = (canvas.height - drawHeight) / 2

    // Paint background and image
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight)

    // Store image metadata on canvas (matches region_calibration.js)
    canvas.dataset.imageX = offsetX.toString()
    canvas.dataset.imageY = offsetY.toString()
    canvas.dataset.imageWidth = drawWidth.toString()
    canvas.dataset.imageHeight = drawHeight.toString()
    canvas.dataset.originalWidth = img.width.toString()
    canvas.dataset.originalHeight = img.height.toString()
  }, [])

  const redrawPoints = useCallback((currentPoints: InternalPoint[]) => {
    const canvas = canvasRef.current
    const ctx = ctxRef.current
    const img = imageRef.current
    if (!canvas || !ctx || !img) return

    drawImageOnCanvas(img)

    currentPoints.forEach((point, index) => {
      // Draw white border
      ctx.strokeStyle = '#FFFFFF'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(point.canvasX, point.canvasY, 12, 0, 2 * Math.PI)
      ctx.stroke()

      // Draw colored point
      ctx.fillStyle = POINT_COLORS[index]
      ctx.beginPath()
      ctx.arc(point.canvasX, point.canvasY, 10, 0, 2 * Math.PI)
      ctx.fill()

      // Label
      ctx.fillStyle = '#FFFFFF'
      ctx.font = 'bold 16px Arial'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.strokeStyle = '#000000'
      ctx.lineWidth = 3
      ctx.strokeText((index + 1).toString(), point.canvasX, point.canvasY)
      ctx.fillText((index + 1).toString(), point.canvasX, point.canvasY)

      // Draw connection lines
      if (index > 0) {
        ctx.strokeStyle = POINT_COLORS[index]
        ctx.lineWidth = 3
        ctx.setLineDash([5, 5])
        ctx.beginPath()
        ctx.moveTo(currentPoints[index - 1].canvasX, currentPoints[index - 1].canvasY)
        ctx.lineTo(point.canvasX, point.canvasY)
        ctx.stroke()
        ctx.setLineDash([])
      }
    })

    if (currentPoints.length === 4) {
      ctx.strokeStyle = POINT_COLORS[3]
      ctx.lineWidth = 3
      ctx.setLineDash([5, 5])
      ctx.beginPath()
      ctx.moveTo(currentPoints[3].canvasX, currentPoints[3].canvasY)
      ctx.lineTo(currentPoints[0].canvasX, currentPoints[0].canvasY)
      ctx.stroke()
      ctx.setLineDash([])

      ctx.fillStyle = 'rgba(0, 255, 0, 0.1)'
      ctx.beginPath()
      ctx.moveTo(currentPoints[0].canvasX, currentPoints[0].canvasY)
      ctx.lineTo(currentPoints[1].canvasX, currentPoints[1].canvasY)
      ctx.lineTo(currentPoints[2].canvasX, currentPoints[2].canvasY)
      ctx.lineTo(currentPoints[3].canvasX, currentPoints[3].canvasY)
      ctx.closePath()
      ctx.fill()
    }
  }, [drawImageOnCanvas])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctxRef.current = ctx

    const img = new Image()
    img.onload = () => {
      imageRef.current = img
      setPoints([])
      setStatusMessage(null)
      drawImageOnCanvas(img)
    }
    img.src = imageUrl

    return () => {
      imageRef.current = null
    }
  }, [imageUrl, drawImageOnCanvas])

  useEffect(() => {
    if (!imageRef.current) return
    redrawPoints(points)
  }, [points, redrawPoints])

  const handleCanvasClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (points.length >= 4) return
    const canvas = canvasRef.current
    const img = imageRef.current
    if (!canvas || !img) return

    const rect = canvas.getBoundingClientRect()
    const clickX = event.clientX - rect.left
    const clickY = event.clientY - rect.top

    // Convert display coords to canvas pixels (matches region_calibration.js)
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    const canvasX = clickX * scaleX
    const canvasY = clickY * scaleY

    const imgX = parseFloat(canvas.dataset.imageX || '0')
    const imgY = parseFloat(canvas.dataset.imageY || '0')
    const imgW = parseFloat(canvas.dataset.imageWidth || String(canvas.width))
    const imgH = parseFloat(canvas.dataset.imageHeight || String(canvas.height))

    if (
      canvasX < imgX ||
      canvasX > imgX + imgW ||
      canvasY < imgY ||
      canvasY > imgY + imgH
    ) {
      setStatusMessage('Please click within the image bounds.')
      return
    }

    const originalWidth = parseFloat(canvas.dataset.originalWidth || String(img.width))
    const originalHeight = parseFloat(canvas.dataset.originalHeight || String(img.height))

    const originalX = (canvasX - imgX) / imgW * originalWidth
    const originalY = (canvasY - imgY) / imgH * originalHeight

    const newPoints: InternalPoint[] = [
      ...points,
      {
        canvasX,
        canvasY,
        originalX,
        originalY
      }
    ]

    setPoints(newPoints)
    setStatusMessage(null)

    if (newPoints.length === 4) {
      window.setTimeout(() => {
        onPointsComplete(
          newPoints.map((point): CalibrationPoint => ({
            x: point.originalX,
            y: point.originalY
          }))
        )
      }, 300)
    }
  }

  const handleReset = () => {
    setPoints([])
    setStatusMessage(null)
    if (imageRef.current) {
      drawImageOnCanvas(imageRef.current)
    }
  }

  const handleSubmit = () => {
    if (points.length !== 4) return
    onPointsComplete(
      points.map((point): CalibrationPoint => ({
        x: point.originalX,
        y: point.originalY
      }))
    )
  }

  const renderPointStatus = (index: number) => {
    if (points[index]) {
      return `(${Math.round(points[index].originalX)}, ${Math.round(points[index].originalY)})`
    }
    return 'Not selected'
  }

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div
        ref={containerRef}
        style={{
          flex: 1,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: '#000',
          position: 'relative',
          overflow: 'hidden'
        }}
      >
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          style={{
            cursor: points.length < 4 ? 'crosshair' : 'default',
            maxWidth: '100%',
            maxHeight: '100%'
          }}
        />
      </div>

      <div
        style={{
          padding: '16px',
          backgroundColor: '#1a1a1a',
          borderTop: '1px solid #333'
        }}
      >
        <div style={{ marginBottom: '12px' }}>
          <h3 style={{ margin: '0 0 8px 0', color: '#fff' }}>
            Select Calibration Points ({points.length}/4)
          </h3>
          <p style={{ margin: 0, color: '#999', fontSize: '14px' }}>
            Click the four region corners in clockwise order starting from the top-left corner.
          </p>
        </div>

        <div
          style={{
            marginBottom: '12px',
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: '6px',
            color: '#ccc',
            fontSize: '13px'
          }}
        >
          {POINT_LABELS.map((label, index) => (
            <div key={label} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span
                style={{
                  display: 'inline-block',
                  width: '12px',
                  height: '12px',
                  borderRadius: '50%',
                  backgroundColor: POINT_COLORS[index]
                }}
              />
              <span style={{ color: points.length > index ? '#fff' : '#666' }}>
                {index + 1}. {label}: {renderPointStatus(index)}
              </span>
            </div>
          ))}
        </div>

        {statusMessage && (
          <div
            style={{
              marginBottom: '12px',
              padding: '8px 12px',
              borderRadius: '4px',
              backgroundColor: '#3a0f0f',
              color: '#ffb3b3',
              fontSize: '13px'
            }}
          >
            {statusMessage}
          </div>
        )}

        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={handleReset}
            disabled={points.length === 0}
            style={{
              padding: '8px 16px',
              backgroundColor: '#444',
              color: '#fff',
              border: 'none',
              borderRadius: '4px',
              cursor: points.length === 0 ? 'not-allowed' : 'pointer',
              opacity: points.length === 0 ? 0.5 : 1
            }}
          >
            Reset Points
          </button>
          <button
            onClick={handleSubmit}
            disabled={points.length !== 4}
            style={{
              padding: '8px 16px',
              backgroundColor: points.length === 4 ? '#4CAF50' : '#444',
              color: '#fff',
              border: 'none',
              borderRadius: '4px',
              cursor: points.length === 4 ? 'pointer' : 'not-allowed',
              opacity: points.length === 4 ? 1 : 0.5,
              fontWeight: 'bold'
            }}
          >
            Calibrate ({points.length}/4)
          </button>
          {onCancel && (
            <button
              onClick={onCancel}
              style={{
                padding: '8px 16px',
                backgroundColor: '#f44336',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                marginLeft: 'auto'
              }}
            >
              Cancel
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export default CalibrationPointSelector
