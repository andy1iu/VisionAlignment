import React, { useEffect, useMemo, useState } from 'react'
import {
  Camera,
  Gamepad2,
  Home,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  RotateCw,
  Move3D,
  Navigation,
  Activity,
  Clock,
  Sun,
  GaugeCircle
} from 'lucide-react'
import AlignmentGameOverlay from './AlignmentGameOverlay'
import { useNavigate } from 'react-router-dom'
import { useCameraNodeData } from '../hooks/useCameraNodeData'
import { STREAM_URLS } from '../config/streamUrls'
import './DemoView.css'

const getMatchColor = (percent: number) => {
  if (percent >= 90) return '#137333'
  if (percent >= 70) return '#ea8600'
  return '#d93025'
}

const getMatchStatus = (percent: number) => {
  if (percent >= 90) return 'ALIGNED'
  if (percent >= 70) return 'ACCEPTABLE'
  if (percent > 0) return 'MISALIGNED'
  return 'SEARCHING'
}

const formatNumber = (value: number | undefined | null, digits = 2) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 'N/A'
  }
  return value.toFixed(digits)
}

const formatInstructionLabel = (value: number, positiveLabel: string, negativeLabel: string) => {
  if (Math.abs(value) < 0.01) {
    return `Hold Position`
  }
  return value >= 0 ? positiveLabel : negativeLabel
}

const formatInstructionValue = (value: number, unit: string) => {
  const magnitude = Math.abs(value)
  if (!Number.isFinite(magnitude)) {
    return `N/A`
  }
  return `${magnitude.toFixed(3)} ${unit}`
}

const formatLightingMetric = (
  percentChange: number | undefined,
  currentValue: number | undefined,
  thresholdGood: number,
  thresholdWarning: number
) => {
  if (typeof percentChange !== 'number' || typeof currentValue !== 'number') {
    return { value: 'N/A', color: '#5f6368' }
  }

  const absChange = Math.abs(percentChange)
  const color = absChange < thresholdGood ? '#137333' : absChange < thresholdWarning ? '#ea8600' : '#d93025'
  const value = `${currentValue.toFixed(1)} (${percentChange >= 0 ? '+' : ''}${percentChange.toFixed(1)}%)`

  return { value, color }
}

interface CameraOption {
  id: string
  label: string
  description: string
  templateId?: string | null
  streamUrl?: string
}

const DemoView: React.FC = () => {
  const navigate = useNavigate()
  const [overlayEnabled, setOverlayEnabled] = useState(true)
  const cameraOptions = useMemo<CameraOption[]>(() => {
    const options: CameraOption[] = [
      {
        id: 'camera-raw-materials',
        label: 'Raw Materials',
        description: 'Material Intake Station',
        templateId: 'RAW-MAT',
        streamUrl: STREAM_URLS.rawMaterials
      },
      {
        id: 'camera-line1-main',
        label: 'Line 1 · Main View',
        description: 'Assembly Line 1',
        templateId: 'LINE1-MAIN',
        streamUrl: STREAM_URLS.line1Main
      },
      {
        id: 'camera-line1-side',
        label: 'Line 1 · Side View',
        description: 'Assembly Line 1 Quality Check',
        templateId: 'LINE1-SIDE',
        streamUrl: STREAM_URLS.line1Side
      },
      {
        id: 'camera-line2-main',
        label: 'Line 2 · Main View',
        description: 'Assembly Line 2',
        templateId: 'LINE2-MAIN',
        streamUrl: STREAM_URLS.line2Main
      },
      {
        id: 'camera-line2-side',
        label: 'Line 2 · Side View',
        description: 'Final Inspection Station',
        templateId: 'LINE2-SIDE',
        streamUrl: STREAM_URLS.line2Side
      },
      {
        id: 'camera-finished-goods',
        label: 'Finished Goods',
        description: 'Outbound QA Station',
        templateId: 'FINISHED',
        streamUrl: STREAM_URLS.finishedGoods
      },
      {
        id: 'default',
        label: 'Default Camera',
        description: 'Fallback vision feed',
        templateId: null,
        streamUrl: undefined
      }
    ]

    return options.filter(option => option.streamUrl || option.id === 'default')
  }, [])

  const defaultCameraId = useMemo(() => {
    return cameraOptions.find(option => option.streamUrl)?.id ?? cameraOptions[0]?.id ?? 'default'
  }, [cameraOptions])

  const [selectedCameraId, setSelectedCameraId] = useState(defaultCameraId)
  const selectedCamera = useMemo(
    () => cameraOptions.find(option => option.id === selectedCameraId) ?? cameraOptions[0],
    [cameraOptions, selectedCameraId]
  )
  const [templateSelection, setTemplateSelection] = useState<string | null>(() => selectedCamera?.templateId ?? null)

  const {
    templateId,
    availableTemplates,
    setTemplateId,
    isCameraConnected,
    isCapturing,
    latestFrame,
    percentMatch,
    instructions,
    lastUpdated,
    lighting,
    alignmentResult,
    loading,
    error
  } = useCameraNodeData({
    cameraId: selectedCamera?.id ?? 'default',
    streamUrl: selectedCamera?.streamUrl,
    detectionIntervalMs: 1500
  })

  useEffect(() => {
    const defaultTemplate = selectedCamera?.templateId ?? null
    setTemplateSelection(prev => (prev === defaultTemplate ? prev : defaultTemplate))
  }, [selectedCamera?.templateId, selectedCamera?.id])

  useEffect(() => {
    const nextTemplate = templateSelection ?? selectedCamera?.templateId ?? null
    if (nextTemplate !== templateId) {
      setTemplateId(nextTemplate)
    }
  }, [templateSelection, selectedCamera?.templateId, templateId, setTemplateId])

  const templateOptions = useMemo(() => {
    const unique = new Set<string>()
    if (selectedCamera?.templateId) {
      unique.add(selectedCamera.templateId)
    }
    availableTemplates.forEach(template => unique.add(template))
    if (templateId) {
      unique.add(templateId)
    }
    return Array.from(unique)
  }, [availableTemplates, selectedCamera?.templateId, templateId])

  const templateSelectValue = templateSelection ?? templateId ?? ''

  const regionStatus = lighting?.region_status
  const offsetX = alignmentResult?.position_offset?.[0] ?? 0
  const offsetY = alignmentResult?.position_offset?.[1] ?? 0
  const rotationOffset = alignmentResult?.rotation_offset ?? 0
  const confidence = alignmentResult?.confidence ?? 0
  const keypoints = alignmentResult?.keypoints_matched ?? 0
  const processingTime = alignmentResult?.processing_time ?? 0

  const lightingMetrics = useMemo(() => ({
    brightness: formatLightingMetric(lighting?.brightness, lighting?.brightness_current, 5, 15),
    contrast: formatLightingMetric(lighting?.contrast, lighting?.contrast_current, 5, 15),
    focus: formatLightingMetric(lighting?.focus, lighting?.focus_current, 10, 25),
    sharpness: formatLightingMetric(lighting?.sharpness, lighting?.sharpness_current, 10, 25)
  }), [lighting])

  return (
    <div className="demo-view">
      <div className="demo-header">
        <div className="demo-header-left">
          <button
            className="demo-home-button"
            onClick={() => navigate('/')}
            title="Back to Dashboard"
          >
            <Home size={20} />
            <span>Dashboard</span>
          </button>
          <h1 className="demo-title">Gamified Alignment</h1>
        </div>
        <div className="demo-header-right">
          <div className="demo-status-meta">
            <span className="demo-status-label">Camera:</span>
            <span className="demo-status-value">{selectedCamera?.label ?? 'None'}</span>
          </div>
          <div className="demo-status-meta">
            <span className="demo-status-label">Template:</span>
            <span className="demo-status-value">{templateSelectValue || 'None'}</span>
          </div>
          <div className="demo-status-meta">
            <Clock size={14} />
            <span>{lastUpdated ?? 'Awaiting data...'}</span>
          </div>
          <div
            className="demo-status-badge"
            style={{ backgroundColor: getMatchColor(percentMatch) }}
          >
            {getMatchStatus(percentMatch)} · {Math.round(percentMatch)}%
          </div>
        </div>
      </div>

      <div className="demo-main">
        <div className="demo-content">
          <div className="demo-camera-panel">
            <div className="demo-camera-header">
              <div className="demo-camera-title">
                <Camera size={20} />
                <div className="demo-camera-title-text">
                  <span>{isCapturing ? 'Live Camera Feed' : 'Camera Feed'}</span>
                  {selectedCamera && <small title={selectedCamera.description}>{selectedCamera.label}</small>}
                </div>
                <div className={`demo-camera-dot ${isCameraConnected ? 'connected' : 'disconnected'}`} />
                <span className="demo-camera-status">
                  {isCameraConnected ? (isCapturing ? 'Streaming' : 'Connecting...') : 'Disconnected'}
                </span>
              </div>
              <div className="demo-controls">
                <select
                  className="demo-camera-select"
                  value={selectedCamera?.id ?? ''}
                  onChange={event => setSelectedCameraId(event.target.value)}
                  title="Select camera station"
                >
                  {cameraOptions.map(option => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <select
                  className="demo-template-select"
                  value={templateSelectValue}
                  onChange={event => setTemplateSelection(event.target.value || null)}
                  title={
                    templateOptions.length === 0
                      ? 'No templates available yet'
                      : 'Select calibrated template'
                  }
                >
                  {templateOptions.length === 0 ? (
                    <option value="">No templates found</option>
                  ) : (
                    <>
                      <option value="">Use without template</option>
                      {templateOptions.map(template => (
                        <option key={template} value={template}>{template}</option>
                      ))}
                    </>
                  )}
                </select>
                <button
                  className={`demo-control-button ${overlayEnabled ? 'reset' : 'start'}`}
                  onClick={() => setOverlayEnabled(prev => !prev)}
                >
                  <Gamepad2 size={16} />
                  <span>{overlayEnabled ? 'Hide Overlay' : 'Show Overlay'}</span>
                </button>
              </div>
            </div>

            <div className="demo-camera-container">
              <div className="demo-feed">
                {latestFrame ? (
                  <img
                    src={latestFrame}
                    alt="Camera feed"
                    className="demo-camera-image"
                  />
                ) : (
                  <div className="demo-feed-placeholder">
                    <Camera size={32} />
                    <span>{loading ? 'Initializing camera…' : 'Waiting for frame data'}</span>
                  </div>
                )}

                {overlayEnabled && (
                  <AlignmentGameOverlay
                    instructions={instructions}
                    percentMatch={percentMatch}
                    isActive={overlayEnabled && isCapturing && percentMatch > 0}
                  />
                )}

                {!isCameraConnected && (
                  <div className="demo-feed-status warning">
                    <AlertTriangle size={18} />
                    <div>
                      <div>Camera not connected</div>
                      <small>
                        {selectedCamera?.label
                          ? `Check ${selectedCamera.label} or select a different camera.`
                          : 'Please verify camera hardware and restart.'}
                      </small>
                    </div>
                  </div>
                )}

                {error && (
                  <div className="demo-feed-status error">
                    <AlertTriangle size={18} />
                    <div>
                      <div>Alignment warning</div>
                      <small>{error}</small>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="demo-sidebar">
            <div className="demo-sidebar-header">
              <Navigation size={16} />
              <span>Alignment Guidance</span>
            </div>
            <div className="demo-sidebar-content">
              <div className="demo-instruction-card">
                <div className="demo-instruction-icon" style={{ color: '#1a73e8' }}>
                  {instructions.moveRight >= 0 ? <ArrowRight size={20} /> : <ArrowLeft size={20} />}
                </div>
                <div className="demo-instruction-info">
                  <div className="demo-instruction-name">
                    {formatInstructionLabel(instructions.moveRight, 'Move Right', 'Move Left')}
                  </div>
                  <div className="demo-instruction-val">
                    {formatInstructionValue(instructions.moveRight, 'mm')}
                  </div>
                </div>
              </div>

              <div className="demo-instruction-card">
                <div className="demo-instruction-icon" style={{ color: '#1a73e8' }}>
                  {instructions.moveUp >= 0 ? <ArrowUp size={20} /> : <ArrowDown size={20} />}
                </div>
                <div className="demo-instruction-info">
                  <div className="demo-instruction-name">
                    {formatInstructionLabel(instructions.moveUp, 'Move Up', 'Move Down')}
                  </div>
                  <div className="demo-instruction-val">
                    {formatInstructionValue(instructions.moveUp, 'mm')}
                  </div>
                </div>
              </div>

              <div className="demo-instruction-card">
                <div className="demo-instruction-icon" style={{ color: '#ea8600' }}>
                  {instructions.rotateCCW >= 0 ? <RotateCcw size={20} /> : <RotateCw size={20} />}
                </div>
                <div className="demo-instruction-info">
                  <div className="demo-instruction-name">
                    {formatInstructionLabel(instructions.rotateCCW, 'Rotate CCW', 'Rotate CW')}
                  </div>
                  <div className="demo-instruction-val">
                    {formatInstructionValue(instructions.rotateCCW, '°')}
                  </div>
                </div>
              </div>

              <div className="demo-instruction-card">
                <div className="demo-instruction-icon" style={{ color: '#137333' }}>
                  <Move3D size={20} />
                </div>
                <div className="demo-instruction-info">
                  <div className="demo-instruction-name">
                    {formatInstructionLabel(instructions.moveCloser, 'Move Closer', 'Move Farther')}
                  </div>
                  <div className="demo-instruction-val">
                    {formatInstructionValue(instructions.moveCloser, 'mm')}
                  </div>
                </div>
              </div>
            </div>

            <div className="demo-metrics">
              <div className="demo-metrics-header">
                <Activity size={16} />
                <span>Live Metrics</span>
              </div>
              <div className="demo-metrics-grid">
                <div className="demo-metric-card">
                  <span className="metric-label">Offset X</span>
                  <span className="metric-value">{formatNumber(offsetX, 2)} mm</span>
                </div>
                <div className="demo-metric-card">
                  <span className="metric-label">Offset Y</span>
                  <span className="metric-value">{formatNumber(offsetY, 2)} mm</span>
                </div>
                <div className="demo-metric-card">
                  <span className="metric-label">Rotation</span>
                  <span className="metric-value">{formatNumber(rotationOffset, 2)}°</span>
                </div>
                <div className="demo-metric-card">
                  <span className="metric-label">Confidence</span>
                  <span className="metric-value">{formatNumber(confidence * 100, 1)}%</span>
                </div>
                <div className="demo-metric-card">
                  <span className="metric-label">Keypoints</span>
                  <span className="metric-value">{formatNumber(keypoints, 0)}</span>
                </div>
                <div className="demo-metric-card">
                  <span className="metric-label">Processing</span>
                  <span className="metric-value">{formatNumber(processingTime, 1)} ms</span>
                </div>
              </div>
              <div className="demo-status-row">
                <GaugeCircle size={16} />
                <span>Region Status: </span>
                <strong className={`demo-status-${regionStatus?.toLowerCase() ?? 'unknown'}`}>
                  {regionStatus ?? 'UNKNOWN'}
                </strong>
              </div>
            </div>

            {lighting && (
              <div className="demo-lighting">
                <div className="demo-lighting-header">
                  <Sun size={16} />
                  <span>Lighting Diagnostics</span>
                </div>
                <div className="demo-lighting-grid">
                  <div className="demo-lighting-card">
                    <span className="metric-label">Brightness</span>
                    <span className="metric-value" style={{ color: lightingMetrics.brightness.color }}>
                      {lightingMetrics.brightness.value}
                    </span>
                  </div>
                  <div className="demo-lighting-card">
                    <span className="metric-label">Contrast</span>
                    <span className="metric-value" style={{ color: lightingMetrics.contrast.color }}>
                      {lightingMetrics.contrast.value}
                    </span>
                  </div>
                  <div className="demo-lighting-card">
                    <span className="metric-label">Focus</span>
                    <span className="metric-value" style={{ color: lightingMetrics.focus.color }}>
                      {lightingMetrics.focus.value}
                    </span>
                  </div>
                  <div className="demo-lighting-card">
                    <span className="metric-label">Sharpness</span>
                    <span className="metric-value" style={{ color: lightingMetrics.sharpness.color }}>
                      {lightingMetrics.sharpness.value}
                    </span>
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

export default DemoView
