import React, { useState, useEffect, useCallback, useRef } from 'react'
import CalibrationPointSelector from './CalibrationPointSelector'
import {
  calibrationService,
  CalibrationPoint,
  RegionAlignmentResult,
  QualityMetrics
} from '../services/calibrationService'
import { baslerCameraService } from '../services/cameraService'

interface RegionCalibrationPanelProps {
  cameraId: string
  templateId: string
  onCalibrationComplete?: () => void
  onBack?: () => void
}

type CalibrationStep = 'capture' | 'select_points' | 'calibrated' | 'detecting'

const RegionCalibrationPanel: React.FC<RegionCalibrationPanelProps> = ({
  cameraId,
  templateId,
  onCalibrationComplete,
  onBack
}) => {
  const [step, setStep] = useState<CalibrationStep>('capture')
  const [capturedImage, setCapturedImage] = useState<string | null>(null)
  const [calibrationResult, setCalibrationResult] = useState<any>(null)
  const [alignmentResult, setAlignmentResult] = useState<RegionAlignmentResult | null>(null)
  const [isDetecting, setIsDetecting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [detectionInterval, setDetectionInterval] = useState<number | null>(null)
  const detectionInFlight = useRef(false)

  const fetchCameraFrame = useCallback(async () => {
    const frame = await baslerCameraService.captureFrameBase64(cameraId)
    if (!frame) {
      throw new Error('Camera response missing frame data')
    }
    return frame.startsWith('data:') ? frame : `data:image/jpeg;base64,${frame}`
  }, [cameraId])

  const runDetectionWithFrame = useCallback(async (imageBase64: string) => {
    if (!templateId) {
      return
    }
    try {
      const result = await calibrationService.detectAlignment(templateId, cameraId, imageBase64)
      setAlignmentResult(result)
    } catch (err) {
      console.error('Detection error:', err)
      setError(err instanceof Error ? err.message : 'Detection failed')
    }
  }, [cameraId, templateId])

  const performDetection = useCallback(async () => {
    if (detectionInFlight.current) {
      return
    }
    detectionInFlight.current = true
    try {
      const frameData = await fetchCameraFrame()
      setCapturedImage(frameData)
      await runDetectionWithFrame(frameData)
    } catch (err) {
      console.error('Detection loop error:', err)
      setError(err instanceof Error ? err.message : 'Detection failed')
    } finally {
      detectionInFlight.current = false
    }
  }, [fetchCameraFrame, runDetectionWithFrame])

  // Cleanup detection interval on unmount
  useEffect(() => {
    return () => {
      if (detectionInterval) {
        clearInterval(detectionInterval)
      }
    }
  }, [detectionInterval])

  const handleCaptureFrame = async () => {
    try {
      setError(null)
      const frameData = await fetchCameraFrame()
      setCapturedImage(frameData)
      setStep('select_points')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to capture frame')
    }
  }

  const handlePointsComplete = async (points: CalibrationPoint[]) => {
    try {
      setError(null)
      if (!capturedImage) {
        throw new Error('No captured image available for calibration')
      }

      const result = await calibrationService.calibrate(templateId, points, cameraId, capturedImage)
      setCalibrationResult(result)
      setStep('calibrated')
      await runDetectionWithFrame(capturedImage)
      if (onCalibrationComplete) {
        onCalibrationComplete()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Calibration failed')
      setStep('capture')
    }
  }

  const handleStartDetection = () => {
    if (isDetecting) return
    setIsDetecting(true)
    setStep('detecting')
    performDetection()

    // Start continuous detection
    const interval = window.setInterval(async () => {
      await performDetection()
    }, 1000) // Detect every 1 second

    setDetectionInterval(interval)
  }

  const handleStopDetection = () => {
    if (detectionInterval) {
      clearInterval(detectionInterval)
      setDetectionInterval(null)
    }
    detectionInFlight.current = false
    setIsDetecting(false)
    setAlignmentResult(null)
  }

  const handleRecalibrate = async () => {
    try {
      handleStopDetection()
      await calibrationService.resetCalibration(templateId)
      setCapturedImage(null)
      setCalibrationResult(null)
      setAlignmentResult(null)
      setStep('capture')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed')
    }
  }

  const renderQualityMetrics = (lighting_offset: any, title: string) => {
    // Check if this is percentage-based lighting_offset or just raw master_quality
    const isMasterQuality = title.includes('Master')
    const hasPercentages = lighting_offset && 'brightness_master' in lighting_offset

    const formatMetric = (
      name: string,
      percentChange?: number,
      masterVal?: number,
      currentVal?: number
    ) => {
      if (isMasterQuality || !hasPercentages) {
        // Just show raw values for master quality
        const value = lighting_offset?.[name.toLowerCase()]
        return (
          <div key={name} style={{
            borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
            paddingBottom: '8px'
          }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <span style={{ fontSize: '11px', color: '#999' }}>{name}</span>
              <span style={{ fontSize: '14px', fontWeight: 700, color: '#fff' }}>
                {value !== undefined ? value.toFixed(2) : 'N/A'}
              </span>
            </div>
          </div>
        )
      } else {
        // Show percentage difference with master/current values
        const absChange = percentChange !== undefined ? Math.abs(percentChange) : 0
        const color = absChange < 5 ? '#137333' : absChange < 15 ? '#ea8600' : '#d93025'

        return (
          <div key={name} style={{
            borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
            paddingBottom: '8px'
          }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '4px'
            }}>
              <span style={{ fontSize: '11px', color: '#999' }}>{name}</span>
              <span style={{
                fontSize: '14px',
                fontWeight: 700,
                color
              }}>
                {percentChange !== undefined
                  ? `${percentChange > 0 ? '+' : ''}${percentChange.toFixed(1)}%`
                  : 'N/A'}
              </span>
            </div>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '9px',
              color: '#666'
            }}>
              <span>Master: {masterVal !== undefined ? masterVal.toFixed(2) : 'N/A'}</span>
              <span>Current: {currentVal !== undefined ? currentVal.toFixed(2) : 'N/A'}</span>
            </div>
          </div>
        )
      }
    }

    return (
      <div style={{
        backgroundColor: '#2a2a2a',
        padding: '12px',
        borderRadius: '4px',
        marginBottom: '12px'
      }}>
        <h4 style={{ margin: '0 0 12px 0', color: '#6A7FDB', fontSize: '12px', textTransform: 'uppercase' }}>
          {title}
        </h4>
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          fontSize: '11px'
        }}>
          {formatMetric(
            'Brightness',
            lighting_offset?.brightness,
            lighting_offset?.brightness_master,
            lighting_offset?.brightness_current
          )}
          {formatMetric(
            'Contrast',
            lighting_offset?.contrast,
            lighting_offset?.contrast_master,
            lighting_offset?.contrast_current
          )}
          {formatMetric(
            'Clipping',
            lighting_offset?.clipping,
            lighting_offset?.clipping_master,
            lighting_offset?.clipping_current
          )}
          {formatMetric(
            'Saturation',
            lighting_offset?.saturation,
            lighting_offset?.saturation_master,
            lighting_offset?.saturation_current
          )}
        </div>
      </div>
    )
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'INSIDE': return '#4CAF50'
      case 'OUTSIDE': return '#f44336'
      default: return '#999'
    }
  }

  return (
    <div style={{
      width: '100%',
      height: '100%',
      backgroundColor: '#1a1a1a',
      color: '#fff',
      display: 'flex',
      flexDirection: 'column'
    }}>
      {/* Header */}
      <div style={{
        padding: '16px',
        backgroundColor: '#252525',
        borderBottom: '1px solid #333',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <h2 style={{ margin: 0 }}>Region Calibration</h2>
        <div style={{ display: 'flex', gap: '8px' }}>
          {step === 'calibrated' && !isDetecting && (
            <>
              <button
                onClick={handleStartDetection}
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#4CAF50',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontWeight: 'bold'
                }}
              >
                Start Detection
              </button>
              <button
                onClick={handleRecalibrate}
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#ff9800',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer'
                }}
              >
                Recalibrate
              </button>
            </>
          )}
          {step === 'detecting' && (
            <button
              onClick={handleStopDetection}
              style={{
                padding: '8px 16px',
                backgroundColor: '#f44336',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer'
              }}
            >
              Stop Detection
            </button>
          )}
          {onBack && (
            <button
              onClick={onBack}
              style={{
                padding: '8px 16px',
                backgroundColor: '#444',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer'
              }}
            >
              Back
            </button>
          )}
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div style={{
          padding: '12px',
          backgroundColor: '#f44336',
          color: '#fff',
          margin: '16px',
          borderRadius: '4px'
        }}>
          Error: {error}
        </div>
      )}

      {/* Main Content */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        {/* Left Panel - Camera/Image */}
        <div style={{ flex: 2, display: 'flex', flexDirection: 'column' }}>
          {step === 'capture' && (
            <div style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              padding: '32px'
            }}>
              <h3>Step 1: Capture Master Image</h3>
              <p style={{ color: '#999', marginBottom: '24px' }}>
                Position the camera to capture the ideal alignment position
              </p>
              <button
                onClick={handleCaptureFrame}
                style={{
                  padding: '12px 24px',
                  backgroundColor: '#2196F3',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '16px',
                  fontWeight: 'bold'
                }}
              >
                Capture Frame
              </button>
            </div>
          )}

          {step === 'select_points' && capturedImage && (
            <CalibrationPointSelector
              imageUrl={capturedImage}
              onPointsComplete={handlePointsComplete}
              onCancel={() => setStep('capture')}
            />
          )}

          {(step === 'calibrated' || step === 'detecting') && (
            <div style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              padding: '16px'
            }}>
              <h3 style={{ marginTop: 0 }}>Calibration Active</h3>
              {calibrationResult && renderQualityMetrics(
                calibrationResult.master_quality,
                'Master Image Quality'
              )}

              {isDetecting && alignmentResult && (
                <div style={{ marginTop: '16px' }}>
                  <div style={{
                    backgroundColor: '#2a2a2a',
                    padding: '16px',
                    borderRadius: '4px',
                    marginBottom: '12px'
                  }}>
                    <h3 style={{ margin: '0 0 12px 0' }}>Alignment Status</h3>
                    <div style={{
                      fontSize: '48px',
                      fontWeight: 'bold',
                      textAlign: 'center',
                      color: alignmentResult.percent_match >= 90 ? '#4CAF50' : '#ff9800',
                      marginBottom: '12px'
                    }}>
                      {alignmentResult.percent_match.toFixed(1)}%
                    </div>
                    <div style={{ textAlign: 'center', fontSize: '18px', marginBottom: '16px' }}>
                      Region Status:{' '}
                      <span style={{
                        color: getStatusColor(alignmentResult.lighting_offset?.region_status || ''),
                        fontWeight: 'bold'
                      }}>
                        {alignmentResult.lighting_offset?.region_status || 'UNKNOWN'}
                      </span>
                    </div>

                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '12px',
                      marginTop: '16px'
                    }}>
                      <div>
                        <div style={{ color: '#999', fontSize: '13px' }}>Move Right</div>
                        <div style={{ fontSize: '20px', fontWeight: 'bold' }}>
                          {alignmentResult.position_offset.x.toFixed(2)}px
                        </div>
                      </div>
                      <div>
                        <div style={{ color: '#999', fontSize: '13px' }}>Move Up</div>
                        <div style={{ fontSize: '20px', fontWeight: 'bold' }}>
                          {(-alignmentResult.position_offset.y).toFixed(2)}px
                        </div>
                      </div>
                      <div>
                        <div style={{ color: '#999', fontSize: '13px' }}>Rotation</div>
                        <div style={{ fontSize: '20px', fontWeight: 'bold' }}>
                          {alignmentResult.rotation_offset.toFixed(2)}°
                        </div>
                      </div>
                      <div>
                        <div style={{ color: '#999', fontSize: '13px' }}>Scale</div>
                        <div style={{ fontSize: '20px', fontWeight: 'bold' }}>
                          {alignmentResult.scale_factor.toFixed(3)}x
                        </div>
                      </div>
                    </div>
                  </div>

                  {alignmentResult.lighting_offset && renderQualityMetrics(
                    alignmentResult.lighting_offset,
                    'Current Image Quality'
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Panel - Instructions */}
        <div style={{
          width: '300px',
          backgroundColor: '#252525',
          borderLeft: '1px solid #333',
          padding: '16px',
          overflowY: 'auto'
        }}>
          <h3 style={{ marginTop: 0 }}>Instructions</h3>

          <div style={{ marginBottom: '16px' }}>
            <h4 style={{ color: '#4CAF50' }}>1. Capture Master Image</h4>
            <p style={{ color: '#999', fontSize: '14px' }}>
              Position the camera at the ideal alignment position and capture a reference frame.
            </p>
          </div>

          <div style={{ marginBottom: '16px' }}>
            <h4 style={{ color: step === 'select_points' ? '#4CAF50' : '#666' }}>2. Select 4 Points</h4>
            <p style={{ color: '#999', fontSize: '14px' }}>
              Click on 4 corners of the region you want to track, in clockwise order starting from top-left.
            </p>
          </div>

          <div style={{ marginBottom: '16px' }}>
            <h4 style={{ color: step === 'calibrated' || step === 'detecting' ? '#4CAF50' : '#666' }}>
              3. Start Detection
            </h4>
            <p style={{ color: '#999', fontSize: '14px' }}>
              Once calibrated, start real-time alignment detection to see position offsets and quality metrics.
            </p>
          </div>

          <div style={{
            marginTop: '24px',
            padding: '12px',
            backgroundColor: '#2a2a2a',
            borderRadius: '4px'
          }}>
            <h4 style={{ marginTop: 0 }}>Status</h4>
            <div style={{ fontSize: '14px' }}>
              <div style={{ marginBottom: '8px' }}>
                <strong>Camera:</strong> {cameraId}
              </div>
              <div style={{ marginBottom: '8px' }}>
                <strong>Template:</strong> {templateId}
              </div>
              <div>
                <strong>Step:</strong>{' '}
                <span style={{ color: '#4CAF50' }}>
                  {step === 'capture' && 'Capture Frame'}
                  {step === 'select_points' && 'Select Points'}
                  {step === 'calibrated' && 'Ready'}
                  {step === 'detecting' && 'Detecting'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default RegionCalibrationPanel
