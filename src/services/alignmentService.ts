/**
 * Alignment Service
 * Handles communication with the backend alignment API
 */

export interface AlignmentMethod {
  id: string;
  name: string;
  description: string;
  parameters: Record<string, any>;
}

export interface AlignmentResult {
  success: boolean;
  percent_match: number;
  confidence: number;
  method_used: string;
  position_offset: [number, number];
  rotation_offset: number;
  scale_factor: number;
  instructions: Record<string, number>;
  keypoints_matched: number;
  processing_time: number;
  timestamp: string;
  error?: string;
}

export interface AlignmentDebugEntry {
  level: 'info' | 'warning' | 'error';
  message: string;
  timestamp: string;
}

export interface AlignmentInstructions {
  moveRight: number;
  moveUp: number;
  rotateCCW: number;
  moveCloser: number;
}

export interface AlignmentData {
  percentMatch: number;
  masterId: string;
  timestamp: string;
  instructions: AlignmentInstructions;
}

class AlignmentService {
  private baseUrl: string;
  private currentTemplateId: string | null = null;
  private currentMethod: string = 'template';
  private isDetecting: boolean = false;
  private detectionInterval: number | null = null;
  public onAlignmentResult: ((result: AlignmentResult) => void) | null = null;
  private debugListeners = new Set<(entry: AlignmentDebugEntry) => void>();

  constructor() {
    this.baseUrl = (import.meta as any).env?.VITE_API_URL || 'http://localhost:8000';
  }

  private emitDebug(level: 'info' | 'warning' | 'error', message: string) {
    const entry: AlignmentDebugEntry = {
      level,
      message,
      timestamp: new Date().toISOString()
    };

    switch (level) {
      case 'info':
        console.info(`[alignment] ${message}`);
        break;
      case 'warning':
        console.warn(`[alignment] ${message}`);
        break;
      default:
        console.error(`[alignment] ${message}`);
    }

    this.debugListeners.forEach(listener => listener(entry));
  }

  subscribeDebug(listener: (entry: AlignmentDebugEntry) => void): () => void {
    this.debugListeners.add(listener);
    return () => {
      this.debugListeners.delete(listener);
    };
  }

  /**
   * Get available alignment detection methods
   */
  async getAlignmentMethods(): Promise<AlignmentMethod[]> {
    try {
      const response = await fetch(`${this.baseUrl}/alignment/methods`);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      console.error('Failed to fetch alignment methods:', error);
      return [];
    }
  }

  /**
   * Get available templates
   */
  async getTemplates(): Promise<string[]> {
    try {
      const response = await fetch(`${this.baseUrl}/alignment/templates`);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      console.error('Failed to fetch templates:', error);
      return [];
    }
  }

  /**
   * Get a specific template
   */
  async getTemplate(templateId: string): Promise<{ template_id: string; image_data: string; metadata: any; created_at: string } | null> {
    try {
      const response = await fetch(`${this.baseUrl}/alignment/template/${templateId}`);
      if (!response.ok) {
        if (response.status === 404) {
          return null; // Template not found
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      console.error(`Failed to fetch template ${templateId}:`, error);
      return null;
    }
  }

  /**
   * Start continuous alignment detection
   */
  async startContinuousDetection(templateId: string, method: string = 'template', intervalMs: number = 1000): Promise<boolean> {
    try {
      if (this.isDetecting) {
        this.stopContinuousDetection();
      }

      this.currentTemplateId = templateId;
      this.currentMethod = method;
      this.isDetecting = true;
      this.emitDebug('info', `Starting continuous alignment detection: template=${templateId}, method=${method}, interval=${intervalMs}ms`);

      // Start detection loop
      this.detectionInterval = window.setInterval(async () => {
        try {
          this.emitDebug('info', `Requesting alignment detection for template ${templateId}`);
          const result = await this.detectAlignment(templateId, method);
          if (result.success) {
            this.emitDebug('info', `Alignment result: ${(result.percent_match ?? 0).toFixed(2)}% match using ${result.method_used}`);
          } else {
            this.emitDebug('warning', `Alignment detection failed for ${templateId}: ${result.error || 'Unknown error'}`);
          }
          if (this.onAlignmentResult) {
            this.onAlignmentResult(result);
          }
        } catch (error) {
          console.error('Detection error:', error);
          this.emitDebug('error', `Detection loop error: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }, intervalMs);

      return true;
    } catch (error) {
      console.error('Failed to start continuous detection:', error);
      this.emitDebug('error', `Failed to start continuous detection: ${error instanceof Error ? error.message : 'Unknown error'}`);
      return false;
    }
  }

  /**
   * Stop continuous alignment detection
   */
  stopContinuousDetection(): void {
    if (this.detectionInterval) {
      clearInterval(this.detectionInterval);
      this.detectionInterval = null;
    }
    this.isDetecting = false;
    this.emitDebug('info', 'Stopped continuous alignment detection');
  }

  /**
   * Perform single alignment detection
   */
  async detectAlignment(templateId: string, method: string = 'template', cameraId?: string): Promise<AlignmentResult> {
    try {
      this.emitDebug('info', `Invoking alignment detect API: template=${templateId}, method=${method}, camera=${cameraId || 'default'}`);
      const response = await fetch(`${this.baseUrl}/alignment/detect`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          template_id: templateId,
          method: method,
          camera_id: cameraId
        })
      });

      if (!response.ok) {
        this.emitDebug('error', `Alignment API responded with status ${response.status}`);
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const result = await response.json();
      if (result?.success) {
        this.emitDebug('info', `Alignment detection succeeded: ${(result.percent_match ?? 0).toFixed(2)}% match`);
      } else {
        this.emitDebug('warning', `Alignment detection returned failure for ${templateId}`);
      }
      return result;
    } catch (error) {
      console.error('Alignment detection failed:', error);
      this.emitDebug('error', `Alignment detection request failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      return {
        success: false,
        percent_match: 0,
        confidence: 0,
        method_used: method,
        position_offset: [0, 0],
        rotation_offset: 0,
        scale_factor: 1.0,
        instructions: {},
        keypoints_matched: 0,
        processing_time: 0,
        timestamp: new Date().toISOString(),
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Add a new template
   */
  async addTemplate(templateId: string, imageData: string, metadata?: Record<string, any>): Promise<boolean> {
    try {
      this.emitDebug('info', `Uploading alignment template ${templateId}`);
      const response = await fetch(`${this.baseUrl}/alignment/template`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          template_id: templateId,
          image_data: imageData,
          metadata: metadata || {}
        })
      });

      if (response.ok) {
        this.emitDebug('info', `Template ${templateId} saved successfully`);
        return true;
      }

      this.emitDebug('error', `Template upload failed with status ${response.status}`);
      return false;
    } catch (error) {
      console.error('Failed to add template:', error);
      this.emitDebug('error', `Failed to add template ${templateId}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      return false;
    }
  }

  /**
   * Create a template from current camera frame
   */
  async createTemplateFromCurrentFrame(_templateId: string, _metadata?: Record<string, any>): Promise<boolean> {
    try {
      // This would capture the current frame and create a template
      // For now, we'll return false as this needs camera integration
      console.warn('createTemplateFromCurrentFrame not yet implemented - needs camera integration');
      return false;
    } catch (error) {
      console.error('Failed to create template from current frame:', error);
      return false;
    }
  }

  /**
   * Convert backend alignment result to UI format
   */
  convertToUIFormat(result: AlignmentResult): AlignmentData {
    const timestamp = (() => {
      if (!result.timestamp) return new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
      const numeric = Number(result.timestamp)
      if (!Number.isNaN(numeric) && numeric > 1_000_000) {
        return new Date(numeric * 1000).toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
      }
      const parsed = new Date(result.timestamp)
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
      }
      return new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
    })()

    const instructionSource = result.instructions || {}
    const sanitize = (value: unknown, precision = 2) => {
      const numeric = typeof value === 'number' && Number.isFinite(value)
        ? value
        : parseFloat(String(value ?? '0'))
      if (!Number.isFinite(numeric)) {
        return 0
      }
      return parseFloat(numeric.toFixed(precision))
    }

    const moveRight = sanitize(instructionSource.moveRight ?? result.position_offset?.[0])
    const moveUp = sanitize(instructionSource.moveUp ?? -(result.position_offset?.[1] ?? 0))
    const rotate = sanitize(instructionSource.rotateCCW ?? result.rotation_offset)
    const moveCloser = sanitize(instructionSource.moveCloser ?? (result.scale_factor ? (1 - result.scale_factor) * 100 : 0))

    return {
      percentMatch: result.percent_match,
      masterId: this.currentTemplateId || 'Unknown',
      timestamp,
      instructions: {
        moveRight,
        moveUp,
        rotateCCW: rotate,
        moveCloser
      }
    };
  }

  /**
   * Get alignment status based on percentage match
   */
  getAlignmentStatus(percentMatch: number): string {
    if (percentMatch >= 90) return 'EXCELLENT';
    if (percentMatch >= 70) return 'GOOD';
    if (percentMatch >= 50) return 'FAIR';
    return 'POOR';
  }

  /**
   * Check if currently detecting
   */
  isCurrentlyDetecting(): boolean {
    return this.isDetecting;
  }

  /**
   * Get current template ID
   */
  getCurrentTemplateId(): string | null {
    return this.currentTemplateId;
  }

  /**
   * Get current method
   */
  getCurrentMethod(): string {
    return this.currentMethod;
  }
}

// Export singleton instance
export const alignmentService = new AlignmentService();
