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
    quality_score?: number
    // Percentage differences from master
    brightness?: number
    contrast?: number
    clipping?: number
    saturation?: number
    focus?: number
    sharpness?: number
    // Master template values
    brightness_master?: number
    contrast_master?: number
    clipping_master?: number
    saturation_master?: number
    focus_master?: number
    sharpness_master?: number
    // Current image values
    brightness_current?: number
    contrast_current?: number
    clipping_current?: number
    saturation_current?: number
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
  private smoothedMetrics: Map<string, Partial<RegionAlignmentResult['lighting_offset']>> = new Map()
  private smoothedAlignment: Map<string, {
    position_x: number
    position_y: number
    rotation: number
    scale: number
    moveRight: number
    moveUp: number
    rotateCCW: number
    moveCloser: number
  }> = new Map()
  private smoothedPercentMatch: Map<string, number> = new Map()
  private smoothingAlpha: number = 0.3 // EMA smoothing factor for lighting metrics
  private alignmentSmoothingAlpha: number = 0.4 // EMA smoothing factor for alignment instructions (more responsive)
  private percentMatchSmoothingAlpha: number = 0.35 // EMA smoothing factor for percent_match (moderate smoothing)

  constructor() {
    const envUrl = (import.meta as any).env?.VITE_REGION_CALIBRATION_API_URL
      || (import.meta as any).env?.VITE_API_URL
    // Default to Flask server
    this.baseUrl = envUrl ? envUrl.replace(/\/$/, '') : 'http://localhost:5001/api'
  }

  /**
   * Apply exponential moving average smoothing to lighting metrics
   */
  private smoothLightingMetrics(
    templateId: string,
    rawMetrics: RegionAlignmentResult['lighting_offset']
  ): RegionAlignmentResult['lighting_offset'] {
    if (!rawMetrics) {
      return rawMetrics
    }

    const key = templateId
    const previous = this.smoothedMetrics.get(key)

    if (!previous) {
      // First time seeing this template, store and return raw values
      this.smoothedMetrics.set(key, rawMetrics)
      return rawMetrics
    }

    // Apply EMA: smoothed = alpha * current + (1 - alpha) * previous
    const alpha = this.smoothingAlpha
    const smoothed: Partial<RegionAlignmentResult['lighting_offset']> = {
      region_status: rawMetrics.region_status, // Don't smooth categorical data
      quality_score: rawMetrics.quality_score // Don't smooth this either
    }

    // Smooth all numeric metrics
    const metricsToSmooth = [
      'brightness', 'contrast', 'clipping', 'saturation', 'focus', 'sharpness',
      'brightness_master', 'contrast_master', 'clipping_master', 'saturation_master', 'focus_master', 'sharpness_master',
      'brightness_current', 'contrast_current', 'clipping_current', 'saturation_current', 'focus_current', 'sharpness_current'
    ] as const

    for (const metric of metricsToSmooth) {
      const current = rawMetrics[metric]
      const prev = previous[metric]

      if (typeof current === 'number') {
        if (typeof prev === 'number') {
          // Apply EMA smoothing
          (smoothed as any)[metric] = alpha * current + (1 - alpha) * prev
        } else {
          // First time seeing this metric
          (smoothed as any)[metric] = current
        }
      }
    }

    // Store smoothed values for next iteration
    this.smoothedMetrics.set(key, smoothed)

    return smoothed as RegionAlignmentResult['lighting_offset']
  }

  /**
   * Apply exponential moving average smoothing to alignment instructions
   */
  private smoothAlignmentData(
    templateId: string,
    result: RegionAlignmentResult
  ): RegionAlignmentResult {
    const key = templateId
    const previous = this.smoothedAlignment.get(key)

    // Extract current values
    const currentData = {
      position_x: result.position_offset?.x ?? 0,
      position_y: result.position_offset?.y ?? 0,
      rotation: result.rotation_offset ?? 0,
      scale: result.scale_factor ?? 1.0,
      moveRight: result.instructions?.moveRight ?? 0,
      moveUp: result.instructions?.moveUp ?? 0,
      rotateCCW: result.instructions?.rotateCCW ?? 0,
      moveCloser: result.instructions?.moveCloser ?? 0
    }

    if (!previous) {
      // First time seeing this template, store and return raw values
      this.smoothedAlignment.set(key, currentData)
      this.smoothedPercentMatch.set(key, result.percent_match)
      return result
    }

    // Apply EMA: smoothed = alpha * current + (1 - alpha) * previous
    const alpha = this.alignmentSmoothingAlpha
    const smoothed = {
      position_x: alpha * currentData.position_x + (1 - alpha) * previous.position_x,
      position_y: alpha * currentData.position_y + (1 - alpha) * previous.position_y,
      rotation: alpha * currentData.rotation + (1 - alpha) * previous.rotation,
      scale: alpha * currentData.scale + (1 - alpha) * previous.scale,
      moveRight: alpha * currentData.moveRight + (1 - alpha) * previous.moveRight,
      moveUp: alpha * currentData.moveUp + (1 - alpha) * previous.moveUp,
      rotateCCW: alpha * currentData.rotateCCW + (1 - alpha) * previous.rotateCCW,
      moveCloser: alpha * currentData.moveCloser + (1 - alpha) * previous.moveCloser
    }

    // Store smoothed values for next iteration
    this.smoothedAlignment.set(key, smoothed)

    // Smooth percent_match with its own alpha
    const previousPercentMatch = this.smoothedPercentMatch.get(key) ?? result.percent_match
    const percentMatchAlpha = this.percentMatchSmoothingAlpha
    const smoothedPercentMatch = percentMatchAlpha * result.percent_match + (1 - percentMatchAlpha) * previousPercentMatch
    this.smoothedPercentMatch.set(key, smoothedPercentMatch)

    // Update result with smoothed values
    return {
      ...result,
      percent_match: smoothedPercentMatch,
      position_offset: {
        x: smoothed.position_x,
        y: smoothed.position_y
      },
      rotation_offset: smoothed.rotation,
      scale_factor: smoothed.scale,
      instructions: {
        ...result.instructions,
        moveRight: smoothed.moveRight,
        moveUp: smoothed.moveUp,
        rotateCCW: smoothed.rotateCCW,
        moveCloser: smoothed.moveCloser
      }
    }
  }

  /**
   * Reset smoothing history for a template
   */
  resetSmoothing(templateId: string): void {
    this.smoothedMetrics.delete(templateId)
    this.smoothedAlignment.delete(templateId)
    this.smoothedPercentMatch.delete(templateId)
  }

  /**
   * Set smoothing factor for lighting metrics (0 = no smoothing, 1 = no memory)
   */
  setSmoothingAlpha(alpha: number): void {
    this.smoothingAlpha = Math.max(0, Math.min(1, alpha))
  }

  /**
   * Set smoothing factor for alignment instructions (0 = no smoothing, 1 = no memory)
   */
  setAlignmentSmoothingAlpha(alpha: number): void {
    this.alignmentSmoothingAlpha = Math.max(0, Math.min(1, alpha))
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

      // Reset smoothing history on new calibration
      this.resetSmoothing(templateId)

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

      let rawResult = await response.json()

      // Apply smoothing to alignment data (position, rotation, scale, instructions)
      rawResult = this.smoothAlignmentData(templateId, rawResult)

      // Apply smoothing to lighting metrics to reduce noise
      if (rawResult.lighting_offset) {
        rawResult.lighting_offset = this.smoothLightingMetrics(templateId, rawResult.lighting_offset)
      }

      return rawResult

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

      // Reset smoothing history when calibration is reset
      this.resetSmoothing(templateId)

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
