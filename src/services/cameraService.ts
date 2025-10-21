const DEFAULT_POLL_INTERVAL_MS = 250

export interface CameraConfig {
  deviceId?: string
  width?: number
  height?: number
  fps?: number
  exposureTime?: number
  gain?: number
  streamUrl?: string
}

export interface CameraFrame {
  data: ImageData
  timestamp: number
  width: number
  height: number
}

export interface CameraStatus {
  connected: boolean
  capturing: boolean
  streamUrl?: string
  deviceInfo?: Record<string, unknown> | null
  error?: string
}

export interface BaslerDevice {
  serial_number: string
  model_name: string
  vendor_name: string
  friendly_name: string
  device_class: string
}

type FrameCallback = (frame: CameraFrame) => void

interface CameraSession {
  cameraId: string
  streamUrl?: string
  config: CameraConfig
  status: CameraStatus
  callbacks: Set<FrameCallback>
  pollingTimer: number | null
  isFetching: boolean
  conversionCanvas: HTMLCanvasElement
  conversionContext: CanvasRenderingContext2D | null
  latestFrameBase64: string | null
  usingFallback: boolean
}

class RegionCameraService {
  private baseUrl: string
  private fallbackBaseUrl?: string
  private defaultStreamUrl?: string
  private sessions = new Map<string, CameraSession>()
  private masterSnapshots = new Map<string, string>()
  private latestCapturedFrames = new Map<string, string>()

  constructor() {
    const envBase =
      (import.meta as any).env?.VITE_REGION_CALIBRATION_API_URL ||
      (import.meta as any).env?.VITE_API_URL
    this.baseUrl = envBase ? envBase.replace(/\/$/, '') : 'http://localhost:5001/api'
    const fallbackBase = (import.meta as any).env?.VITE_CAMERA_API_URL
    this.fallbackBaseUrl = fallbackBase ? fallbackBase.replace(/\/$/, '') : 'http://localhost:8000'
    this.defaultStreamUrl = (import.meta as any).env?.VITE_CAMERA_STREAM_URL
  }

  private getOrCreateSession(cameraId: string): CameraSession {
    let session = this.sessions.get(cameraId)
    if (!session) {
      const canvas = document.createElement('canvas')
      session = {
        cameraId,
        config: {},
        status: {
          connected: false,
          capturing: false,
          streamUrl: undefined,
          deviceInfo: null,
          error: undefined
        },
        callbacks: new Set(),
        pollingTimer: null,
        isFetching: false,
        conversionCanvas: canvas,
        conversionContext: canvas.getContext('2d'),
        latestFrameBase64: null,
        usingFallback: false
      }
      this.sessions.set(cameraId, session)
    }
    return session
  }

  private buildConfigPayload(config: CameraConfig) {
    return {
      device_id: config.deviceId,
      width: config.width ?? 720,
      height: config.height ?? 540,
      fps: config.fps ?? 30,
      exposure_time: config.exposureTime,
      gain: config.gain,
      stream_url: config.streamUrl
    }
  }

  private async connectCamera(streamUrl: string): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/camera/connect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stream_url: streamUrl })
      })

      if (!response.ok) {
        throw new Error(`Camera connect failed (${response.status})`)
      }

      const result = await response.json()
      if (!result.success) {
        throw new Error(result.error || 'Camera connect failed')
      }
      return true
    } catch (error) {
      console.error('[cameraService] Failed to connect camera:', error)
      return false
    }
  }

  private async disconnectCamera(): Promise<void> {
    try {
      await fetch(`${this.baseUrl}/camera/disconnect`, {
        method: 'POST'
      })
    } catch (error) {
      console.warn('[cameraService] Camera disconnect warning:', error)
    }
  }

  private async initializeFallbackCamera(session: CameraSession, config: CameraConfig): Promise<boolean> {
    if (!this.fallbackBaseUrl) {
      return false
    }

    try {
      const payload = this.buildConfigPayload(config)
      const initResponse = await fetch(
        `${this.fallbackBaseUrl}/camera/${encodeURIComponent(session.cameraId)}/initialize`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }
      )

      if (!initResponse.ok) {
        throw new Error(`Fallback initialize failed (${initResponse.status})`)
      }

      const initResult = await initResponse.json()
      if (initResult?.status) {
        session.status = initResult.status
      }
      if (!initResult?.success) {
        throw new Error(initResult?.status?.error || 'Fallback initialization failed')
      }

      // Ensure capturing is started
      const startResponse = await fetch(
        `${this.fallbackBaseUrl}/camera/${encodeURIComponent(session.cameraId)}/start`,
        { method: 'POST' }
      )
      if (startResponse.ok) {
        const startResult = await startResponse.json()
        if (startResult?.status) {
          session.status = startResult.status
        }
      }

      session.status.connected = true
      session.status.error = undefined
      session.status.streamUrl = config.streamUrl
      session.streamUrl = config.streamUrl
      session.usingFallback = true
      return true
    } catch (error) {
      console.error('[cameraService] Fallback camera initialization failed:', error)
      return false
    }
  }

  private async stopFallbackCamera(session: CameraSession): Promise<void> {
    if (!this.fallbackBaseUrl) {
      return
    }
    try {
      await fetch(
        `${this.fallbackBaseUrl}/camera/${encodeURIComponent(session.cameraId)}/stop`,
        { method: 'POST' }
      )
    } catch (error) {
      console.warn('[cameraService] Fallback camera stop warning:', error)
    }
  }

  private async ensureConnected(session: CameraSession, config: CameraConfig = {}, streamUrl?: string): Promise<boolean> {
    const desiredStream = streamUrl || session.streamUrl || this.defaultStreamUrl
    const connectionConfig: CameraConfig = {
      ...session.config,
      ...config
    }
    if (desiredStream) {
      connectionConfig.streamUrl = desiredStream
    }

    if (!desiredStream && !this.fallbackBaseUrl) {
      session.status = {
        connected: false,
        capturing: false,
        streamUrl: undefined,
        deviceInfo: null,
        error: 'No camera stream configured'
      }
      return false
    }

    if (session.usingFallback && session.status.connected) {
      return true
    }

    if (!session.usingFallback && session.status.connected && session.streamUrl === desiredStream) {
      return true
    }

    if (desiredStream) {
      const connected = await this.connectCamera(desiredStream)
      if (connected) {
        session.streamUrl = desiredStream
        session.status = {
          connected: true,
          capturing: session.callbacks.size > 0,
          streamUrl: desiredStream,
          deviceInfo: null,
          error: undefined
        }
        session.usingFallback = false
        return true
      }
    }

    const fallbackConnected = await this.initializeFallbackCamera(session, connectionConfig)
    if (fallbackConnected) {
      return true
    }

    session.status = {
      connected: false,
      capturing: false,
      streamUrl: desiredStream,
      deviceInfo: null,
      error: desiredStream
        ? `Failed to connect to stream ${desiredStream}`
        : 'No camera stream configured'
    }
    session.usingFallback = false
    return false
  }

  private async decodeBase64ToImageData(
    base64: string,
    targetWidth?: number,
    targetHeight?: number,
    session?: CameraSession
  ): Promise<ImageData> {
    return new Promise((resolve, reject) => {
      const img = new Image()
      img.onload = () => {
        const canvas = session?.conversionCanvas ?? document.createElement('canvas')
        const context =
          session?.conversionContext ??
          canvas.getContext('2d') ??
          (() => {
            throw new Error('Failed to acquire canvas context for frame conversion')
          })()

        const width = targetWidth || img.width
        const height = targetHeight || img.height

        canvas.width = width
        canvas.height = height
        context.clearRect(0, 0, width, height)
        context.drawImage(img, 0, 0, width, height)

        const imageData = context.getImageData(0, 0, width, height)
        resolve(imageData)
      }
      img.onerror = reject
      img.src = base64
    })
  }

  private async fetchFrame(session: CameraSession): Promise<CameraFrame | null> {
    if (session.usingFallback) {
      return this.fetchFallbackFrame(session)
    }

    if (!session.streamUrl) {
      return this.fetchFallbackFrame(session)
    }

    try {
      const response = await fetch(`${this.baseUrl}/camera/frame`)
      if (!response.ok) {
        throw new Error(`Frame request failed (${response.status})`)
      }

      const data = await response.json()
      if (!data?.success || !data.frame) {
        return null
      }

      const imageData = await this.decodeBase64ToImageData(
        data.frame,
        data.width,
        data.height,
        session
      )

      session.latestFrameBase64 = data.frame

      return {
        data: imageData,
        timestamp: Date.now(),
        width: imageData.width,
        height: imageData.height
      }
    } catch (error) {
      console.error('[cameraService] Failed to fetch frame:', error)
      return null
    }
  }

  private async fetchFallbackFrame(session: CameraSession): Promise<CameraFrame | null> {
    if (!this.fallbackBaseUrl) {
      return null
    }

    try {
      const endpoint = `${this.fallbackBaseUrl}/camera/${encodeURIComponent(session.cameraId)}/frame`
      const response = await fetch(endpoint)
      if (!response.ok) {
        throw new Error(`Fallback frame request failed (${response.status})`)
      }

      const data = await response.json()
      if (!data?.frame) {
        return null
      }

      const frameBase64 = data.frame.startsWith('data:')
        ? data.frame
        : `data:image/jpeg;base64,${data.frame}`

      const imageData = await this.decodeBase64ToImageData(
        frameBase64,
        data.width,
        data.height,
        session
      )

      session.latestFrameBase64 = frameBase64

      return {
        data: imageData,
        timestamp: Date.now(),
        width: imageData.width,
        height: imageData.height
      }
    } catch (error) {
      console.error('[cameraService] Failed to fetch fallback frame:', error)
      return null
    }
  }

  private async startPolling(session: CameraSession) {
    if (session.pollingTimer !== null || session.callbacks.size === 0) {
      return
    }

    const poll = async () => {
      if (session.isFetching || session.callbacks.size === 0) {
        return
      }

      session.isFetching = true
      try {
        const frame = await this.fetchFrame(session)
        if (frame) {
          session.callbacks.forEach(cb => {
            try {
              cb(frame)
            } catch (error) {
              console.error('[cameraService] Frame callback error:', error)
            }
          })
        }
      } finally {
        session.isFetching = false
      }
    }

    // Fetch immediately to avoid initial delay
    await poll()

    session.pollingTimer = window.setInterval(poll, DEFAULT_POLL_INTERVAL_MS)
    session.status.capturing = true
  }

  private stopPolling(session: CameraSession) {
    if (session.pollingTimer !== null) {
      window.clearInterval(session.pollingTimer)
      session.pollingTimer = null
    }
    session.status.capturing = false
  }

  private async disconnectIfIdle() {
    let anySubscribers = false
    for (const session of this.sessions.values()) {
      if (session.callbacks.size > 0) {
        anySubscribers = true
        continue
      }

      if (session.usingFallback) {
        await this.stopFallbackCamera(session)
      }

      session.status.connected = false
      session.status.capturing = false
      session.status.error = undefined
      session.usingFallback = false
    }

    if (!anySubscribers) {
      await this.disconnectCamera()
    }
  }

  async initialize(cameraId: string, config: CameraConfig = {}): Promise<boolean> {
    const session = this.getOrCreateSession(cameraId)
    session.config = { ...config }
    session.usingFallback = false

    const connected = await this.ensureConnected(session, config, config.streamUrl)
    session.status.connected = connected
    return connected
  }

  async initializeStream(
    cameraId: string,
    streamUrl: string,
    config: CameraConfig = {}
  ): Promise<boolean> {
    const session = this.getOrCreateSession(cameraId)
    session.config = { ...config, streamUrl }
    session.usingFallback = false
    const connected = await this.ensureConnected(session, session.config, streamUrl)
    session.status.connected = connected
    return connected
  }

  async subscribe(
    cameraId: string,
    callback: FrameCallback
  ): Promise<() => void> {
    const session = this.getOrCreateSession(cameraId)
    session.callbacks.add(callback)

    const connected = await this.ensureConnected(session, session.config)
    if (connected) {
      await this.startPolling(session)
    } else {
      console.warn('[cameraService] Unable to subscribe - camera not connected')
    }

    return () => {
      session.callbacks.delete(callback)
      if (session.callbacks.size === 0) {
        this.stopPolling(session)
        void this.disconnectIfIdle()
      } else {
        session.status.capturing = true
      }
    }
  }

  getMasterSnapshot(cameraId: string): string | null {
    return this.masterSnapshots.get(cameraId) ?? null
  }

  setMasterSnapshot(cameraId: string, dataUrl: string) {
    this.masterSnapshots.set(cameraId, dataUrl)
  }

  getLatestCapturedFrame(cameraId: string): string | null {
    return this.latestCapturedFrames.get(cameraId) ?? null
  }

  setLatestCapturedFrame(cameraId: string, dataUrl: string) {
    this.latestCapturedFrames.set(cameraId, dataUrl)
  }

  getLatestLiveFrame(cameraId: string): string | null {
    const session = this.sessions.get(cameraId)
    return session?.latestFrameBase64 ?? null
  }

  async captureFrameBase64(cameraId: string): Promise<string | null> {
    const session = this.getOrCreateSession(cameraId)
    const connected = await this.ensureConnected(session, session.config)
    if (!connected) {
      return null
    }

    const frame = await this.fetchFrame(session)
    if (!frame) {
      return null
    }
    return session.latestFrameBase64
  }

  getStatus(cameraId: string): CameraStatus {
    const session = this.sessions.get(cameraId)
    return session?.status ?? {
      connected: false,
      capturing: false,
      deviceInfo: null
    }
  }
}

export const baslerCameraService = new RegionCameraService()
