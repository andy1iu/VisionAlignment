import { calibrationService, RegionAlignmentResult } from './calibrationService'
import { baslerCameraService } from './cameraService'

export interface AlignmentMethod {
  id: string
  name: string
  description: string
  parameters: Record<string, any>
}

export interface BoundingBox {
  x: number
  y: number
  width: number
  height: number
  center_x: number
  center_y: number
  angle: number
  confidence?: number
}

export interface AlignmentResult {
  success: boolean
  percent_match: number
  confidence: number
  method_used: string
  position_offset: [number, number]
  rotation_offset: number
  scale_factor: number
  instructions: Record<string, number>
  keypoints_matched: number
  processing_time: number
  timestamp: string
  error?: string
  calibration_center?: { x: number; y: number }
  current_center?: { x: number; y: number }
  lighting_offset?: RegionAlignmentResult['lighting_offset']
  raw_region_result?: RegionAlignmentResult
}

export interface AlignmentDebugEntry {
  level: 'info' | 'warning' | 'error'
  message: string
  timestamp: string
}

export interface AlignmentInstructions {
  moveRight: number
  moveUp: number
  rotateCCW: number
  moveCloser: number
}

export interface AlignmentData {
  percentMatch: number
  masterId: string
  timestamp: string
  instructions: AlignmentInstructions
  regionStatus?: string
  qualityMetrics?: {
    brightness: number
    contrast: number
    clipping: number
    saturation: number
  }
}

type AlignmentListener = (entry: AlignmentDebugEntry) => void
type AlignmentCallback = (result: AlignmentResult, templateId: string, cameraId?: string) => void

interface DetectionStream {
  templateId: string
  method: string
  cameraId: string
  interval: number
  intervalHandle: number
}

class AlignmentService {
  private currentTemplateId: string | null = null
  private currentMethod: string = 'region_calibration'
  private currentCameraId: string = 'default'
  private isDetecting = false
  private detectionInterval: number | null = null
  public onAlignmentResult: AlignmentCallback | null = null
  private debugListeners = new Set<AlignmentListener>()
  private templateSnapshots = new Map<string, { image_data: string; metadata: Record<string, any>; created_at: string }>()

  // Multi-camera support
  private detectionStreams = new Map<string, DetectionStream>()
  private multiCameraMode = false

  private emitDebug(level: 'info' | 'warning' | 'error', message: string) {
    const entry: AlignmentDebugEntry = {
      level,
      message,
      timestamp: new Date().toISOString()
    }

    switch (level) {
      case 'info':
        console.info(`[alignment] ${message}`)
        break
      case 'warning':
        console.warn(`[alignment] ${message}`)
        break
      default:
        console.error(`[alignment] ${message}`)
    }

    this.debugListeners.forEach(listener => listener(entry))
  }

  subscribeDebug(listener: AlignmentListener): () => void {
    this.debugListeners.add(listener)
    return () => {
      this.debugListeners.delete(listener)
    }
  }

  async getAlignmentMethods(): Promise<AlignmentMethod[]> {
    return [
      {
        id: 'region_calibration',
        name: 'Region Calibration',
        description: 'Alignment detection based on calibrated region matching',
        parameters: {}
      }
    ]
  }

  async getTemplates(): Promise<string[]> {
    try {
      const status = await calibrationService.getStatus()
      if (status?.has_template && status.template_id) {
        if (!this.currentTemplateId) {
          this.currentTemplateId = status.template_id
        }
        return [status.template_id]
      }
      return []
    } catch (error) {
      console.error('Failed to fetch templates from calibration status:', error)
      return []
    }
  }

  async getTemplate(templateId: string): Promise<{ template_id: string; image_data: string; metadata: any; created_at: string } | null> {
    const cached = this.templateSnapshots.get(templateId)
    if (cached) {
      return {
        template_id: templateId,
        image_data: cached.image_data,
        metadata: cached.metadata,
        created_at: cached.created_at
      }
    }
    return null
  }

  storeTemplateSnapshot(templateId: string, imageData: string, metadata: Record<string, any> = {}) {
    this.templateSnapshots.set(templateId, {
      image_data: imageData,
      metadata,
      created_at: new Date().toISOString()
    })
  }

  async addTemplate(templateId: string, imageData: string, metadata?: Record<string, any>): Promise<boolean> {
    // The region calibration backend owns template creation. We simply cache the snapshot locally.
    this.emitDebug('info', `Storing template snapshot locally for ${templateId}`)
    this.storeTemplateSnapshot(templateId, `data:image/jpeg;base64,${imageData}`, metadata)
    return true
  }

  private mapRegionResult(result: RegionAlignmentResult, method: string): AlignmentResult {
    const timestamp = new Date().toISOString()
    const positionOffset: [number, number] = [
      result.position_offset?.x ?? 0,
      result.position_offset?.y ?? 0
    ]

    return {
      success: result.success,
      percent_match: result.percent_match ?? 0,
      confidence: result.confidence ?? 0,
      method_used: method,
      position_offset: positionOffset,
      rotation_offset: result.rotation_offset ?? 0,
      scale_factor: result.scale_factor ?? 1,
      instructions: result.instructions ?? {},
      keypoints_matched: result.keypoints_matched ?? 0,
      processing_time: result.processing_time ?? 0,
      timestamp,
      calibration_center: result.calibration_center,
      current_center: result.current_center,
      lighting_offset: result.lighting_offset,
      raw_region_result: result
    }
  }

  private async captureFrame(cameraId: string): Promise<string | null> {
    const live = baslerCameraService.getLatestLiveFrame(cameraId)
    if (live) {
      return live
    }
    return baslerCameraService.captureFrameBase64(cameraId)
  }

  async detectAlignment(
    templateId: string,
    method: string = 'region_calibration',
    cameraId: string = 'default'
  ): Promise<AlignmentResult> {
    try {
      const frameBase64 = await this.captureFrame(cameraId)
      if (!frameBase64) {
        this.emitDebug('warning', 'No camera frame available for alignment detection')
        return {
          success: false,
          percent_match: 0,
          confidence: 0,
          method_used: method,
          position_offset: [0, 0],
          rotation_offset: 0,
          scale_factor: 1,
          instructions: {},
          keypoints_matched: 0,
          processing_time: 0,
          timestamp: new Date().toISOString(),
          error: 'No camera frame available'
        }
      }

      const regionResult = await calibrationService.detectAlignment(templateId, cameraId, frameBase64)
      const mapped = this.mapRegionResult(regionResult, method)
      return mapped
    } catch (error) {
      console.error('Alignment detection failed:', error)
      this.emitDebug('error', `Alignment detection request failed: ${error instanceof Error ? error.message : 'Unknown error'}`)
      return {
        success: false,
        percent_match: 0,
        confidence: 0,
        method_used: method,
        position_offset: [0, 0],
        rotation_offset: 0,
        scale_factor: 1,
        instructions: {},
        keypoints_matched: 0,
        processing_time: 0,
        timestamp: new Date().toISOString(),
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  async startContinuousDetection(
    templateId: string,
    method: string = 'region_calibration',
    intervalMs: number = 1000,
    cameraId: string = 'default'
  ): Promise<boolean> {
    if (this.isDetecting) {
      this.stopContinuousDetection()
    }

    this.currentTemplateId = templateId
    this.currentMethod = method
    this.currentCameraId = cameraId
    this.isDetecting = true

    this.emitDebug('info', `Starting continuous detection: template=${templateId}, method=${method}, camera=${cameraId}, interval=${intervalMs}ms`)

    const detectOnce = async () => {
      if (!this.currentTemplateId) {
        return
      }
      const result = await this.detectAlignment(this.currentTemplateId, this.currentMethod, this.currentCameraId)
      if (this.onAlignmentResult) {
        this.onAlignmentResult(result, this.currentTemplateId, this.currentCameraId)
      }
    }

    await detectOnce()
    this.detectionInterval = window.setInterval(detectOnce, intervalMs)
    return true
  }

  stopContinuousDetection(): void {
    if (this.detectionInterval) {
      clearInterval(this.detectionInterval)
      this.detectionInterval = null
    }
    this.isDetecting = false
    this.emitDebug('info', 'Stopped continuous alignment detection')
  }

  // Multi-camera detection methods
  setMultiCameraMode(enabled: boolean): void {
    this.multiCameraMode = enabled
    if (!enabled) {
      this.stopAllCameraDetection()
    }
  }

  async startCameraDetection(
    templateId: string,
    cameraId: string,
    method: string = 'region_calibration',
    intervalMs: number = 2000
  ): Promise<boolean> {
    // Stop existing detection for this camera if any
    this.stopCameraDetection(templateId)

    this.emitDebug('info', `Starting camera detection: template=${templateId}, camera=${cameraId}, interval=${intervalMs}ms`)

    const detectOnce = async () => {
      const result = await this.detectAlignment(templateId, method, cameraId)
      if (this.onAlignmentResult) {
        this.onAlignmentResult(result, templateId, cameraId)
      }
    }

    // Do first detection immediately
    await detectOnce()

    // Set up interval for continuous detection
    const intervalHandle = window.setInterval(detectOnce, intervalMs)

    this.detectionStreams.set(templateId, {
      templateId,
      method,
      cameraId,
      interval: intervalMs,
      intervalHandle
    })

    return true
  }

  stopCameraDetection(templateId: string): void {
    const stream = this.detectionStreams.get(templateId)
    if (stream) {
      clearInterval(stream.intervalHandle)
      this.detectionStreams.delete(templateId)
      this.emitDebug('info', `Stopped camera detection for template: ${templateId}`)
    }
  }

  stopAllCameraDetection(): void {
    this.detectionStreams.forEach((stream) => {
      clearInterval(stream.intervalHandle)
    })
    this.detectionStreams.clear()
    this.emitDebug('info', 'Stopped all camera detection streams')
  }

  getActiveDetectionStreams(): string[] {
    return Array.from(this.detectionStreams.keys())
  }

  isMultiCameraMode(): boolean {
    return this.multiCameraMode
  }

  convertToUIFormat(result: AlignmentResult): AlignmentData {
    const timestamp = new Date(result.timestamp ?? Date.now()).toLocaleTimeString('en-US', {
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

    const instructionSource = result.instructions || {}
    const moveRight = sanitize(instructionSource.moveRight ?? result.position_offset?.[0])
    const moveUp = sanitize(instructionSource.moveUp ?? -(result.position_offset?.[1] ?? 0))
    const rotate = sanitize(instructionSource.rotateCCW ?? result.rotation_offset)
    const moveCloser = sanitize(
      instructionSource.moveCloser ??
      (Number.isFinite(result.scale_factor) ? (1 - result.scale_factor) * 100 : 0)
    )

    const regionStatus = result.lighting_offset?.region_status
    const qualityMetrics = result.lighting_offset
      ? {
          brightness: sanitize(result.lighting_offset.brightness),
          contrast: sanitize(result.lighting_offset.contrast),
          clipping: sanitize(result.lighting_offset.clipping),
          saturation: sanitize(result.lighting_offset.saturation)
        }
      : undefined

    return {
      percentMatch: result.percent_match,
      masterId: this.currentTemplateId || 'Region Calibration',
      timestamp,
      instructions: {
        moveRight,
        moveUp,
        rotateCCW: rotate,
        moveCloser
      },
      regionStatus,
      qualityMetrics
    }
  }

  getAlignmentStatus(percentMatch: number): string {
    if (percentMatch >= 90) return 'EXCELLENT'
    if (percentMatch >= 70) return 'GOOD'
    if (percentMatch >= 50) return 'FAIR'
    return 'POOR'
  }

  isCurrentlyDetecting(): boolean {
    return this.isDetecting
  }

  getCurrentTemplateId(): string | null {
    return this.currentTemplateId
  }

  getCurrentMethod(): string {
    return this.currentMethod
  }
}

export const alignmentService = new AlignmentService()
