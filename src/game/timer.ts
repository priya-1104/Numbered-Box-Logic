export type TimerStatus = 'IDLE' | 'RUNNING' | 'PAUSED' | 'STOPPED';

/**
 * Deterministic gameplay timer tracking elapsed playing seconds across
 * IDLE -> RUNNING <-> PAUSED -> STOPPED lifecycle states.
 */
export class GameTimer {
  private status: TimerStatus = 'IDLE';
  private elapsedSeconds = 0;
  private wholeSeconds = 0;

  /**
   * Resets elapsed time to zero and returns the timer to IDLE.
   */
  public reset(): void {
    this.status = 'IDLE';
    this.elapsedSeconds = 0;
    this.wholeSeconds = 0;
  }

  /**
   * Starts (or restarts) the timer from 0 seconds when a level begins.
   */
  public start(): void {
    this.status = 'RUNNING';
    this.elapsedSeconds = 0;
    this.wholeSeconds = 0;
  }

  /**
   * Restores and starts the timer from a previously saved elapsed time.
   */
  public startFrom(seconds: number): void {
    const safe =
      Number.isFinite(seconds) && seconds > 0 ? Math.max(0, seconds) : 0;
    this.status = 'RUNNING';
    this.elapsedSeconds = safe;
    this.wholeSeconds = Math.floor(safe);
  }

  /**
   * Pauses the timer without losing accumulated elapsed playing time.
   */
  public pause(): boolean {
    if (this.status !== 'RUNNING') return false;
    this.status = 'PAUSED';
    return true;
  }

  /**
   * Resumes a paused timer from its exact saved elapsed time.
   */
  public resume(): boolean {
    if (this.status !== 'PAUSED') return false;
    this.status = 'RUNNING';
    return true;
  }

  /**
   * Stops the timer when gameplay ends (victory or game over).
   * Once stopped, elapsed time stays frozen until reset() or start().
   */
  public stop(): boolean {
    if (this.status !== 'RUNNING' && this.status !== 'PAUSED') return false;
    this.status = 'STOPPED';
    return true;
  }

  /**
   * Advances elapsed playing time by dtSeconds only while RUNNING.
   * Returns true if the displayed whole-second counter incremented.
   */
  public tick(dtSeconds: number): boolean {
    if (this.status !== 'RUNNING' || !Number.isFinite(dtSeconds) || dtSeconds <= 0) {
      return false;
    }
    this.elapsedSeconds += dtSeconds;
    const nextWhole = Math.floor(this.elapsedSeconds);
    if (nextWhole !== this.wholeSeconds) {
      this.wholeSeconds = nextWhole;
      return true;
    }
    return false;
  }

  public getStatus(): TimerStatus {
    return this.status;
  }

  public getElapsedSeconds(): number {
    return this.elapsedSeconds;
  }

  public getWholeSeconds(): number {
    return this.wholeSeconds;
  }

  public isRunning(): boolean {
    return this.status === 'RUNNING';
  }

  public isPaused(): boolean {
    return this.status === 'PAUSED';
  }

  public isStopped(): boolean {
    return this.status === 'STOPPED';
  }
}

/**
 * Formats elapsed seconds as MM:SS (or H:MM:SS if >= 1 hour).
 */
export function formatElapsedTime(seconds: number): string {
  const safeSeconds = Number.isFinite(seconds)
    ? Math.max(0, Math.floor(seconds))
    : 0;
  const hours = Math.floor(safeSeconds / 3600);
  const mins = Math.floor((safeSeconds % 3600) / 60);
  const secs = safeSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
