// Basler Camera Service with PyPylon Backend Integration
// Supports multiple independent camera sessions

const BACKEND_URL = 'http://localhost:8000';

export interface CameraConfig {
  deviceId?: string;
  width?: number;
  height?: number;
  fps?: number;
  exposureTime?: number;
  gain?: number;
  streamUrl?: string;
}

export interface CameraFrame {
  data: ImageData;
  timestamp: number;
  width: number;
  height: number;
}

export interface CameraStatus {
  connected: boolean;
  capturing: boolean;
  deviceInfo?: {
    model: string;
    serial: string;
    vendor: string;
    firmware: string;
  } | Record<string, unknown> | null;
  error?: string;
}

export interface BaslerDevice {
  serial_number: string;
  model_name: string;
  vendor_name: string;
  friendly_name: string;
  device_class: string;
}

interface InitializeResponse {
  success: boolean;
  status: CameraStatus;
}

interface StartStopResponse {
  success: boolean;
  status: CameraStatus;
}

interface CameraSession {
  cameraId: string;
  config: CameraConfig;
  streamUrl?: string;
  status: CameraStatus;
  isCapturing: boolean;
  websocket: WebSocket | null;
  callbacks: Set<(frame: CameraFrame) => void>;
  initializationPromise: Promise<boolean> | null;
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D | null;
}

class BaslerCameraService {
  private sessions = new Map<string, CameraSession>();
  private masterSnapshots = new Map<string, string>();
  private latestCapturedFrames = new Map<string, string>();

  private getOrCreateSession(cameraId: string): CameraSession {
    let session = this.sessions.get(cameraId);
    if (!session) {
      const canvas = document.createElement('canvas');
      session = {
        cameraId,
        config: {},
        streamUrl: undefined,
        status: {
          connected: false,
          capturing: false,
          deviceInfo: null
        },
        isCapturing: false,
        websocket: null,
        callbacks: new Set(),
        initializationPromise: null,
        canvas,
        context: canvas.getContext('2d')
      };
      this.sessions.set(cameraId, session);
    }
    return session;
  }

  private buildConfigPayload(config: CameraConfig) {
    return {
      device_id: config.deviceId,
      width: config.width ?? 720,  // Default 720 (becomes height after 90° rotation)
      height: config.height ?? 540,  // Default 540 (becomes width after 90° rotation)
      fps: config.fps ?? 30,
      exposure_time: config.exposureTime,
      gain: config.gain,
      stream_url: config.streamUrl
    };
  }

  private async performInitialization(session: CameraSession, config: CameraConfig): Promise<boolean> {
    const requestedStream = config.streamUrl;

    if (session.streamUrl && session.streamUrl === requestedStream && session.status.connected) {
      return true;
    }

    if (session.streamUrl && session.streamUrl !== requestedStream) {
      await this.endCapture(session);
      session.callbacks.clear();
    }

    try {
      const response = await fetch(
        `${BACKEND_URL}/camera/${encodeURIComponent(session.cameraId)}/initialize`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(this.buildConfigPayload(config))
        }
      );

      if (!response.ok) {
        throw new Error(`Initialization failed with status ${response.status}`);
      }

      const result = (await response.json()) as InitializeResponse;
      session.status = result.status;
      session.streamUrl = requestedStream;
      session.config = { ...config };

      if (result.success) {
        console.log(`[CameraService] Initialized camera ${session.cameraId}`, session.status.deviceInfo);
        return true;
      }

      console.error(`[CameraService] Failed to initialize camera ${session.cameraId}:`, session.status.error);
      return false;
    } catch (error) {
      console.error(`[CameraService] Exception initializing camera ${session.cameraId}:`, error);
      session.status = {
        connected: false,
        capturing: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
      return false;
    }
  }

  async initialize(cameraId: string, config: CameraConfig = {}): Promise<boolean> {
    const session = this.getOrCreateSession(cameraId);

    if (session.initializationPromise) {
      return session.initializationPromise;
    }

    session.initializationPromise = this.performInitialization(session, { ...config });

    try {
      return await session.initializationPromise;
    } finally {
      session.initializationPromise = null;
    }
  }

  async initializeStream(cameraId: string, streamUrl: string, config: CameraConfig = {}): Promise<boolean> {
    return this.initialize(cameraId, { ...config, streamUrl });
  }

  private async beginCapture(session: CameraSession): Promise<boolean> {
    if (session.isCapturing) {
      return true;
    }

    try {
      const response = await fetch(
        `${BACKEND_URL}/camera/${encodeURIComponent(session.cameraId)}/start`,
        {
          method: 'POST'
        }
      );

      if (!response.ok) {
        throw new Error(`Start failed with status ${response.status}`);
      }

      const result = (await response.json()) as StartStopResponse;
      if (!result.success) {
        throw new Error('Failed to start camera');
      }

      session.isCapturing = true;
      session.status = {
        ...result.status,
        connected: true,
        capturing: true
      };

      this.connectWebSocket(session);
      return true;
    } catch (error) {
      console.error(`[CameraService] Failed to start capture for ${session.cameraId}:`, error);
      return false;
    }
  }

  private connectWebSocket(session: CameraSession) {
    if (session.websocket) {
      return;
    }

    const websocketUrl = `ws://localhost:8000/camera/${encodeURIComponent(session.cameraId)}/stream`;
    const ws = new WebSocket(websocketUrl);
    session.websocket = ws;

    ws.onopen = () => {
      console.log(`[CameraService] WebSocket connected for ${session.cameraId}`);
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'frame') {
          this.processFrame(session, data);
        } else if (data.type === 'error') {
          console.error(`[CameraService] Stream error for ${session.cameraId}:`, data.message);
        }
      } catch (error) {
        console.error(`[CameraService] Failed to parse frame for ${session.cameraId}:`, error);
      }
    };

    ws.onclose = () => {
      console.log(`[CameraService] WebSocket closed for ${session.cameraId}`);
      session.websocket = null;
      session.isCapturing = false;
    };

    ws.onerror = (error) => {
      console.error(`[CameraService] WebSocket error for ${session.cameraId}:`, error);
    };
  }

  private processFrame(session: CameraSession, frameData: any) {
    if (session.callbacks.size === 0) {
      if (!session.status.connected) {
        session.status = {
          ...session.status,
          connected: true
        };
      }
      return;
    }

    if (!session.canvas || !session.context) {
      console.warn(`[CameraService] Canvas/context not ready for ${session.cameraId}`);
      return;
    }

    const img = new Image();
    img.onload = () => {
      session.canvas.width = frameData.width;
      session.canvas.height = frameData.height;
      session.context!.drawImage(img, 0, 0);

      const imageData = session.context!.getImageData(0, 0, session.canvas.width, session.canvas.height);
      const frame: CameraFrame = {
        data: imageData,
        timestamp: frameData.timestamp,
        width: frameData.width,
        height: frameData.height
      };

      session.callbacks.forEach((cb) => cb(frame));

      if (!session.status.connected) {
        session.status = {
          ...session.status,
          connected: true
        };
      }
    };

    img.onerror = (error) => {
      console.error(`[CameraService] Failed to decode frame for ${session.cameraId}:`, error);
    };

    img.src = `data:image/jpeg;base64,${frameData.data}`;
  }

  private async endCapture(session: CameraSession): Promise<boolean> {
    if (!session.isCapturing) {
      return true;
    }

    try {
      const response = await fetch(
        `${BACKEND_URL}/camera/${encodeURIComponent(session.cameraId)}/stop`,
        {
          method: 'POST'
        }
      );

      if (!response.ok) {
        throw new Error(`Stop failed with status ${response.status}`);
      }

      const result = (await response.json()) as StartStopResponse;
      session.isCapturing = false;
      session.status = {
        ...result.status,
        capturing: false
      };

      if (session.websocket) {
        session.websocket.close();
        session.websocket = null;
      }

      return result.success;
    } catch (error) {
      console.error(`[CameraService] Failed to stop capture for ${session.cameraId}:`, error);
      return false;
    }
  }

  async subscribe(cameraId: string, callback: (frame: CameraFrame) => void): Promise<() => void> {
    const session = this.getOrCreateSession(cameraId);
    session.callbacks.add(callback);

    if (!session.isCapturing) {
      const started = await this.beginCapture(session);
      if (!started) {
        session.callbacks.delete(callback);
        throw new Error('Failed to start camera stream');
      }
    }

    return () => {
      session.callbacks.delete(callback);
    };
  }

  async getStatus(cameraId: string): Promise<CameraStatus> {
    const session = this.getOrCreateSession(cameraId);
    try {
      const response = await fetch(`${BACKEND_URL}/camera/${encodeURIComponent(cameraId)}/status`);
      if (!response.ok) {
        throw new Error(`Status failed with ${response.status}`);
      }

      const status = (await response.json()) as CameraStatus;
      session.status = status;
      return status;
    } catch (error) {
      console.error(`[CameraService] Failed to get status for ${cameraId}:`, error);
      return session.status;
    }
  }

  async getAvailableDevices(): Promise<BaslerDevice[]> {
    try {
      const response = await fetch(`${BACKEND_URL}/camera/devices`);
      if (!response.ok) {
        throw new Error(`Devices endpoint failed with status ${response.status}`);
      }
      const result = await response.json();
      return result.devices || [];
    } catch (error) {
      console.error('Failed to get available devices:', error);
      return [];
    }
  }

  async setExposureTime(cameraId: string, exposureTime: number): Promise<boolean> {
    try {
      const response = await fetch(
        `${BACKEND_URL}/camera/${encodeURIComponent(cameraId)}/settings`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ exposure_time: exposureTime })
        }
      );

      if (!response.ok) {
        throw new Error(`Exposure endpoint failed with status ${response.status}`);
      }

      const result = await response.json();
      return Boolean(result.success);
    } catch (error) {
      console.error(`[CameraService] Failed to set exposure time for ${cameraId}:`, error);
      return false;
    }
  }

  async setGain(cameraId: string, gain: number): Promise<boolean> {
    try {
      const response = await fetch(
        `${BACKEND_URL}/camera/${encodeURIComponent(cameraId)}/settings`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ gain })
        }
      );

      if (!response.ok) {
        throw new Error(`Gain endpoint failed with status ${response.status}`);
      }

      const result = await response.json();
      return Boolean(result.success);
    } catch (error) {
      console.error(`[CameraService] Failed to set gain for ${cameraId}:`, error);
      return false;
    }
  }

  async dispose(cameraId?: string): Promise<void> {
    if (cameraId) {
      await this.disposeCamera(cameraId);
      return;
    }

    const ids = Array.from(this.sessions.keys());
    await Promise.all(ids.map((id) => this.disposeCamera(id)));
  }

  private async disposeCamera(cameraId: string): Promise<void> {
    const session = this.sessions.get(cameraId);
    if (!session) {
      return;
    }

    session.callbacks.clear();
    await this.endCapture(session);

    if (session.websocket) {
      session.websocket.close();
      session.websocket = null;
    }

    this.sessions.delete(cameraId);
    this.masterSnapshots.delete(cameraId);
    this.latestCapturedFrames.delete(cameraId);
  }

  setMasterSnapshot(cameraId: string, dataUrl: string) {
    this.masterSnapshots.set(cameraId, dataUrl);
  }

  getMasterSnapshot(cameraId: string): string | null {
    return this.masterSnapshots.get(cameraId) ?? null;
  }

  setLatestCapturedFrame(cameraId: string, dataUrl: string) {
    this.latestCapturedFrames.set(cameraId, dataUrl);
  }

  getLatestCapturedFrame(cameraId: string): string | null {
    return this.latestCapturedFrames.get(cameraId) ?? null;
  }
}

// Export singleton instance
export const baslerCameraService = new BaslerCameraService();
