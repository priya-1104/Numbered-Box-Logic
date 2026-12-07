export interface AudioPreferences {
  soundEnabled: boolean;
  sfxEnabled: boolean;
  musicEnabled: boolean;
  soundVolume: number; // 0..1
}

type SfxChannel =
  | 'step'
  | 'push'
  | 'blocked'
  | 'match'
  | 'mismatch'
  | 'gate'
  | 'warning'
  | 'deflect'
  | 'damage'
  | 'victory'
  | 'gameover'
  | 'click';

const CHANNEL_COOLDOWN_MS: Record<SfxChannel, number> = {
  step: 55,
  push: 70,
  blocked: 120,
  match: 80,
  mismatch: 140,
  gate: 110,
  warning: 220,
  deflect: 90,
  damage: 250,
  victory: 400,
  gameover: 400,
  click: 45,
};

const MAX_CONCURRENT_SFX_VOICES = 10;

// Calmed dark-synth ambient puzzle progression (C minor / Eb major / Ab major / G sus4 -> G)
const MUSIC_STEPS: Array<{ bass: number; arp: number; pad?: number[] }> = [
  { bass: 130.81, arp: 261.63, pad: [261.63, 311.13, 392.0] },
  { bass: 130.81, arp: 311.13 },
  { bass: 130.81, arp: 392.0 },
  { bass: 130.81, arp: 311.13 },
  { bass: 155.56, arp: 311.13, pad: [233.08, 311.13, 392.0] },
  { bass: 155.56, arp: 392.0 },
  { bass: 155.56, arp: 466.16 },
  { bass: 155.56, arp: 392.0 },
  { bass: 103.83, arp: 261.63, pad: [207.65, 261.63, 311.13] },
  { bass: 103.83, arp: 311.13 },
  { bass: 103.83, arp: 415.3 },
  { bass: 103.83, arp: 311.13 },
  { bass: 98.0, arp: 293.66, pad: [196.0, 293.66, 392.0] },
  { bass: 98.0, arp: 392.0 },
  { bass: 98.0, arp: 349.23 },
  { bass: 98.0, arp: 293.66 },
];

export class SoundController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  private enabled = true; // Master mute/unmute
  private sfxEnabled = true;
  private musicEnabled = true;
  private volume = 0.75; // 0..1
  private stepToggle = 0;

  private lastPlayedAt: Partial<Record<SfxChannel, number>> = {};
  private activeSfxVoices = 0;

  private musicTimerId: number | null = null;
  private musicStepIndex = 0;
  private musicPausedByVisibility = false;
  private musicDuckedUntil = 0;

  public getPreferences(): AudioPreferences {
    return {
      soundEnabled: this.enabled,
      sfxEnabled: this.sfxEnabled,
      musicEnabled: this.musicEnabled,
      soundVolume: this.volume,
    };
  }

  public applyPreferences(prefs: Partial<AudioPreferences>): void {
    if (typeof prefs.soundEnabled === 'boolean') {
      this.enabled = prefs.soundEnabled;
    }
    if (typeof prefs.sfxEnabled === 'boolean') {
      this.sfxEnabled = prefs.sfxEnabled;
    }
    if (typeof prefs.musicEnabled === 'boolean') {
      this.musicEnabled = prefs.musicEnabled;
    }
    if (
      typeof prefs.soundVolume === 'number' &&
      Number.isFinite(prefs.soundVolume)
    ) {
      this.volume = Math.min(1, Math.max(0, prefs.soundVolume));
    }
    this.syncGainNodes();
    this.syncMusicScheduler();
  }

  public setEnabled(enabled: boolean): void {
    this.applyPreferences({ soundEnabled: enabled });
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setSfxEnabled(sfxEnabled: boolean): void {
    this.applyPreferences({ sfxEnabled });
  }

  public isSfxEnabled(): boolean {
    return this.sfxEnabled;
  }

  public setMusicEnabled(musicEnabled: boolean): void {
    this.applyPreferences({ musicEnabled });
    if (musicEnabled && this.enabled) {
      this.ensureContext(true);
    }
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public setVolume(volume: number): void {
    this.applyPreferences({ soundVolume: volume });
  }

  public getVolume(): number {
    return this.volume;
  }

  public setHiddenPaused(hidden: boolean): void {
    this.musicPausedByVisibility = hidden;
    this.syncGainNodes();
    this.syncMusicScheduler();
  }

  public unlockFromGesture(): void {
    if (!this.enabled) return;
    if (!this.sfxEnabled && !this.musicEnabled) return;
    this.ensureContext(true);
    this.syncMusicScheduler();
  }

  private ensureContext(allowForMusic = false): AudioContext | null {
    if (!this.enabled) return null;
    if (!allowForMusic && !this.sfxEnabled) return null;
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.005, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.14, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();

      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);
      this.syncGainNodes();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Autoplay guard: will resume on next user interaction
      });
    }

    return this.ctx;
  }

  private syncGainNodes(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const masterTarget = this.enabled ? this.volume : 0;
    const sfxTarget = this.enabled && this.sfxEnabled ? 1 : 0;
    const isDucked = Date.now() < this.musicDuckedUntil;
    const musicTarget =
      this.enabled && this.musicEnabled && !this.musicPausedByVisibility
        ? isDucked
          ? 0.08
          : 0.28
        : 0;

    this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.025);
    this.sfxGain.gain.setTargetAtTime(sfxTarget, now, 0.02);
    this.musicGain.gain.setTargetAtTime(musicTarget, now, 0.08);
  }

  private syncMusicScheduler(): void {
    if (typeof window === 'undefined') return;
    const shouldRun =
      this.enabled && this.musicEnabled && !this.musicPausedByVisibility;

    if (!shouldRun) {
      if (this.musicTimerId !== null) {
        window.clearInterval(this.musicTimerId);
        this.musicTimerId = null;
      }
      return;
    }

    if (this.musicTimerId !== null) return;

    this.musicTimerId = window.setInterval(() => {
      this.tickMusic();
    }, 300);
  }

  private tickMusic(): void {
    if (!this.enabled || !this.musicEnabled || this.musicPausedByVisibility) {
      return;
    }
    if (!this.ctx || this.ctx.state !== 'running' || !this.musicGain) {
      return;
    }

    this.syncGainNodes();

    const step = MUSIC_STEPS[this.musicStepIndex % MUSIC_STEPS.length];
    this.musicStepIndex = (this.musicStepIndex + 1) % MUSIC_STEPS.length;

    const now = this.ctx.currentTime;

    // Soft warm bass pulse
    this.scheduleMusicTone(step.bass, 0.25, 'triangle', 0.16, now);

    // Gentle filtered arpeggio bell
    this.scheduleMusicTone(step.arp, 0.22, 'sine', 0.11, now + 0.02);

    // Subtle atmospheric pad on chord changes
    if (step.pad) {
      for (const freq of step.pad) {
        this.scheduleMusicTone(freq, 1.1, 'sine', 0.055, now);
      }
    }
  }

  private scheduleMusicTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    peakGain: number,
    startTime: number
  ): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1150, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.03);
  }

  public canPlayChannel(
    channel: SfxChannel,
    nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()
  ): boolean {
    if (!this.enabled || !this.sfxEnabled) return false;
    const minGap = CHANNEL_COOLDOWN_MS[channel] ?? 50;
    const prev = this.lastPlayedAt[channel] ?? -Infinity;
    if (nowMs - prev < minGap) {
      return false;
    }
    this.lastPlayedAt[channel] = nowMs;
    return true;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.12,
    delay = 0,
    endFreq?: number
  ): void {
    if (!this.enabled || !this.sfxEnabled) return;
    if (this.activeSfxVoices >= MAX_CONCURRENT_SFX_VOICES) return;

    const ctx = this.ensureContext(false);
    if (!ctx || !this.sfxGain) return;

    this.syncMusicScheduler();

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
    gain.connect(this.sfxGain);

    this.activeSfxVoices += 1;
    osc.onended = () => {
      this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
      osc.disconnect();
      gain.disconnect();
    };

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private duckMusicTemporarily(ms: number): void {
    this.musicDuckedUntil = Date.now() + ms;
    this.syncGainNodes();
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        this.syncGainNodes();
      }, ms + 25);
    }
  }

  public playStep(): void {
    if (!this.canPlayChannel('step')) return;
    this.stepToggle = 1 - this.stepToggle;
    const base = this.stepToggle === 0 ? 255 : 285;
    this.playTone(base, 0.05, 'triangle', 0.065, 0, 185);
  }

  public playPush(): void {
    if (!this.canPlayChannel('push')) return;
    this.playTone(145, 0.095, 'sawtooth', 0.08, 0, 90);
    this.playTone(230, 0.075, 'triangle', 0.07, 0.015, 165);
  }

  public playBlocked(): void {
    if (!this.canPlayChannel('blocked')) return;
    this.playTone(115, 0.09, 'square', 0.065, 0, 72);
  }

  public playMatch(): void {
    if (!this.canPlayChannel('match')) return;
    this.playTone(523.25, 0.11, 'sine', 0.13, 0);
    this.playTone(659.25, 0.13, 'sine', 0.13, 0.065);
    this.playTone(783.99, 0.17, 'triangle', 0.14, 0.13);
    this.playTone(1046.5, 0.2, 'sine', 0.1, 0.19);
  }

  public playMismatch(): void {
    if (!this.canPlayChannel('mismatch')) return;
    this.playTone(250, 0.11, 'sawtooth', 0.07, 0, 185);
    this.playTone(185, 0.15, 'triangle', 0.09, 0.085, 138);
  }

  public playGateShift(isOpen: boolean): void {
    if (!this.canPlayChannel('gate')) return;
    if (isOpen) {
      this.playTone(320, 0.07, 'sine', 0.04, 0, 440);
    } else {
      this.playTone(280, 0.08, 'triangle', 0.045, 0, 190);
    }
  }

  public playWarningTick(): void {
    if (!this.canPlayChannel('warning')) return;
    this.playTone(620, 0.055, 'triangle', 0.04, 0, 520);
  }

  public playDeflect(): void {
    if (!this.canPlayChannel('deflect')) return;
    this.playTone(380, 0.07, 'square', 0.055, 0, 240);
    this.playTone(540, 0.06, 'triangle', 0.045, 0.02, 420);
  }

  public playDamage(): void {
    if (!this.canPlayChannel('damage')) return;
    this.playTone(190, 0.16, 'sawtooth', 0.14, 0, 70);
    this.playTone(130, 0.22, 'square', 0.1, 0.06, 55);
  }

  public playVictory(): void {
    if (!this.canPlayChannel('victory')) return;
    this.duckMusicTemporarily(900);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.24, 'triangle', 0.14, idx * 0.085);
    });
    this.playTone(1318.51, 0.34, 'sine', 0.1, 0.32);
  }

  public playGameOver(): void {
    if (!this.canPlayChannel('gameover')) return;
    this.duckMusicTemporarily(950);
    const notes = [329.63, 293.66, 246.94, 196.0];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.24, 'sawtooth', 0.085, idx * 0.12, n * 0.92);
    });
  }

  public playClick(): void {
    if (!this.canPlayChannel('click')) return;
    this.playTone(480, 0.042, 'sine', 0.055, 0, 560);
  }
}

export const soundFX = new SoundController();
