import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { baslerCameraService, CameraConfig, CameraFrame } from '../services/cameraService'
import { alignmentService, AlignmentResult, AlignmentInstructions } from '../services/alignmentService'

interface UseCameraNodeOptions {
  cameraId: string
  streamUrl?: string
  templateId?: string
  detectionIntervalMs?: number
  cameraConfig?: CameraConfig
}

interface LightingMetrics {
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
  region_status?: 'INSIDE' | 'OUTSIDE'
}

export interface CameraNodeData {
  templateId: string | null
  availableTemplates: string[]
  setTemplateId: (templateId: string | null) => void
  isCameraConnected: boolean
  isCapturing: boolean
  latestFrame: string | null
  percentMatch: number
  instructions: AlignmentInstructions
  lastUpdated: string | null
  lighting: LightingMetrics | null
  alignmentResult: AlignmentResult | null
  loading: boolean
  error: string | null
}

const DEFAULT_INSTRUCTIONS: AlignmentInstructions = {
  moveRight: 0,
  moveUp: 0,
  rotateCCW: 0,
  moveCloser: 0
}

const normalizeBase64 = (value: string) => {
  if (!value) return value
  return value.startsWith('data:') ? value : `data:image/jpeg;base64,${value}`
}

const sanitizeNumber = (value: unknown, precision = 3) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0
  }
  return parseFloat(value.toFixed(precision))
}

const extractInstructions = (result: AlignmentResult | null): AlignmentInstructions => {
  if (!result) {
    return DEFAULT_INSTRUCTIONS
  }

  const source = result.instructions ?? {}

  const moveRight = source.moveRight ?? result.position_offset?.[0] ?? 0
  // The backend returns positive Y when object is below the target; invert to match UI expectation
  const moveUp = source.moveUp ?? -(result.position_offset?.[1] ?? 0)
  const rotateCCW = source.rotateCCW ?? result.rotation_offset ?? 0

  const moveCloser = source.moveCloser ?? (() => {
    if (typeof result.scale_factor === 'number' && Number.isFinite(result.scale_factor)) {
      return (1 - result.scale_factor) * 100
    }
    return 0
  })()

  return {
    moveRight: sanitizeNumber(moveRight, 3),
    moveUp: sanitizeNumber(moveUp, 3),
    rotateCCW: sanitizeNumber(rotateCCW, 3),
    moveCloser: sanitizeNumber(moveCloser, 3)
  }
}

export const useCameraNodeData = ({
  cameraId,
  streamUrl,
  templateId: templateIdProp,
  detectionIntervalMs = 1500,
  cameraConfig: cameraConfigProp
}: UseCameraNodeOptions): CameraNodeData => {
  const [availableTemplates, setAvailableTemplates] = useState<string[]>([])
  const [templateId, setTemplateId] = useState<string | null>(templateIdProp ?? null)
  const [isCameraConnected, setIsCameraConnected] = useState(false)
  const [isCapturing, setIsCapturing] = useState(false)
  const [latestFrame, setLatestFrame] = useState<string | null>(null)
  const [alignmentResult, setAlignmentResult] = useState<AlignmentResult | null>(null)
  const [percentMatch, setPercentMatch] = useState(0)
  const [instructions, setInstructions] = useState<AlignmentInstructions>(DEFAULT_INSTRUCTIONS)
  const [lastUpdated, setLastUpdated] = useState<string | null>(null)
  const [lighting, setLighting] = useState<LightingMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const detectionIntervalRef = useRef<number | null>(null)
  const isMountedRef = useRef(true)

  const cameraConfig = useMemo<CameraConfig>(() => (
    cameraConfigProp ?? { width: 720, height: 540, fps: 30 }
  ), [cameraConfigProp])

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  // Keep template state in sync when prop changes
  useEffect(() => {
    if (templateIdProp && templateIdProp !== templateId) {
      setTemplateId(templateIdProp)
    }
  }, [templateIdProp, templateId])

  // Load templates from backend when not provided
  useEffect(() => {
    let cancelled = false

    const loadTemplates = async () => {
      try {
        const templates = await alignmentService.getTemplates()
        if (cancelled) {
          return
        }
        setAvailableTemplates(templates)
        if (!templateIdProp && templates.length > 0 && !templateId) {
          setTemplateId(templates[0])
        }
      } catch (err) {
        console.error('[useCameraNodeData] Failed to load templates:', err)
        if (!cancelled) {
          setAvailableTemplates([])
        }
      }
    }

    loadTemplates()

    return () => {
      cancelled = true
    }
  }, [templateIdProp, templateId])

  const handleFrame = useCallback((frame: CameraFrame) => {
    const liveFrame = baslerCameraService.getLatestLiveFrame(cameraId)
    if (liveFrame) {
      setLatestFrame(normalizeBase64(liveFrame))
      return
    }

    const offscreen = document.createElement('canvas')
    offscreen.width = frame.width
    offscreen.height = frame.height
    const ctx = offscreen.getContext('2d')
    if (!ctx) {
      return
    }
    ctx.putImageData(frame.data, 0, 0)
    const dataUrl = offscreen.toDataURL('image/jpeg')
    setLatestFrame(dataUrl)
  }, [cameraId])

  // Initialize and subscribe to camera feed
  useEffect(() => {
    let unsubscribe: (() => void) | null = null
    let cancelled = false

    const initializeCamera = async () => {
      setLoading(true)
      setError(null)
      try {
        const success = streamUrl
          ? await baslerCameraService.initializeStream(cameraId, streamUrl, cameraConfig)
          : await baslerCameraService.initialize(cameraId, cameraConfig)

        if (cancelled || !isMountedRef.current) {
          return
        }

        setIsCameraConnected(success)

        if (!success) {
          setIsCapturing(false)
          setError('Camera failed to initialize')
          setLoading(false)
          return
        }

        unsubscribe = await baslerCameraService.subscribe(cameraId, handleFrame)
        if (cancelled || !isMountedRef.current) {
          if (unsubscribe) {
            unsubscribe()
          }
          return
        }

        setIsCapturing(true)
        setLoading(false)
      } catch (err) {
        console.error('[useCameraNodeData] Camera initialization failed:', err)
        if (!cancelled && isMountedRef.current) {
          setIsCameraConnected(false)
          setIsCapturing(false)
          setError(err instanceof Error ? err.message : 'Camera initialization error')
          setLoading(false)
        }
      }
    }

    initializeCamera()

    return () => {
      cancelled = true
      setIsCapturing(false)
      if (unsubscribe) {
        unsubscribe()
      }
    }
  }, [cameraId, streamUrl, cameraConfig, handleFrame])

  // Alignment detection loop
  useEffect(() => {
    const detectAlignment = async () => {
      if (!templateId) {
        return
      }

      try {
        const result = await alignmentService.detectAlignment(templateId, 'region_calibration', cameraId)

        if (!isMountedRef.current) {
          return
        }

        setAlignmentResult(result)

        if (result.success) {
          setPercentMatch(sanitizeNumber(result.percent_match, 2))
          setInstructions(extractInstructions(result))
          setLastUpdated(new Date(result.timestamp ?? Date.now()).toLocaleTimeString())
          setLighting(result.lighting_offset ?? null)
          setError(null)
        } else if (result.error) {
          // Only surface error message when detection fails repeatedly
          setError(result.error)
        }
      } catch (err) {
        if (!isMountedRef.current) {
          return
        }
        console.error('[useCameraNodeData] Alignment detection failed:', err)
        setError(err instanceof Error ? err.message : 'Alignment detection failed')
      }
    }

    if (detectionIntervalRef.current) {
      window.clearInterval(detectionIntervalRef.current)
      detectionIntervalRef.current = null
    }

    if (templateId) {
      detectAlignment()
      detectionIntervalRef.current = window.setInterval(detectAlignment, detectionIntervalMs)
    }

    return () => {
      if (detectionIntervalRef.current) {
        window.clearInterval(detectionIntervalRef.current)
        detectionIntervalRef.current = null
      }
    }
  }, [templateId, cameraId, detectionIntervalMs])

  return {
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
  }
}
