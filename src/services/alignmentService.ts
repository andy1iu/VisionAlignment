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

  constructor() {
    this.baseUrl = (import.meta as any).env?.VITE_API_URL || 'http://localhost:8000';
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

      // Start detection loop
      this.detectionInterval = window.setInterval(async () => {
        try {
          const result = await this.detectAlignment(templateId, method);
          if (this.onAlignmentResult) {
            this.onAlignmentResult(result);
          }
        } catch (error) {
          console.error('Detection error:', error);
        }
      }, intervalMs);

      return true;
    } catch (error) {
      console.error('Failed to start continuous detection:', error);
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
  }

  /**
   * Perform single alignment detection
   */
  async detectAlignment(templateId: string, method: string = 'template'): Promise<AlignmentResult> {
    try {
      const response = await fetch(`${this.baseUrl}/alignment/detect`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          template_id: templateId,
          method: method
        })
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Alignment detection failed:', error);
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

      return response.ok;
    } catch (error) {
      console.error('Failed to add template:', error);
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
    return {
      percentMatch: result.percent_match,
      masterId: this.currentTemplateId || 'Unknown',
      timestamp: new Date(parseFloat(result.timestamp) * 1000).toLocaleTimeString('en-US', { 
        hour12: false, 
        hour: '2-digit', 
        minute: '2-digit', 
        second: '2-digit' 
      }),
      instructions: {
        moveRight: result.position_offset[0] || 0,
        moveUp: -(result.position_offset[1] || 0), // Invert Y for UI
        rotateCCW: result.rotation_offset || 0,
        moveCloser: result.scale_factor ? (1 - result.scale_factor) * 100 : 0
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
