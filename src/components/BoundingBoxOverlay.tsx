import React from 'react'
import { BoundingBox } from '../services/alignmentService'
import './BoundingBoxOverlay.css'

interface BoundingBoxOverlayProps {
  templateBBox?: BoundingBox | null
  detectedBBox?: BoundingBox | null
  imageWidth: number
  imageHeight: number
}

const BoundingBoxOverlay: React.FC<BoundingBoxOverlayProps> = ({
  templateBBox,
  detectedBBox,
  imageWidth,
  imageHeight
}) => {
  if (!templateBBox && !detectedBBox) {
    return null
  }

  const renderBoundingBox = (bbox: BoundingBox, type: 'template' | 'detected') => {
    const isRotated = Math.abs(bbox.angle) > 1.0 // Only show rotation if significant

    // Calculate position as percentage of image dimensions
    const leftPercent = (bbox.x / imageWidth) * 100
    const topPercent = (bbox.y / imageHeight) * 100
    const widthPercent = (bbox.width / imageWidth) * 100
    const heightPercent = (bbox.height / imageHeight) * 100

    // Center position for rotation
    const centerXPercent = (bbox.center_x / imageWidth) * 100
    const centerYPercent = (bbox.center_y / imageHeight) * 100

    const className = `bounding-box ${type}-bbox ${isRotated ? 'rotated' : ''}`
    
    const style: React.CSSProperties = {
      left: `${leftPercent}%`,
      top: `${topPercent}%`,
      width: `${widthPercent}%`,
      height: `${heightPercent}%`,
      ...(isRotated && {
        transformOrigin: `${((centerXPercent - leftPercent) / widthPercent) * 100}% ${((centerYPercent - topPercent) / heightPercent) * 100}%`,
        transform: `rotate(${bbox.angle}deg)`
      })
    }

    return (
      <div key={`${type}-bbox`} className={className} style={style}>
        <div className="bbox-label">
          {type === 'template' ? 'Template' : 'Detected'}
          {bbox.confidence !== undefined && (
            <span className="bbox-confidence">
              {Math.round(bbox.confidence * 100)}%
            </span>
          )}
          {isRotated && (
            <span className="bbox-angle">
              {bbox.angle.toFixed(1)}°
            </span>
          )}
        </div>
        <div className="bbox-center-marker" />
      </div>
    )
  }

  return (
    <div className="bounding-box-overlay">
      {templateBBox && renderBoundingBox(templateBBox, 'template')}
      {detectedBBox && renderBoundingBox(detectedBBox, 'detected')}
      
      {/* Alignment indicators */}
      {templateBBox && detectedBBox && (
        <div className="alignment-indicators">
          {/* Center connection line */}
          <svg className="alignment-svg">
            <line
              x1={`${(templateBBox.center_x / imageWidth) * 100}%`}
              y1={`${(templateBBox.center_y / imageHeight) * 100}%`}
              x2={`${(detectedBBox.center_x / imageWidth) * 100}%`}
              y2={`${(detectedBBox.center_y / imageHeight) * 100}%`}
              className="center-connection-line"
            />
          </svg>
          
          {/* Distance indicator */}
          <div 
            className="distance-indicator"
            style={{
              left: `${((templateBBox.center_x + detectedBBox.center_x) / 2 / imageWidth) * 100}%`,
              top: `${((templateBBox.center_y + detectedBBox.center_y) / 2 / imageHeight) * 100}%`
            }}
          >
            {Math.round(Math.sqrt(
              Math.pow(detectedBBox.center_x - templateBBox.center_x, 2) + 
              Math.pow(detectedBBox.center_y - templateBBox.center_y, 2)
            ))}px
          </div>
        </div>
      )}
    </div>
  )
}

export default BoundingBoxOverlay