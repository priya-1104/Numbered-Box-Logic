class SoundController {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Autoplay guard: will resume on next user interaction
      });
    }

    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.12,
    delay = 0,
    endFreq?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const startTime = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFreq),
        startTime + duration
      );
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  public playStep(): void {
    this.playTone(260, 0.055, 'triangle', 0.06, 0, 190);
  }

  public playPush(): void {
    this.playTone(150, 0.09, 'sawtooth', 0.08, 0, 95);
    this.playTone(220, 0.07, 'triangle', 0.07, 0.015, 160);
  }

  public playBlocked(): void {
    this.playTone(110, 0.09, 'square', 0.06, 0, 75);
  }

  public playMatch(): void {
    this.playTone(523.25, 0.11, 'sine', 0.13, 0);
    this.playTone(659.25, 0.13, 'sine', 0.13, 0.07);
    this.playTone(783.99, 0.18, 'triangle', 0.14, 0.14);
  }

  public playMismatch(): void {
    this.playTone(240, 0.11, 'triangle', 0.09, 0, 185);
    this.playTone(195, 0.14, 'triangle', 0.09, 0.08, 150);
  }

  public playGateShift(isOpen: boolean): void {
    if (isOpen) {
      this.playTone(320, 0.07, 'sine', 0.04, 0, 440);
    } else {
      this.playTone(280, 0.08, 'triangle', 0.045, 0, 190);
    }
  }

  public playWarningTick(): void {
    this.playTone(620, 0.055, 'triangle', 0.04, 0, 520);
  }

  public playDeflect(): void {
    this.playTone(380, 0.07, 'square', 0.055, 0, 240);
    this.playTone(540, 0.06, 'triangle', 0.045, 0.02, 420);
  }

  public playDamage(): void {
    this.playTone(190, 0.16, 'sawtooth', 0.14, 0, 70);
    this.playTone(130, 0.22, 'square', 0.1, 0.06, 55);
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, 'triangle', 0.14, idx * 0.09);
    });
  }

  public playGameOver(): void {
    const notes = [330, 293.66, 246.94, 196];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.24, 'sawtooth', 0.09, idx * 0.12, n * 0.92);
    });
  }

  public playClick(): void {
    this.playTone(480, 0.045, 'sine', 0.06, 0, 560);
  }
}

export const soundFX = new SoundController();
