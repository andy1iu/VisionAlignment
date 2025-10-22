/**
 * Camera State Management Service
 *
 * Provides centralized, persistent state management for all camera nodes.
 * Ensures state consistency across Factory Pipeline, Camera Dashboard, and Camera Management views.
 *
 * UI-ONLY: This service only manages UI state (game mode, calibration flags).
 * It does NOT modify any backend algorithms or data processing.
 */

interface CameraState {
  cameraId: string
  gameMode: boolean
  isCalibrated: boolean
  templateId?: string
  lastUpdated: number
}

type CameraStateMap = Record<string, CameraState>
type StateChangeListener = (cameraId: string, state: CameraState) => void

class CameraStateService {
  private states: CameraStateMap = {}
  private listeners: StateChangeListener[] = []

  /**
   * Get the current state for a camera
   */
  getState(cameraId: string): CameraState {
    if (!this.states[cameraId]) {
      this.states[cameraId] = {
        cameraId,
        gameMode: false,
        isCalibrated: false,
        lastUpdated: Date.now()
      }
    }
    return { ...this.states[cameraId] }
  }

  /**
   * Update the state for a camera (partial update)
   */
  updateState(cameraId: string, updates: Partial<Omit<CameraState, 'cameraId' | 'lastUpdated'>>): void {
    const currentState = this.getState(cameraId)
    const newState: CameraState = {
      ...currentState,
      ...updates,
      cameraId,
      lastUpdated: Date.now()
    }

    this.states[cameraId] = newState
    this.notifyListeners(cameraId, newState)

    console.log(`[CameraStateService] Updated ${cameraId}:`, updates)
  }

  /**
   * Set Game Mode for a specific camera
   */
  setGameMode(cameraId: string, enabled: boolean): void {
    this.updateState(cameraId, { gameMode: enabled })
  }

  /**
   * Get Game Mode status for a specific camera
   */
  getGameMode(cameraId: string): boolean {
    return this.getState(cameraId).gameMode
  }

  /**
   * Set calibration status for a specific camera
   */
  setCalibrated(cameraId: string, calibrated: boolean, templateId?: string): void {
    this.updateState(cameraId, {
      isCalibrated: calibrated,
      templateId: calibrated ? templateId : undefined
    })
  }

  /**
   * Get calibration status for a specific camera
   */
  isCalibrated(cameraId: string): boolean {
    return this.getState(cameraId).isCalibrated
  }

  /**
   * Subscribe to state changes for any camera
   */
  subscribe(listener: StateChangeListener): () => void {
    this.listeners.push(listener)

    // Return unsubscribe function
    return () => {
      const index = this.listeners.indexOf(listener)
      if (index > -1) {
        this.listeners.splice(index, 1)
      }
    }
  }

  /**
   * Notify all listeners of state change
   */
  private notifyListeners(cameraId: string, state: CameraState): void {
    this.listeners.forEach(listener => {
      try {
        listener(cameraId, state)
      } catch (error) {
        console.error('[CameraStateService] Listener error:', error)
      }
    })
  }

  /**
   * Get all camera states (for debugging)
   */
  getAllStates(): CameraStateMap {
    return { ...this.states }
  }

  /**
   * Clear all states (for testing/reset)
   */
  clearAll(): void {
    this.states = {}
    console.log('[CameraStateService] All states cleared')
  }
}

// Export singleton instance
export const cameraStateService = new CameraStateService()
export type { CameraState }
