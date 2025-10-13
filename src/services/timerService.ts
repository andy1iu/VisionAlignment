// Global Timer Service for Camera Auto-Capture
// Maintains timer state across navigation to keep countdown synced

interface TimerState {
  cameraId: string
  templateId: string
  startTime: number
  intervalDuration: number // in milliseconds
  isRunning: boolean
  timerRef: number | null
  countdownRef: number | null
  onCapture: (() => void) | null
}

type TimerCallback = (remainingSeconds: number) => void

class TimerService {
  private timers = new Map<string, TimerState>()
  private countdownCallbacks = new Map<string, Set<TimerCallback>>()

  /**
   * Start or resume a timer for a specific camera
   */
  startTimer(
    cameraId: string,
    templateId: string,
    intervalDuration: number,
    onCapture: () => void
  ): void {
    const key = this.getTimerKey(cameraId, templateId)
    const existingTimer = this.timers.get(key)

    // If timer already exists and is running, update the callback
    if (existingTimer?.isRunning) {
      console.log(`[TimerService] Timer already running for ${key}, updating callback`)
      existingTimer.onCapture = onCapture // Update capture callback
      return
    }

    // If timer exists but was stopped, resume it with new callback
    if (existingTimer && !existingTimer.isRunning) {
      console.log(`[TimerService] Resuming timer for ${key}`)
      existingTimer.isRunning = true
      existingTimer.onCapture = onCapture
      this.scheduleTimers(existingTimer, key)
      return
    }

    // Create new timer
    console.log(`[TimerService] Starting new timer for ${key}`)
    const timerState: TimerState = {
      cameraId,
      templateId,
      startTime: Date.now(),
      intervalDuration,
      isRunning: true,
      timerRef: null,
      countdownRef: null,
      onCapture
    }

    this.timers.set(key, timerState)
    this.scheduleTimers(timerState, key)
  }

  /**
   * Update the capture callback for a running timer
   * Useful when the component remounts with a new callback reference
   */
  updateCallback(cameraId: string, templateId: string, onCapture: () => void): void {
    const key = this.getTimerKey(cameraId, templateId)
    const timer = this.timers.get(key)

    if (timer) {
      console.log(`[TimerService] Updating callback for ${key}`)
      timer.onCapture = onCapture
    }
  }

  /**
   * Stop a timer (but keep its state for resuming)
   */
  stopTimer(cameraId: string, templateId: string): void {
    const key = this.getTimerKey(cameraId, templateId)
    const timer = this.timers.get(key)

    if (!timer) return

    console.log(`[TimerService] Stopping timer for ${key}`)
    this.clearTimerRefs(timer)
    timer.isRunning = false
  }

  /**
   * Reset a timer completely (removes all state)
   */
  resetTimer(cameraId: string, templateId: string): void {
    const key = this.getTimerKey(cameraId, templateId)
    const timer = this.timers.get(key)

    if (!timer) return

    console.log(`[TimerService] Resetting timer for ${key}`)
    this.clearTimerRefs(timer)
    const resetCountdown = Math.ceil(timer.intervalDuration / 1000)
    this.timers.delete(key)

    // Keep any active subscribers so the countdown resumes automatically
    // and notify them so the UI reflects the reset immediately.
    this.notifyCountdownCallbacks(key, resetCountdown)
  }

  /**
   * Get remaining time in seconds for a timer
   */
  getRemainingTime(cameraId: string, templateId: string): number {
    const key = this.getTimerKey(cameraId, templateId)
    const timer = this.timers.get(key)

    if (!timer) return 0

    const elapsed = Date.now() - timer.startTime
    const remainingMs = timer.intervalDuration - (elapsed % timer.intervalDuration)
    return Math.ceil(remainingMs / 1000)
  }

  /**
   * Check if a timer is currently running
   */
  isTimerRunning(cameraId: string, templateId: string): boolean {
    const key = this.getTimerKey(cameraId, templateId)
    return this.timers.get(key)?.isRunning ?? false
  }

  /**
   * Subscribe to countdown updates
   */
  subscribeToCountdown(
    cameraId: string,
    templateId: string,
    callback: TimerCallback
  ): () => void {
    const key = this.getTimerKey(cameraId, templateId)

    if (!this.countdownCallbacks.has(key)) {
      this.countdownCallbacks.set(key, new Set())
    }

    this.countdownCallbacks.get(key)!.add(callback)

    // Immediately send current value
    const remaining = this.getRemainingTime(cameraId, templateId)
    callback(remaining)

    // Return unsubscribe function
    return () => {
      const callbacks = this.countdownCallbacks.get(key)
      if (callbacks) {
        callbacks.delete(callback)
      }
    }
  }

  /**
   * Private: Schedule both the capture timer and countdown timer
   */
  private scheduleTimers(timer: TimerState, key: string): void {
    // Clear any existing timers
    this.clearTimerRefs(timer)

    // Calculate time until next capture
    const elapsed = Date.now() - timer.startTime
    const timeUntilNextCapture = timer.intervalDuration - (elapsed % timer.intervalDuration)

    // Schedule the capture
    timer.timerRef = window.setTimeout(() => {
      console.log(`[TimerService] Triggering capture for ${key}`)

      // Execute capture callback
      if (timer.onCapture) {
        timer.onCapture()
      }

      // Reset start time for next interval
      timer.startTime = Date.now()

      // Schedule next capture
      if (timer.isRunning) {
        this.scheduleTimers(timer, key)
      }
    }, timeUntilNextCapture)

    // Schedule countdown updates every second
    timer.countdownRef = window.setInterval(() => {
      const remaining = this.getRemainingTime(timer.cameraId, timer.templateId)
      this.notifyCountdownCallbacks(key, remaining)
    }, 1000)

    // Immediately notify current countdown
    const remaining = this.getRemainingTime(timer.cameraId, timer.templateId)
    this.notifyCountdownCallbacks(key, remaining)
  }

  /**
   * Private: Clear timer references
   */
  private clearTimerRefs(timer: TimerState): void {
    if (timer.timerRef !== null) {
      clearTimeout(timer.timerRef)
      timer.timerRef = null
    }
    if (timer.countdownRef !== null) {
      clearInterval(timer.countdownRef)
      timer.countdownRef = null
    }
  }

  /**
   * Private: Notify all subscribed callbacks of countdown update
   */
  private notifyCountdownCallbacks(key: string, remaining: number): void {
    const callbacks = this.countdownCallbacks.get(key)
    if (callbacks) {
      callbacks.forEach(callback => callback(remaining))
    }
  }

  /**
   * Private: Generate unique key for timer
   */
  private getTimerKey(cameraId: string, templateId: string): string {
    return `${cameraId}::${templateId}`
  }

  /**
   * Cleanup all timers (useful for cleanup on unmount)
   */
  dispose(): void {
    console.log('[TimerService] Disposing all timers')
    this.timers.forEach(timer => this.clearTimerRefs(timer))
    this.timers.clear()
    this.countdownCallbacks.clear()
  }
}

// Export singleton instance
export const timerService = new TimerService()
