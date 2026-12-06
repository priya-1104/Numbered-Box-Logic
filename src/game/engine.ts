import { soundFX } from './audio';
import { getLevelById } from './levels';
import { renderGameFrame } from './renderer';
import {
  CrateState,
  Direction,
  DynamicGateState,
  FloatingText,
  HudSnapshot,
  LevelConfig,
  MoveSnapshot,
  Particle,
  PatrolHazardState,
  VictorySummary,
} from './types';

export interface EngineCallbacks {
  onHudChange: (snapshot: HudSnapshot) => void;
  onVictory: (summary: VictorySummary) => void;
  onGameOver: (reason: string, hud: HudSnapshot) => void;
}

const DIR_DELTA: Record<Direction, { dx: number; dy: number }> = {
  UP: { dx: 0, dy: -1 },
  DOWN: { dx: 0, dy: 1 },
  LEFT: { dx: -1, dy: 0 },
  RIGHT: { dx: 1, dy: 0 },
};

export class PuzzleEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;

  private level: LevelConfig = getLevelById(1);
  private player = {
    x: 1,
    y: 2,
    renderX: 1,
    renderY: 2,
    facing: 'RIGHT' as Direction,
    squash: 0,
    invulnTimer: 0,
  };
  private lastSafePlayerPos = { x: 1, y: 2 };
  private crates: CrateState[] = [];
  private hazards: PatrolHazardState[] = [];
  private gates: DynamicGateState[] = [];
  private history: MoveSnapshot[] = [];

  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];

  private moves = 0;
  private hearts = 3;
  private levelElapsed = 0;
  private wholeSeconds = 0;
  private totalTime = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private statusMessage: string | null = null;
  private statusTimer = 0;
  private tutorialStep = 0;

  private isPlaying = false;
  private isPaused = false;
  private isAmbient = true;
  private moveCooldown = 0;
  private queuedDir: Direction | null = null;

  private rafId: number | null = null;
  private victoryTimeoutId: number | null = null;
  private lastFrameTime = 0;

  private lastHudHash = '';

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = context;
    this.callbacks = callbacks;
    this.loadLevel(1, true);
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastFrameTime = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      this.update(dt);
      this.draw();

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.victoryTimeoutId !== null) {
      window.clearTimeout(this.victoryTimeoutId);
      this.victoryTimeoutId = null;
    }
  }

  public resize(cssWidth: number, cssHeight: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.floor(cssWidth * dpr));
    this.canvas.height = Math.max(1, Math.floor(cssHeight * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public setAmbientMode(ambient: boolean): void {
    this.isAmbient = ambient;
    if (ambient) {
      this.isPlaying = false;
      this.isPaused = false;
    }
  }

  public loadLevel(levelId: number, ambient = false): void {
    if (this.victoryTimeoutId !== null) {
      window.clearTimeout(this.victoryTimeoutId);
      this.victoryTimeoutId = null;
    }
    this.level = getLevelById(levelId);
    this.isAmbient = ambient;
    this.isPlaying = !ambient;
    this.isPaused = false;

    this.player = {
      x: this.level.playerStart.x,
      y: this.level.playerStart.y,
      renderX: this.level.playerStart.x,
      renderY: this.level.playerStart.y,
      facing: 'RIGHT',
      squash: 0,
      invulnTimer: 0,
    };
    this.lastSafePlayerPos = { ...this.level.playerStart };

    this.crates = this.level.crates.map((c) => ({
      id: c.id,
      x: c.x,
      y: c.y,
      renderX: c.x,
      renderY: c.y,
      squash: 0,
    }));

    this.hazards = this.level.hazards.map((h) => {
      const startPos =
        h.initialPhase && h.initialPhase > 0 ? { ...h.end } : { ...h.start };
      const startDir: 1 | -1 = h.initialPhase && h.initialPhase > 0 ? -1 : 1;
      return {
        ...h,
        x: startPos.x,
        y: startPos.y,
        dir: startDir,
        renderX: startPos.x,
        renderY: startPos.y,
        stepTimer: 0,
        spinAngle: 0,
      };
    });

    this.gates = this.level.gates.map((g) => ({
      ...g,
      isOpen: true,
      isWarning: false,
      phaseProgress: 0,
    }));

    this.history = [];
    this.particles = [];
    this.floatingTexts = [];
    this.moves = 0;
    this.hearts = this.level.maxHearts;
    this.levelElapsed = 0;
    this.wholeSeconds = 0;
    this.shakeTimer = 0;
    this.moveCooldown = 0;
    this.queuedDir = null;
    this.statusMessage = null;
    this.statusTimer = 0;
    this.tutorialStep = 0;

    this.updateGates(0, false);
    this.emitHud(true);
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
  }

  public handleMoveInput(dir: Direction): void {
    if (!this.isPlaying || this.isPaused) return;
    if (this.moveCooldown > 0.02) {
      this.queuedDir = dir;
      return;
    }
    this.executeStep(dir);
  }

  public undo(): void {
    if (!this.isPlaying || this.isPaused || this.history.length === 0) return;
    const snap = this.history.pop();
    if (!snap) return;

    this.player.x = snap.player.x;
    this.player.y = snap.player.y;
    this.player.facing = snap.facing;
    this.lastSafePlayerPos = { ...snap.player };

    for (const saved of snap.crates) {
      const crate = this.crates.find((c) => c.id === saved.id);
      if (crate) {
        crate.x = saved.x;
        crate.y = saved.y;
        crate.squash = 0.45;
      }
    }

    this.moves = snap.moves;
    this.updateTutorialProgress();
    soundFX.playClick();
    this.emitHud(true);
  }

  private executeStep(dir: Direction): void {
    this.player.facing = dir;
    const { dx, dy } = DIR_DELTA[dir];
    const nx = this.player.x + dx;
    const ny = this.player.y + dy;

    // Check wall/obstacle/gate
    if (this.isBlockedForMovement(nx, ny)) {
      this.triggerBump();
      return;
    }

    const crate = this.crates.find((c) => c.x === nx && c.y === ny);
    if (crate) {
      const cx = nx + dx;
      const cy = ny + dy;

      // Crate cannot push through walls, obstacles, closed gates, or other crates
      if (
        this.isBlockedForMovement(cx, cy) ||
        this.crates.some((c) => c.x === cx && c.y === cy)
      ) {
        this.triggerBump();
        this.setStatus('Crate path blocked!');
        return;
      }

      // Save undo snapshot before mutating
      this.pushHistory();

      // If a patrol hazard is on (cx, cy), gently deflect hazard back
      for (const h of this.hazards) {
        if (h.x === cx && h.y === cy) {
          h.dir = (h.dir * -1) as 1 | -1;
          const backX = h.x + (h.axis === 'x' ? h.dir : 0);
          const backY = h.y + (h.axis === 'y' ? h.dir : 0);
          if (!this.isBlockedForMovement(backX, backY)) {
            h.x = backX;
            h.y = backY;
          }
        }
      }

      // Move crate & player
      crate.x = cx;
      crate.y = cy;
      crate.squash = 0.8;

      this.lastSafePlayerPos = { x: this.player.x, y: this.player.y };
      this.player.x = nx;
      this.player.y = ny;
      this.player.squash = 0.7;
      this.moves += 1;
      this.moveCooldown = 0.105;

      this.spawnDust(cx + 0.5, cy + 0.5, 6, '#94A3B8');

      // Check target zone interaction
      const target = this.level.targets.find((t) => t.x === cx && t.y === cy);
      if (target) {
        if (target.id === crate.id) {
          soundFX.playMatch();
          this.spawnMatchBurst(cx + 0.5, cy + 0.5);
          this.spawnFloatingText(cx + 0.5, cy + 0.15, `Pad ${crate.id} Locked!`, '#34D399');
          this.setStatus(`Crate ${crate.id} matched!`);
        } else {
          soundFX.playMismatch();
          this.spawnDust(cx + 0.5, cy + 0.5, 8, '#F87171');
          this.spawnFloatingText(
            cx + 0.5,
            cy + 0.15,
            `Wrong Pad (${crate.id} ≠ ${target.id})`,
            '#FCA5A5'
          );
          this.setStatus(`Crate ${crate.id} needs Pad ${crate.id}!`);
        }
      } else {
        soundFX.playPush();
      }

      this.updateTutorialProgress();
      this.emitHud(true);
      this.checkVictory();
      return;
    }

    // Normal player step
    this.pushHistory();
    this.lastSafePlayerPos = { x: this.player.x, y: this.player.y };
    this.player.x = nx;
    this.player.y = ny;
    this.player.squash = 0.35;
    this.moves += 1;
    this.moveCooldown = 0.09;
    soundFX.playStep();

    this.checkHazardCollision();
    this.updateTutorialProgress();
    this.emitHud(true);
  }

  private pushHistory(): void {
    this.history.push({
      player: { x: this.player.x, y: this.player.y },
      facing: this.player.facing,
      crates: this.crates.map((c) => ({ id: c.id, x: c.x, y: c.y })),
      moves: this.moves,
    });
    if (this.history.length > 250) {
      this.history.shift();
    }
  }

  private isBlockedForMovement(gx: number, gy: number): boolean {
    if (gx < 0 || gy < 0 || gx >= this.level.cols || gy >= this.level.rows) {
      return true;
    }
    const ch = this.level.grid[gy][gx];
    if (ch === '#' || ch === 'O') return true;
    const gate = this.gates.find((g) => g.x === gx && g.y === gy);
    if (gate && !gate.isOpen) return true;
    return false;
  }

  private triggerBump(): void {
    soundFX.playBlocked();
    this.player.squash = 0.65;
    this.shakeTimer = 0.14;
    this.shakeIntensity = 4;
    this.moveCooldown = 0.1;
  }

  private setStatus(msg: string): void {
    this.statusMessage = msg;
    this.statusTimer = 2.6;
  }

  private updateTutorialProgress(): void {
    if (this.level.id === 1) {
      const c1 = this.crates.find((c) => c.id === 1);
      const t1 = this.level.targets.find((t) => t.id === 1);
      if (c1 && t1 && c1.x === t1.x && c1.y === t1.y) {
        this.tutorialStep = 2;
      } else if (this.moves >= 4) {
        this.tutorialStep = 1;
      }
    } else if (this.level.id === 2) {
      const matched = this.getMatchedCount();
      if (matched >= 2) this.tutorialStep = 2;
      else if (matched >= 1 || this.moves >= 8) this.tutorialStep = 1;
    }
  }

  private update(dt: number): void {
    this.totalTime += dt;

    // Smoothly interpolate visual positions at 60fps
    const lerpFactor = 1 - Math.exp(-22 * dt);
    this.player.renderX += (this.player.x - this.player.renderX) * lerpFactor;
    this.player.renderY += (this.player.y - this.player.renderY) * lerpFactor;
    this.player.squash = Math.max(0, this.player.squash - dt * 5);

    for (const c of this.crates) {
      c.renderX += (c.x - c.renderX) * lerpFactor;
      c.renderY += (c.y - c.renderY) * lerpFactor;
      c.squash = Math.max(0, c.squash - dt * 5);
    }

    for (const h of this.hazards) {
      h.renderX += (h.x - h.renderX) * (1 - Math.exp(-16 * dt));
      h.renderY += (h.y - h.renderY) * (1 - Math.exp(-16 * dt));
      h.spinAngle += dt * 7;
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.alpha = 1 - p.life / p.maxLife;
    }

    // Update floating texts
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life += dt;
      ft.y -= dt * 0.55;
      if (ft.life >= ft.maxLife) {
        this.floatingTexts.splice(i, 1);
      }
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    if (this.isPaused) return;

    // Ambient title animation updates hazards & gates gently
    if (this.isAmbient) {
      this.levelElapsed += dt;
      this.updateGates(this.levelElapsed, false);
      this.updateHazards(dt, false);
      if (Math.random() < dt * 2.5) {
        this.spawnDust(
          1 + Math.random() * (this.level.cols - 2),
          1 + Math.random() * (this.level.rows - 2),
          1,
          'rgba(148, 163, 184, 0.5)'
        );
      }
      return;
    }

    if (!this.isPlaying) return;

    // Active gameplay simulation
    this.levelElapsed += dt;
    if (this.player.invulnTimer > 0) {
      this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);
    }

    if (this.statusTimer > 0) {
      this.statusTimer -= dt;
      if (this.statusTimer <= 0) {
        this.statusMessage = null;
        this.emitHud(true);
      }
    }

    if (this.moveCooldown > 0) {
      this.moveCooldown -= dt;
      if (this.moveCooldown <= 0 && this.queuedDir) {
        const nextDir = this.queuedDir;
        this.queuedDir = null;
        this.executeStep(nextDir);
      }
    }

    this.updateGates(this.levelElapsed, true);
    this.updateHazards(dt, true);

    const newWholeSec = Math.floor(this.levelElapsed);
    if (newWholeSec !== this.wholeSeconds) {
      this.wholeSeconds = newWholeSec;
      this.emitHud(false);
    }
  }

  private updateGates(elapsed: number, activePlay: boolean): void {
    for (const gate of this.gates) {
      // Hold gate safely open if a crate rests on it
      const crateOnGate = this.crates.some(
        (c) => c.x === gate.x && c.y === gate.y
      );
      if (crateOnGate) {
        gate.isOpen = true;
        gate.isWarning = false;
        gate.phaseProgress = 0;
        continue;
      }

      const cyclePos = (elapsed + gate.phaseOffset) % gate.cycleDuration;
      const shouldBeOpen = cyclePos < gate.openDuration;
      const wasOpen = gate.isOpen;

      gate.isOpen = shouldBeOpen;
      if (shouldBeOpen) {
        gate.phaseProgress = cyclePos / gate.openDuration;
        gate.isWarning = gate.openDuration - cyclePos <= 0.75;
      } else {
        const closedDur = gate.cycleDuration - gate.openDuration;
        gate.phaseProgress = (cyclePos - gate.openDuration) / closedDur;
        gate.isWarning = false;
      }

      if (activePlay && wasOpen !== gate.isOpen) {
        soundFX.playGateShift(gate.isOpen);
        // If gate snapped shut while player stands on it, nudge player off + 1 damage
        if (!gate.isOpen && this.player.x === gate.x && this.player.y === gate.y) {
          this.nudgePlayerOffGate(gate);
          this.applyHazardDamage('Gate closed on you!');
        }
      }
    }
  }

  private nudgePlayerOffGate(gate: DynamicGateState): void {
    const candidates = [
      this.lastSafePlayerPos,
      { x: gate.x - 1, y: gate.y },
      { x: gate.x + 1, y: gate.y },
      { x: gate.x, y: gate.y - 1 },
      { x: gate.x, y: gate.y + 1 },
      this.level.playerStart,
    ];

    for (const pos of candidates) {
      if (
        !this.isBlockedForMovement(pos.x, pos.y) &&
        !this.crates.some((c) => c.x === pos.x && c.y === pos.y)
      ) {
        this.player.x = pos.x;
        this.player.y = pos.y;
        return;
      }
    }
  }

  private updateHazards(dt: number, activePlay: boolean): void {
    for (const h of this.hazards) {
      h.stepTimer += dt;
      if (h.stepTimer >= h.stepInterval) {
        h.stepTimer -= h.stepInterval;

        const nextX = h.x + (h.axis === 'x' ? h.dir : 0);
        const nextY = h.y + (h.axis === 'y' ? h.dir : 0);

        const outOfBounds =
          nextX < Math.min(h.start.x, h.end.x) ||
          nextX > Math.max(h.start.x, h.end.x) ||
          nextY < Math.min(h.start.y, h.end.y) ||
          nextY > Math.max(h.start.y, h.end.y);

        const blockedByCrate = this.crates.some(
          (c) => c.x === nextX && c.y === nextY
        );
        const blockedByWall = this.isBlockedForMovement(nextX, nextY);

        if (outOfBounds || blockedByCrate || blockedByWall) {
          h.dir = (h.dir * -1) as 1 | -1;
          const revX = h.x + (h.axis === 'x' ? h.dir : 0);
          const revY = h.y + (h.axis === 'y' ? h.dir : 0);
          if (
            !this.crates.some((c) => c.x === revX && c.y === revY) &&
            !this.isBlockedForMovement(revX, revY)
          ) {
            h.x = revX;
            h.y = revY;
          }
        } else {
          h.x = nextX;
          h.y = nextY;
        }
      }
    }

    if (activePlay) {
      this.checkHazardCollision();
    }
  }

  private checkHazardCollision(): void {
    if (this.player.invulnTimer > 0) return;

    const hit = this.hazards.find(
      (h) => h.x === this.player.x && h.y === this.player.y
    );
    if (!hit) return;

    // Knock player back to safe tile if available
    if (
      (this.lastSafePlayerPos.x !== this.player.x ||
        this.lastSafePlayerPos.y !== this.player.y) &&
      !this.isBlockedForMovement(
        this.lastSafePlayerPos.x,
        this.lastSafePlayerPos.y
      ) &&
      !this.crates.some(
        (c) =>
          c.x === this.lastSafePlayerPos.x && c.y === this.lastSafePlayerPos.y
      )
    ) {
      this.player.x = this.lastSafePlayerPos.x;
      this.player.y = this.lastSafePlayerPos.y;
    } else {
      this.player.x = this.level.playerStart.x;
      this.player.y = this.level.playerStart.y;
    }

    this.applyHazardDamage('Caught by Guard Drone!');
  }

  private applyHazardDamage(message: string): void {
    this.hearts = Math.max(0, this.hearts - 1);
    this.player.invulnTimer = 1.4;
    this.shakeTimer = 0.25;
    this.shakeIntensity = 7;

    this.spawnDust(this.player.x + 0.5, this.player.y + 0.5, 14, '#EF4444');
    this.spawnFloatingText(
      this.player.x + 0.5,
      this.player.y + 0.1,
      '-1 Heart!',
      '#FCA5A5'
    );
    this.setStatus(message);

    if (this.hearts <= 0) {
      this.isPlaying = false;
      soundFX.playGameOver();
      this.emitHud(true);
      this.callbacks.onGameOver(message, this.getHudSnapshot());
    } else {
      soundFX.playDamage();
      this.emitHud(true);
    }
  }

  private getMatchedCount(): number {
    let matched = 0;
    for (const target of this.level.targets) {
      const crate = this.crates.find(
        (c) => c.x === target.x && c.y === target.y && c.id === target.id
      );
      if (crate) matched++;
    }
    return matched;
  }

  private computeLiveScore(): number {
    const matched = this.getMatchedCount();
    return matched * 250;
  }

  private computeVictoryScore(): number {
    const base = 1000 * this.level.id;
    const matchedBonus = this.crates.length * 250;
    const moveBonus = Math.max(0, (this.level.parMoves - this.moves) * 25);
    const timeBonus = Math.max(
      0,
      (this.level.parTimeSeconds - this.wholeSeconds) * 12
    );
    const heartBonus = this.hearts * 150;
    return base + matchedBonus + moveBonus + timeBonus + heartBonus;
  }

  private checkVictory(): void {
    if (this.getMatchedCount() < this.level.targets.length) return;

    this.isPlaying = false;
    soundFX.playVictory();

    for (const target of this.level.targets) {
      this.spawnMatchBurst(target.x + 0.5, target.y + 0.5);
    }

    const finalScore = this.computeVictoryScore();
    const summary: VictorySummary = {
      levelId: this.level.id,
      levelTitle: this.level.title,
      score: finalScore,
      moves: this.moves,
      parMoves: this.level.parMoves,
      elapsedSeconds: this.wholeSeconds,
      parTimeSeconds: this.level.parTimeSeconds,
      heartsRemaining: this.hearts,
      maxHearts: this.level.maxHearts,
      isNewBest: false,
      hasNextLevel: this.level.id < 2,
    };

    // Short celebratory delay so player sees final crate lock & particle burst
    this.victoryTimeoutId = window.setTimeout(() => {
      this.victoryTimeoutId = null;
      this.callbacks.onVictory(summary);
    }, 520);
  }

  private spawnDust(
    gx: number,
    gy: number,
    count: number,
    color: string
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.4 + Math.random() * 1.4;
      this.particles.push({
        x: gx,
        y: gy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 2.5 + Math.random() * 3.5,
        color,
        alpha: 1,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.25,
        gravity: 0,
      });
    }
  }

  private spawnMatchBurst(gx: number, gy: number): void {
    const colors = ['#34D399', '#FBBF24', '#38BDF8', '#FFFFFF'];
    for (let i = 0; i < 22; i++) {
      const angle = (i / 22) * Math.PI * 2 + Math.random() * 0.2;
      const speed = 1.2 + Math.random() * 2.8;
      this.particles.push({
        x: gx,
        y: gy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.5,
        radius: 3 + Math.random() * 3.5,
        color: colors[i % colors.length],
        alpha: 1,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.35,
        gravity: 2.2,
      });
    }
  }

  private spawnFloatingText(
    gx: number,
    gy: number,
    text: string,
    color: string
  ): void {
    this.floatingTexts.push({
      x: gx,
      y: gy,
      text,
      color,
      life: 0,
      maxLife: 1.1,
    });
  }

  private draw(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = this.canvas.width / dpr;
    const height = this.canvas.height / dpr;

    const shakeMag =
      this.shakeTimer > 0 ? (this.shakeTimer / 0.25) * this.shakeIntensity : 0;
    const shakeOffset = {
      x: shakeMag > 0 ? (Math.random() * 2 - 1) * shakeMag : 0,
      y: shakeMag > 0 ? (Math.random() * 2 - 1) * shakeMag : 0,
    };

    renderGameFrame(this.ctx, width, height, {
      level: this.level,
      player: this.player,
      crates: this.crates,
      targets: this.level.targets,
      hazards: this.hazards,
      gates: this.gates,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      shakeOffset,
      time: this.totalTime,
      isAmbientPreview: this.isAmbient,
    });
  }

  public getHudSnapshot(): HudSnapshot {
    return {
      levelId: this.level.id,
      levelTitle: this.level.title,
      difficulty: this.level.difficulty,
      score: this.computeLiveScore(),
      moves: this.moves,
      elapsedSeconds: this.wholeSeconds,
      matchedCount: this.getMatchedCount(),
      totalCrates: this.crates.length,
      hearts: this.hearts,
      maxHearts: this.level.maxHearts,
      canUndo: this.history.length > 0,
      statusMessage: this.statusMessage,
      tutorialStep: this.tutorialStep,
    };
  }

  private emitHud(force: boolean): void {
    const snap = this.getHudSnapshot();
    const hash = `${snap.levelId}|${snap.score}|${snap.moves}|${snap.elapsedSeconds}|${snap.matchedCount}|${snap.hearts}|${snap.canUndo}|${snap.statusMessage}|${snap.tutorialStep}`;
    if (force || hash !== this.lastHudHash) {
      this.lastHudHash = hash;
      this.callbacks.onHudChange(snap);
    }
  }
}
