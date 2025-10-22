/**
 * Region Calibration Service
 * Handles communication with the backend calibration API
 */

export interface CalibrationPoint {
  x: number
  y: number
}

export interface QualityMetrics {
  brightness: number
  contrast: number
  clipping: number
  saturation: number
}

export interface CalibrationResult {
  success: boolean
  template_id: string
  master_quality: QualityMetrics
  roi_size: [number, number]
  message: string
}

export interface RegionAlignmentResult {
  success: boolean
  percent_match: number
  confidence: number
  position_offset: {
    x: number
    y: number
  }
  rotation_offset: number
  scale_factor: number
  instructions: Record<string, number>
  keypoints_matched: number
  processing_time: number
  lighting_offset: {
    region_status?: 'INSIDE' | 'OUTSIDE'
    brightness?: number
    contrast?: number
    clipping?: number
    saturation?: number
    focus?: number
    sharpness?: number
    brightness_current?: number
    contrast_current?: number
    focus_current?: number
    sharpness_current?: number
  }
  calibration_center?: {
    x: number
    y: number
  }
  current_center?: {
    x: number
    y: number
  }
}

export interface CalibrationStatus {
  has_template: boolean
  template_id?: string | null
  points_count?: number
  camera_connected?: boolean
  camera_url?: string | null
  available?: boolean
  templates?: string[]
  error?: string
}

class CalibrationService {
  private baseUrl: string

  constructor() {
    const envUrl = (import.meta as any).env?.VITE_REGION_CALIBRATION_API_URL
      || (import.meta as any).env?.VITE_API_URL
    // Default to Flask server
    this.baseUrl = envUrl ? envUrl.replace(/\/$/, '') : 'http://localhost:5001/api'
  }

  /**
   * Calibrate with 4 corner points
   * NOW sends image WITH points like region_calibration_server.py
   */
  async calibrate(
    templateId: string,
    points: CalibrationPoint[],
    cameraId: string = 'default',
    imageBase64?: string
  ): Promise<CalibrationResult> {
    try {
      if (points.length !== 4) {
        throw new Error('Exactly 4 calibration points required')
      }

      console.log(`[calibration] Calibrating template ${templateId} with 4 points and image`)

      if (!imageBase64) {
        throw new Error('Calibration requires an image frame (base64)')
      }

      const response = await fetch(`${this.baseUrl}/calibrate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          points: points.map(p => [p.x, p.y]),
          image: imageBase64,
          // Optional metadata - backend ignores unknown keys but it is useful for debugging
          template_name: templateId,
          camera_id: cameraId
        })
      })

      if (!response.ok) {
        const error = await response.text()
        throw new Error(`Calibration failed: ${error}`)
      }

      const result = await response.json()
      console.log(`[calibration] Calibration successful for ${templateId}`)
      return result

    } catch (error) {
      console.error('Calibration error:', error)
      throw error
    }
  }

  /**
   * Detect alignment using region calibration
   * NOW sends image like region_calibration_server.py
   */
  async detectAlignment(
    templateId: string,
    cameraId: string = 'default',
    imageBase64?: string
  ): Promise<RegionAlignmentResult> {
    try {
      if (!imageBase64) {
        throw new Error('Alignment detection requires an image frame (base64)')
      }

      const response = await fetch(`${this.baseUrl}/detect_alignment`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          image: imageBase64,
          template_name: templateId,
          camera_id: cameraId
        })
      })

      if (!response.ok) {
        const error = await response.text()
        throw new Error(`Alignment detection failed: ${error}`)
      }

      const result = await response.json()
      return result

    } catch (error) {
      console.error('Alignment detection error:', error)
      throw error
    }
  }

  /**
   * Reset calibration for a template
   */
  async resetCalibration(templateId: string): Promise<{ success: boolean; message: string }> {
    try {
      console.log(`[calibration] Resetting calibration for ${templateId}`)

      const response = await fetch(`${this.baseUrl}/reset`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          template_id: templateId
        })
      })

      if (!response.ok) {
        const error = await response.text()
        throw new Error(`Reset failed: ${error}`)
      }

      const result = await response.json()
      console.log(`[calibration] Reset successful for ${templateId}`)
      return result

    } catch (error) {
      console.error('Reset calibration error:', error)
      throw error
    }
  }

  /**
   * Get calibration status
   */
  async getStatus(templateId?: string): Promise<CalibrationStatus> {
    try {
      const url = templateId
        ? `${this.baseUrl}/status?template_id=${encodeURIComponent(templateId)}`
        : `${this.baseUrl}/status`

      const response = await fetch(url)

      if (!response.ok) {
        throw new Error(`Failed to get calibration status: ${response.status}`)
      }

      const status = await response.json()
      return {
        has_template: Boolean(status.has_template),
        template_id: status.template_id ?? null,
        points_count: typeof status.points_count === 'number' ? status.points_count : 0,
        camera_connected: Boolean(status.camera_connected),
        camera_url: status.camera_url ?? null,
        available: Boolean(status.has_template),
        templates: status.templates,
        error: status.error
      }

    } catch (error) {
      console.error('Get calibration status error:', error)
      return {
        has_template: false,
        available: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  /**
   * Convert region alignment result to UI format
   */
  convertToUIFormat(result: RegionAlignmentResult) {
    const timestamp = new Date().toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    })

    const sanitize = (value: number | undefined, precision = 2) => {
      if (value === undefined || !Number.isFinite(value)) {
        return 0
      }
      return parseFloat(value.toFixed(precision))
    }

    // Extract movement instructions
    const moveRight = sanitize(result.position_offset?.x || 0)
    const moveUp = sanitize(-(result.position_offset?.y || 0)) // Negate for UI coordinates
    const rotateCCW = sanitize(result.rotation_offset || 0)
    const moveCloser = sanitize(result.scale_factor ? (1 - result.scale_factor) * 100 : 0)

    return {
      percentMatch: result.percent_match,
      masterId: 'Region Calibration',
      timestamp,
      instructions: {
        moveRight,
        moveUp,
        rotateCCW,
        moveCloser
      },
      regionStatus: result.lighting_offset?.region_status || 'UNKNOWN',
      qualityMetrics: {
        brightness: sanitize(result.lighting_offset?.brightness),
        contrast: sanitize(result.lighting_offset?.contrast),
        clipping: sanitize(result.lighting_offset?.clipping),
        saturation: sanitize(result.lighting_offset?.saturation)
      }
    }
  }
}

// Export singleton instance
export const calibrationService = new CalibrationService()
