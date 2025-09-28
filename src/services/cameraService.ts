// Basler Camera Service with PyPylon Backend Integration
// This service communicates with the Python backend running PyPylon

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
  };
  error?: string;
}

export interface BaslerDevice {
  serial_number: string;
  model_name: string;
  vendor_name: string;
  friendly_name: string;
  device_class: string;
}

class BaslerCameraService {
  private canvas: HTMLCanvasElement | null = null;
  private context: CanvasRenderingContext2D | null = null;
  private isCapturing = false;
  private frameCallback: ((frame: CameraFrame) => void) | null = null;
  private websocket: WebSocket | null = null;
  private status: CameraStatus = {
    connected: false,
    capturing: false
  };

  constructor() {
    this.setupCanvas();
  }

  private setupCanvas() {
    this.canvas = document.createElement('canvas');
    this.context = this.canvas.getContext('2d');
  }

  async initialize(config: CameraConfig = {}): Promise<boolean> {
    try {
      // Initialize camera via backend API
      const response = await fetch(`${BACKEND_URL}/camera/initialize`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          device_id: config.deviceId,
          width: config.width || 1280,
          height: config.height || 720,
          fps: config.fps || 30,
          exposure_time: config.exposureTime,
          gain: config.gain,
          stream_url: config.streamUrl
        })
      });

      const result = await response.json();
      this.status = result.status;
      
      if (result.success) {
        console.log('Basler camera initialized:', this.status.deviceInfo);
        return true;
      } else {
        console.error('Failed to initialize camera:', this.status.error);
        return false;
      }
    } catch (error) {
      console.error('Failed to initialize Basler camera:', error);
      this.status.error = error instanceof Error ? error.message : 'Unknown error';
      return false;
    }
  }

  async initializeStream(streamUrl: string, config: CameraConfig = {}): Promise<boolean> {
    return this.initialize({ ...config, streamUrl })
  }

  async startCapture(callback: (frame: CameraFrame) => void): Promise<boolean> {
    try {
      // Start camera capturing via backend
      const response = await fetch(`${BACKEND_URL}/camera/start`, {
        method: 'POST'
      });

      const result = await response.json();
      if (!result.success) {
        throw new Error('Failed to start camera');
      }

      this.frameCallback = callback;
      this.isCapturing = true;

      // Connect to WebSocket for real-time streaming
      this.connectWebSocket();
      
      return true;
    } catch (error) {
      console.error('Failed to start capture:', error);
      return false;
    }
  }

  private connectWebSocket() {
    try {
      this.websocket = new WebSocket(`ws://localhost:8000/camera/stream`);
      
      this.websocket.onmessage = (event) => {
        const data = JSON.parse(event.data);
        
        if (data.type === 'frame' && this.frameCallback) {
          this.processFrame(data);
        } else if (data.type === 'error') {
          console.error('Camera stream error:', data.message);
        }
      };

      this.websocket.onclose = () => {
        console.log('WebSocket connection closed');
        this.websocket = null;
      };

      this.websocket.onerror = (error) => {
        console.error('WebSocket error:', error);
      };
    } catch (error) {
      console.error('Failed to connect WebSocket:', error);
    }
  }

  private processFrame(frameData: any) {
    if (!this.canvas || !this.context || !this.frameCallback) {
      return;
    }

    try {
      // Create image from base64 data
      const img = new Image();
      img.onload = () => {
        // Set canvas dimensions
        this.canvas!.width = frameData.width;
        this.canvas!.height = frameData.height;

        // Draw image to canvas
        this.context!.drawImage(img, 0, 0);

        // Get image data
        const imageData = this.context!.getImageData(0, 0, this.canvas!.width, this.canvas!.height);

        // Create frame object
        const frame: CameraFrame = {
          data: imageData,
          timestamp: frameData.timestamp,
          width: frameData.width,
          height: frameData.height
        };

        // Call the callback
        this.frameCallback!(frame);
      };
      
      img.src = `data:image/jpeg;base64,${frameData.data}`;
    } catch (error) {
      console.error('Failed to process frame:', error);
    }
  }

  async stopCapture(): Promise<boolean> {
    try {
      // Stop camera capturing via backend
      const response = await fetch(`${BACKEND_URL}/camera/stop`, {
        method: 'POST'
      });

      const result = await response.json();
      
      this.isCapturing = false;
      this.frameCallback = null;

      // Close WebSocket connection
      if (this.websocket) {
        this.websocket.close();
        this.websocket = null;
      }

      return result.success;
    } catch (error) {
      console.error('Failed to stop capture:', error);
      return false;
    }
  }

  async getStatus(): Promise<CameraStatus> {
    try {
      const response = await fetch(`${BACKEND_URL}/camera/status`);
      const status = await response.json();
      this.status = status;
      return status;
    } catch (error) {
      console.error('Failed to get camera status:', error);
      return this.status;
    }
  }

  async getAvailableDevices(): Promise<BaslerDevice[]> {
    try {
      const response = await fetch(`${BACKEND_URL}/camera/devices`);
      const result = await response.json();
      return result.devices || [];
    } catch (error) {
      console.error('Failed to get available devices:', error);
      return [];
    }
  }

  async setExposureTime(exposureTime: number): Promise<boolean> {
    try {
      const response = await fetch(`${BACKEND_URL}/camera/settings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          exposure_time: exposureTime
        })
      });

      const result = await response.json();
      return result.success;
    } catch (error) {
      console.error('Failed to set exposure time:', error);
      return false;
    }
  }

  async setGain(gain: number): Promise<boolean> {
    try {
      const response = await fetch(`${BACKEND_URL}/camera/settings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          gain: gain
        })
      });

      const result = await response.json();
      return result.success;
    } catch (error) {
      console.error('Failed to set gain:', error);
      return false;
    }
  }

  async dispose(): Promise<void> {
    await this.stopCapture();
    
    if (this.websocket) {
      this.websocket.close();
      this.websocket = null;
    }
  }
}

// Export singleton instance
export const baslerCameraService = new BaslerCameraService();
