import { soundFX } from './audio';
import { GAME_CONFIG } from './config';
import { GameEventBus } from './events';
import {
  computeBoardMetrics,
  findPlayerPath,
  getCratePushOptions,
  pixelToGridCell,
  validateCrateSelection,
} from './grid';
import {
  computeNextMoveHint,
  getHintLimitForDifficulty,
} from './hints';
import { getLevelById, hasNextLevel } from './levels';
import {
  validateAndPlanMove,
  validateBoardStateConsistency,
  validatePathDestination,
  validateUndoSnapshot,
} from './moveValidator';
import {
  createDynamicGateStates,
  createMovingObstacleStates,
  createPatrolHazardStates,
  detectObstaclePlayerCollision,
  getObstacleDifficultyProfile,
  ObstacleDifficultyProfile,
  updateMovingObstaclesState,
  updatePatrolDronesState,
  updateTimedGatesState,
} from './obstacles';
import { renderGameFrame } from './renderer';
import {
  computeLiveScore,
  computeStarRating,
  computeVictoryScore,
  computeVictoryScoreBreakdown,
  countMatchedCrates,
  isCellBlocked,
  isLevelCompleted,
  validateLevelRules,
  validatePlayerAction,
} from './rules';
import { GameTimer } from './timer';
import {
  ActiveHint,
  CrateState,
  Direction,
  DynamicGateState,
  FloatingText,
  GridPos,
  HudSnapshot,
  InvalidSelectionFlash,
  LevelConfig,
  MoveSnapshot,
  MovingObstacleState,
  Particle,
  PatrolHazardState,
  SavedLevelSession,
  TileRingEffect,
  VictorySummary,
} from './types';

export interface EngineCallbacks {
  onHudChange: (snapshot: HudSnapshot) => void;
  onVictory: (summary: VictorySummary) => void;
  onGameOver: (reason: string, hud: HudSnapshot) => void;
  onSessionChange?: (session: SavedLevelSession | null) => void;
}

export class PuzzleEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;
  private eventBus = new GameEventBus();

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
  private movingObstacles: MovingObstacleState[] = [];
  private difficultyProfile: ObstacleDifficultyProfile =
    getObstacleDifficultyProfile(this.level);
  private history: MoveSnapshot[] = [];

  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private rings: TileRingEffect[] = [];

  private moves = 0;
  private hearts = 3;
  private gameTimer = new GameTimer();
  private ambientElapsed = 0;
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
  private autoPath: Direction[] = [];
  private hoveredCell: GridPos | null = null;
  private selectedCrateId: number | null = null;
  private invalidFlash: InvalidSelectionFlash | null = null;
  private activeHint: ActiveHint | null = null;
  private hintsRemaining = 0;
  private maxHints = 0;

  private rafId: number | null = null;
  private victoryTimeoutId: number | null = null;
  private victoryAnimElapsed = 0;
  private victorySecondWaveDone = false;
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
      const dt = Math.min(Math.max(rawDt, 0), GAME_CONFIG.maxDeltaSeconds);

      this.update(dt);
      this.draw();

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public getEventBus(): GameEventBus {
    return this.eventBus;
  }

  public getCurrentLevel(): LevelConfig {
    return this.level;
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
    this.eventBus.clear();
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
      this.gameTimer.reset();
    }
  }

  public loadLevel(levelOrId: number | LevelConfig, ambient = false): void {
    if (this.victoryTimeoutId !== null) {
      window.clearTimeout(this.victoryTimeoutId);
      this.victoryTimeoutId = null;
    }
    this.victoryAnimElapsed = 0;
    this.victorySecondWaveDone = false;
    const candidate =
      typeof levelOrId === 'number' ? getLevelById(levelOrId) : levelOrId;
    const validation = validateLevelRules(candidate);
    if (!validation.valid) {
      throw new Error(
        `Invalid level configuration for Level ${candidate.id}: ${validation.errors.join(' ')}`
      );
    }
    this.level = candidate;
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
      selectLift: 0,
      wobble: 0,
      matchGlow: 0,
    }));

    this.hazards = createPatrolHazardStates(this.level);
    this.gates = createDynamicGateStates(this.level);
    this.movingObstacles = createMovingObstacleStates(this.level);
    this.difficultyProfile = getObstacleDifficultyProfile(this.level);

    this.history = [];
    this.particles = [];
    this.floatingTexts = [];
    this.rings = [];
    this.moves = 0;
    this.hearts = this.level.maxHearts;
    this.ambientElapsed = 0;
    if (ambient) {
      this.gameTimer.reset();
    } else {
      this.gameTimer.start();
    }
    this.shakeTimer = 0;
    this.moveCooldown = 0;
    this.queuedDir = null;
    this.autoPath = [];
    this.hoveredCell = null;
    this.selectedCrateId = null;
    this.invalidFlash = null;
    this.activeHint = null;
    this.maxHints = getHintLimitForDifficulty(this.level.difficulty);
    this.hintsRemaining = ambient ? 0 : this.maxHints;
    this.statusMessage = null;
    this.statusTimer = 0;
    this.tutorialStep = 0;

    this.updateGates(0, 0, false);
    const initCheck = validateBoardStateConsistency(
      this.level,
      this.player,
      this.crates,
      this.gates,
      this.movingObstacles
    );
    if (!initCheck.consistent) {
      throw new Error(
        `Inconsistent initial board state for Level ${this.level.id}: ${initCheck.errors.join(' ')}`
      );
    }
    this.eventBus.emit('level:started', { levelId: this.level.id, ambient });
    if (!ambient) {
      this.eventBus.emit('timer:started', { levelId: this.level.id });
      this.callbacks.onSessionChange?.(null);
    }
    this.emitHud(true);
  }

  public exportSession(): SavedLevelSession | null {
    if (!this.isPlaying || this.isAmbient || this.hearts <= 0) {
      return null;
    }
    if (isLevelCompleted(this.level, this.crates)) {
      return null;
    }
    const elapsedSeconds = this.gameTimer.getElapsedSeconds();
    if (
      this.moves === 0 &&
      Math.floor(elapsedSeconds) < 1 &&
      this.hintsRemaining === this.maxHints &&
      this.hearts === this.level.maxHearts
    ) {
      return null;
    }

    return {
      levelId: this.level.id,
      levelConfig: this.level,
      player: {
        x: this.player.x,
        y: this.player.y,
        facing: this.player.facing,
      },
      crates: this.crates.map((c) => ({ id: c.id, x: c.x, y: c.y })),
      moves: this.moves,
      hearts: this.hearts,
      elapsedSeconds,
      hintsRemaining: this.hintsRemaining,
      history: this.history.map((snap) => ({
        player: { ...snap.player },
        facing: snap.facing,
        crates: snap.crates.map((c) => ({ ...c })),
        moves: snap.moves,
      })),
      savedAt: Date.now(),
    };
  }

  public restoreSession(session: SavedLevelSession): boolean {
    if (this.victoryTimeoutId !== null) {
      window.clearTimeout(this.victoryTimeoutId);
      this.victoryTimeoutId = null;
    }
    this.victoryAnimElapsed = 0;
    this.victorySecondWaveDone = false;
    const levelValidation = validateLevelRules(session.levelConfig);
    if (!levelValidation.valid) return false;

    const openGates = session.levelConfig.gates.map((g) => ({
      x: g.x,
      y: g.y,
      isOpen: true,
    }));
    const boardCheck = validateBoardStateConsistency(
      session.levelConfig,
      session.player,
      session.crates,
      openGates
    );
    if (!boardCheck.consistent) return false;
    if (isLevelCompleted(session.levelConfig, session.crates)) return false;
    if (session.hearts <= 0 || session.hearts > session.levelConfig.maxHearts) {
      return false;
    }

    this.level = session.levelConfig;
    this.isAmbient = false;
    this.isPlaying = true;
    this.isPaused = false;

    this.player = {
      x: session.player.x,
      y: session.player.y,
      renderX: session.player.x,
      renderY: session.player.y,
      facing: session.player.facing,
      squash: 0,
      invulnTimer: 0,
    };
    this.lastSafePlayerPos = { x: session.player.x, y: session.player.y };

    this.crates = session.crates.map((c) => ({
      id: c.id,
      x: c.x,
      y: c.y,
      renderX: c.x,
      renderY: c.y,
      squash: 0,
      selectLift: 0,
      wobble: 0,
      matchGlow: 0,
    }));

    this.hazards = createPatrolHazardStates(this.level);
    this.gates = createDynamicGateStates(this.level);
    this.movingObstacles = createMovingObstacleStates(this.level);
    this.difficultyProfile = getObstacleDifficultyProfile(this.level);

    const occupiedByEntity = (gx: number, gy: number) =>
      (gx === session.player.x && gy === session.player.y) ||
      this.crates.some((c) => c.x === gx && c.y === gy);

    for (const h of this.hazards) {
      if (occupiedByEntity(h.x, h.y)) {
        const alt =
          h.x === h.start.x && h.y === h.start.y ? h.end : h.start;
        if (!occupiedByEntity(alt.x, alt.y)) {
          h.x = alt.x;
          h.y = alt.y;
          h.renderX = alt.x;
          h.renderY = alt.y;
          h.dir = (h.dir * -1) as 1 | -1;
        }
      }
    }

    for (const obs of this.movingObstacles) {
      if (occupiedByEntity(obs.x, obs.y)) {
        const safeIdx = obs.waypoints.findIndex(
          (wp) =>
            !occupiedByEntity(wp.x, wp.y) &&
            !this.movingObstacles.some(
              (other) => other.id !== obs.id && other.x === wp.x && other.y === wp.y
            )
        );
        if (safeIdx !== -1) {
          const wp = obs.waypoints[safeIdx];
          obs.waypointIndex = safeIdx;
          obs.x = wp.x;
          obs.y = wp.y;
          obs.renderX = wp.x;
          obs.renderY = wp.y;
        }
      }
    }

    if (this.hazards.length > 0 || this.movingObstacles.length > 0) {
      this.player.invulnTimer = 0.85;
    }

    this.history = session.history.map((snap) => ({
      player: { ...snap.player },
      facing: snap.facing,
      crates: snap.crates.map((c) => ({ ...c })),
      moves: snap.moves,
    }));
    this.particles = [];
    this.floatingTexts = [];
    this.rings = [];
    this.moves = session.moves;
    this.hearts = session.hearts;
    this.ambientElapsed = 0;
    this.gameTimer.startFrom(session.elapsedSeconds);
    this.shakeTimer = 0;
    this.moveCooldown = 0;
    this.queuedDir = null;
    this.autoPath = [];
    this.hoveredCell = null;
    this.selectedCrateId = null;
    this.invalidFlash = null;
    this.activeHint = null;
    this.maxHints = getHintLimitForDifficulty(this.level.difficulty);
    this.hintsRemaining = Math.min(this.maxHints, Math.max(0, session.hintsRemaining));
    this.statusMessage = `Resumed Level ${this.level.id} progress`;
    this.statusTimer = 2.8;

    this.updateGates(this.gameTimer.getElapsedSeconds(), 0, false);
    this.updateTutorialProgress();
    this.eventBus.emit('level:started', { levelId: this.level.id, ambient: false });
    this.eventBus.emit('timer:started', { levelId: this.level.id });
    this.emitHud(true);
    return true;
  }

  private getActionGuardState() {
    return {
      isPlaying: this.isPlaying,
      isPaused: this.isPaused,
      canUndo: this.history.length > 0,
      hasSelection: this.selectedCrateId !== null,
      hintsRemaining: this.hintsRemaining,
    };
  }

  public requestHint(): void {
    if (!this.isPlaying || this.isPaused) return;

    // If an active hint is still on-screen and crates haven't changed, refresh without charging again
    const crateStateSig = [...this.crates]
      .sort((a, b) => a.id - b.id)
      .map((c) => `${c.id}:${c.x},${c.y}`)
      .join(';');
    if (
      this.activeHint &&
      this.activeHint.boardKey.endsWith(`|${crateStateSig}`)
    ) {
      this.activeHint.life = 0;
      this.setStatus(this.activeHint.message, 6.0);
      soundFX.playClick();
      this.emitHud(true);
      return;
    }

    const check = validatePlayerAction('HINT', this.getActionGuardState());
    if (!check.allowed) {
      soundFX.playBlocked();
      this.setStatus(
        `No hints remaining (${this.level.difficulty} allows ${this.maxHints} per attempt).`,
        3.2
      );
      this.eventBus.emit('hint:rejected', {
        reason: check.reason ?? 'NO_HINTS_REMAINING',
      });
      this.emitHud(true);
      return;
    }

    const hint = computeNextMoveHint(
      this.level,
      { x: this.player.x, y: this.player.y },
      this.crates,
      this.gates
    );

    if (hint.kind === 'ALREADY_SOLVED') {
      this.setStatus(hint.message, 3.0);
      this.emitHud(true);
      return;
    }

    this.hintsRemaining = Math.max(0, this.hintsRemaining - 1);
    this.activeHint = {
      kind: hint.kind,
      crateId: hint.crateId,
      dir: hint.dir,
      standAt: hint.standAt,
      pushTo: hint.pushTo,
      message: hint.message,
      boardKey: hint.boardKey,
      life: 0,
      maxLife: 8.5,
    };

    const hintCrate = this.crates.find((c) => c.id === hint.crateId);
    if (hintCrate) {
      this.spawnFloatingText(
        hintCrate.x + 0.5,
        hintCrate.y + 0.12,
        hint.kind === 'RECOVERY' ? 'Undo!' : 'Hint',
        hint.kind === 'RECOVERY' ? '#FB7185' : '#FBBF24'
      );
    }

    soundFX.playClick();
    this.setStatus(hint.message, 6.5);
    this.eventBus.emit('hint:used', {
      crateId: hint.crateId,
      dir: hint.dir,
      hintsRemaining: this.hintsRemaining,
    });
    this.callbacks.onSessionChange?.(this.exportSession());
    this.emitHud(true);
  }

  public setPaused(paused: boolean): void {
    const check = validatePlayerAction(
      paused ? 'PAUSE' : 'RESUME',
      this.getActionGuardState()
    );
    if (!check.allowed) return;
    this.isPaused = paused;
    if (paused) {
      if (this.gameTimer.pause()) {
        this.eventBus.emit('timer:paused', {
          elapsedSeconds: this.gameTimer.getWholeSeconds(),
        });
      }
      this.callbacks.onSessionChange?.(this.exportSession());
    } else {
      if (this.gameTimer.resume()) {
        this.eventBus.emit('timer:resumed', {
          elapsedSeconds: this.gameTimer.getWholeSeconds(),
        });
      }
    }
    this.emitHud(true);
  }

  public handleMoveInput(dir: Direction): void {
    const check = validatePlayerAction('MOVE', this.getActionGuardState());
    if (!check.allowed) return;
    this.autoPath = [];
    if (this.moveCooldown > 0.02) {
      this.queuedDir = dir;
      return;
    }
    this.executeStep(dir);
  }

  public clearPointerHover(): void {
    this.hoveredCell = null;
  }

  public handlePointerMove(clientX: number, clientY: number): boolean {
    if (!this.isPlaying || this.isPaused) {
      this.hoveredCell = null;
      return false;
    }
    const cell = this.clientPointToCell(clientX, clientY);
    this.hoveredCell = cell;
    if (!cell) return false;

    const ch = this.level.grid[cell.y]?.[cell.x];
    return ch !== '#' && ch !== 'O';
  }

  public deselectCrate(): void {
    const check = validatePlayerAction(
      'DESELECT_BOX',
      this.getActionGuardState()
    );
    if (!check.allowed) return;
    const prevId = this.selectedCrateId!;
    this.selectedCrateId = null;
    soundFX.playClick();
    this.setStatus(`Box ${prevId} deselected`);
    this.eventBus.emit('crate:deselected', { crateId: prevId });
    this.emitHud(true);
  }

  private triggerInvalidSelection(
    x: number,
    y: number,
    floatLabel: string,
    statusMsg: string,
    reason: string
  ): void {
    this.invalidFlash = { x, y, life: 0, maxLife: 0.34 };
    this.shakeTimer = 0.11;
    this.shakeIntensity = 3;
    const crateHere = this.crates.find((c) => c.x === x && c.y === y);
    if (crateHere) {
      crateHere.wobble = 1;
    }
    this.spawnTileRing(x + 0.5, y + 0.5, '#EF4444', 0.7, 0.28);
    soundFX.playBlocked();
    this.spawnFloatingText(x + 0.5, y + 0.15, floatLabel, '#FCA5A5');
    this.setStatus(statusMsg);
    this.eventBus.emit('selection:rejected', {
      position: { x, y },
      reason,
    });
    this.emitHud(true);
  }

  public handlePointerClick(clientX: number, clientY: number): void {
    const check = validatePlayerAction('SELECT_BOX', this.getActionGuardState());
    if (!check.allowed) return;
    const cell = this.clientPointToCell(clientX, clientY);
    if (!cell) {
      this.deselectCrate();
      return;
    }

    // 1. If a crate is selected, check if user clicked one of its green push direction targets
    if (this.selectedCrateId !== null) {
      const selectedCrate = this.crates.find(
        (c) => c.id === this.selectedCrateId
      );
      if (selectedCrate) {
        const pushOptions = getCratePushOptions(
          this.level,
          { x: this.player.x, y: this.player.y },
          selectedCrate,
          this.crates,
          this.gates,
          this.movingObstacles
        );
        const chosen = pushOptions.find(
          (opt) =>
            opt.reachable &&
            opt.pushTo.x === cell.x &&
            opt.pushTo.y === cell.y
        );
        if (chosen) {
          const walk = findPlayerPath(
            this.level,
            { x: this.player.x, y: this.player.y },
            chosen.standAt,
            this.crates,
            this.gates,
            this.movingObstacles
          );
          if (walk !== null) {
            this.queuedDir = null;
            this.autoPath = [...walk, chosen.dir];
            return;
          }
        }
      }
    }

    // 2. Check if user clicked a numbered box (crate) -> select or deselect with rule validation
    const clickedCrate = this.crates.find(
      (c) => c.x === cell.x && c.y === cell.y
    );
    if (clickedCrate) {
      if (this.selectedCrateId === clickedCrate.id) {
        this.deselectCrate();
        return;
      }

      const validation = validateCrateSelection(
        this.level,
        { x: this.player.x, y: this.player.y },
        clickedCrate,
        this.crates,
        this.gates,
        this.movingObstacles
      );

      if (!validation.allowed) {
        if (this.selectedCrateId !== null) {
          const prevId = this.selectedCrateId;
          this.selectedCrateId = null;
          this.eventBus.emit('crate:deselected', { crateId: prevId });
        }
        const floatLabel =
          validation.reason === 'LOCKED_ON_TARGET'
            ? 'Locked!'
            : validation.reason === 'CRATE_BLOCKED'
              ? 'Blocked!'
              : 'Unreachable!';
        this.triggerInvalidSelection(
          clickedCrate.x,
          clickedCrate.y,
          floatLabel,
          validation.message,
          validation.reason
        );
        return;
      }

      this.selectedCrateId = clickedCrate.id;
      clickedCrate.squash = Math.max(clickedCrate.squash, 0.35);
      this.spawnTileRing(
        clickedCrate.x + 0.5,
        clickedCrate.y + 0.5,
        '#FFFFFF',
        0.74,
        0.26
      );
      soundFX.playClick();
      this.setStatus(
        `Box ${clickedCrate.id} selected — tap a green arrow to push or click again to deselect`
      );
      this.eventBus.emit('crate:selected', {
        crateId: clickedCrate.id,
        pushOptionsCount: validation.reachableOptions.length,
      });
      this.emitHud(true);
      return;
    }

    // Clear active selection when clicking another board tile
    if (this.selectedCrateId !== null) {
      const prevId = this.selectedCrateId;
      this.selectedCrateId = null;
      this.eventBus.emit('crate:deselected', { crateId: prevId });
    }

    // 3 & 4. Validate walkable floor/pad/open-gate tile & shortest path
    const pathResult = validatePathDestination(
      this.level,
      { x: this.player.x, y: this.player.y },
      cell,
      this.crates,
      this.gates,
      this.movingObstacles
    );
    if (pathResult.valid) {
      if (pathResult.path.length > 0) {
        this.queuedDir = null;
        this.autoPath = pathResult.path;
      }
      this.emitHud(true);
    } else {
      this.triggerInvalidSelection(
        cell.x,
        cell.y,
        pathResult.floatLabel,
        pathResult.statusMessage,
        pathResult.reason
      );
    }
  }

  private clientPointToCell(clientX: number, clientY: number): GridPos | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const metrics = computeBoardMetrics(
      rect.width,
      rect.height,
      this.level.cols,
      this.level.rows
    );
    return pixelToGridCell(x, y, metrics, this.level.cols, this.level.rows);
  }

  public undo(): void {
    const check = validatePlayerAction('UNDO', this.getActionGuardState());
    if (!check.allowed) return;
    this.autoPath = [];
    this.queuedDir = null;

    const snap = this.history[this.history.length - 1];
    if (!snap) return;

    const undoCheck = validateUndoSnapshot(
      this.level,
      snap,
      this.gates,
      this.movingObstacles
    );
    if (!undoCheck.valid) {
      this.triggerInvalidSelection(
        undoCheck.blockedAt.x,
        undoCheck.blockedAt.y,
        'Blocked!',
        undoCheck.statusMessage,
        'UNDO_BLOCKED_BY_OBSTACLE'
      );
      return;
    }

    this.history.pop();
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

    this.updateGates(this.gameTimer.getElapsedSeconds(), 0, false);

    if (this.selectedCrateId !== null) {
      const prevId = this.selectedCrateId;
      this.selectedCrateId = null;
      this.eventBus.emit('crate:deselected', { crateId: prevId });
    }
    this.activeHint = null;
    this.moves = snap.moves;
    this.updateTutorialProgress();
    soundFX.playClick();
    this.callbacks.onSessionChange?.(this.exportSession());
    this.emitHud(true);
  }

  private executeStep(dir: Direction): void {
    this.player.facing = dir;
    const plan = validateAndPlanMove({
      level: this.level,
      playerPos: { x: this.player.x, y: this.player.y },
      crates: this.crates,
      gates: this.gates,
      movingObstacles: this.movingObstacles,
      dir,
      isPlaying: this.isPlaying,
      isPaused: this.isPaused,
    });

    if (!plan.valid) {
      this.autoPath = [];
      this.queuedDir = null;
      this.triggerBump();
      if (plan.shouldFlash) {
        this.invalidFlash = {
          x: plan.blockedAt.x,
          y: plan.blockedAt.y,
          life: 0,
          maxLife: 0.3,
        };
        this.spawnTileRing(
          plan.blockedAt.x + 0.5,
          plan.blockedAt.y + 0.5,
          '#EF4444',
          0.66,
          0.25
        );
      }
      const hasRecentFloat = this.floatingTexts.some(
        (ft) =>
          ft.life < 0.3 &&
          Math.abs(ft.x - (plan.blockedAt.x + 0.5)) < 0.2 &&
          Math.abs(ft.y - (plan.blockedAt.y + 0.15)) < 0.5
      );
      if (!hasRecentFloat) {
        this.spawnFloatingText(
          plan.blockedAt.x + 0.5,
          plan.blockedAt.y + 0.15,
          plan.floatLabel,
          '#FCA5A5'
        );
      }
      this.setStatus(plan.statusMessage);
      this.eventBus.emit('action:blocked', {
        direction: dir,
        position: plan.blockedAt,
        reason: plan.reason,
      });
      this.emitHud(true);
      return;
    }

    const prevPos = { x: this.player.x, y: this.player.y };
    this.pushHistory();

    if (plan.kind === 'PUSH') {
      const crate = this.crates.find((c) => c.id === plan.crateId);
      if (!crate) {
        this.rollbackLastSnapshot();
        return;
      }

      const {
        nextPlayer,
        crateFrom,
        crateTo,
        targetId,
        isMatch,
        isCornerDeadlock,
        feedback,
      } = plan;

      // Apply atomic state transition
      crate.x = crateTo.x;
      crate.y = crateTo.y;
      crate.squash = 0.8;
      this.activeHint = null;

      this.lastSafePlayerPos = prevPos;
      this.player.x = nextPlayer.x;
      this.player.y = nextPlayer.y;
      this.player.squash = 0.7;
      this.moves += 1;
      this.moveCooldown = GAME_CONFIG.pushCooldownSeconds;

      // Update gate-hold state before post-commit invariant verification
      this.updateGates(this.gameTimer.getElapsedSeconds(), 0, false);

      const postCheck = validateBoardStateConsistency(
        this.level,
        this.player,
        this.crates,
        this.gates,
        this.movingObstacles
      );
      if (!postCheck.consistent) {
        this.rollbackLastSnapshot();
        this.triggerInvalidSelection(
          crateTo.x,
          crateTo.y,
          'Blocked!',
          'Move rejected to maintain consistent board state.',
          'STATE_INCONSISTENT'
        );
        return;
      }

      // Gently deflect patrol hazard if a crate is pushed onto its tile (staying inside patrol track and clear of crates/obstacles)
      for (const h of this.hazards) {
        if (h.x === crateTo.x && h.y === crateTo.y) {
          h.dir = (h.dir * -1) as 1 | -1;
          const backX = h.x + (h.axis === 'x' ? h.dir : 0);
          const backY = h.y + (h.axis === 'y' ? h.dir : 0);
          const inTrack =
            backX >= Math.min(h.start.x, h.end.x) &&
            backX <= Math.max(h.start.x, h.end.x) &&
            backY >= Math.min(h.start.y, h.end.y) &&
            backY <= Math.max(h.start.y, h.end.y);
          if (
            inTrack &&
            !this.isBlockedForMovement(backX, backY) &&
            !this.crates.some((c) => c.x === backX && c.y === backY)
          ) {
            h.x = backX;
            h.y = backY;
          }
          soundFX.playDeflect();
          this.spawnTileRing(crateTo.x + 0.5, crateTo.y + 0.5, '#38BDF8', 0.72, 0.25);
        }
      }

      this.spawnDust(crateTo.x + 0.5, crateTo.y + 0.5, 6, '#94A3B8');
      this.eventBus.emit('crate:pushed', {
        crateId: crate.id,
        from: crateFrom,
        to: crateTo,
        moves: this.moves,
      });

      if (targetId !== null) {
        if (isMatch) {
          soundFX.playMatch();
          crate.matchGlow = 1;
          crate.squash = 0.9;
          this.spawnTileRing(crateTo.x + 0.5, crateTo.y + 0.5, '#10B981', 0.9, 0.36);
          this.spawnMatchBurst(crateTo.x + 0.5, crateTo.y + 0.5);
          this.eventBus.emit('crate:matched', {
            crateId: crate.id,
            targetId,
            position: crateTo,
          });
        } else {
          soundFX.playMismatch();
          crate.wobble = 1;
          this.spawnTileRing(crateTo.x + 0.5, crateTo.y + 0.5, '#EF4444', 0.72, 0.28);
          this.spawnDust(crateTo.x + 0.5, crateTo.y + 0.5, 8, '#F87171');
          this.eventBus.emit('crate:mismatched', {
            crateId: crate.id,
            targetId,
            position: crateTo,
          });
        }
      } else if (isCornerDeadlock) {
        soundFX.playMismatch();
        crate.wobble = 1;
        this.spawnTileRing(crateTo.x + 0.5, crateTo.y + 0.5, '#EF4444', 0.72, 0.28);
        this.spawnDust(crateTo.x + 0.5, crateTo.y + 0.5, 8, '#F87171');
      } else {
        soundFX.playPush();
      }

      if (feedback.floatLabel) {
        this.spawnFloatingText(
          crateTo.x + 0.5,
          crateTo.y + 0.15,
          feedback.floatLabel,
          feedback.floatColor
        );
      }
      if (feedback.statusMessage) {
        this.setStatus(feedback.statusMessage);
      }

      if (isCornerDeadlock) {
        this.eventBus.emit('crate:deadlocked', {
          crateId: crate.id,
          position: crateTo,
        });
      }

      if (this.selectedCrateId !== null) {
        const sel = this.crates.find((c) => c.id === this.selectedCrateId);
        if (sel) {
          const recheck = validateCrateSelection(
            this.level,
            { x: this.player.x, y: this.player.y },
            sel,
            this.crates,
            this.gates,
            this.movingObstacles
          );
          if (!recheck.allowed) {
            const prevId = this.selectedCrateId;
            this.selectedCrateId = null;
            this.eventBus.emit('crate:deselected', { crateId: prevId });
          }
        }
      }

      this.updateTutorialProgress();
      this.emitHud(true);
      if (isLevelCompleted(this.level, this.crates)) {
        this.checkVictory();
      } else {
        this.callbacks.onSessionChange?.(this.exportSession());
      }
      return;
    }

    // Normal player step
    this.lastSafePlayerPos = prevPos;
    this.player.x = plan.nextPlayer.x;
    this.player.y = plan.nextPlayer.y;
    this.player.squash = 0.35;
    this.moves += 1;
    this.moveCooldown = GAME_CONFIG.stepCooldownSeconds;

    const postCheck = validateBoardStateConsistency(
      this.level,
      this.player,
      this.crates,
      this.gates,
      this.movingObstacles
    );
    if (!postCheck.consistent) {
      this.rollbackLastSnapshot();
      this.triggerInvalidSelection(
        plan.nextPlayer.x,
        plan.nextPlayer.y,
        'Blocked!',
        'Move rejected to maintain consistent board state.',
        'STATE_INCONSISTENT'
      );
      return;
    }

    soundFX.playStep();

    this.eventBus.emit('player:moved', {
      from: prevPos,
      to: plan.nextPlayer,
      facing: dir,
      moves: this.moves,
    });

    this.checkHazardCollision();
    this.updateTutorialProgress();
    this.callbacks.onSessionChange?.(this.exportSession());
    this.emitHud(true);
  }

  private rollbackLastSnapshot(): void {
    const snap = this.history.pop();
    if (!snap) return;
    this.player.x = snap.player.x;
    this.player.y = snap.player.y;
    this.player.facing = snap.facing;
    for (const saved of snap.crates) {
      const crate = this.crates.find((c) => c.id === saved.id);
      if (crate) {
        crate.x = saved.x;
        crate.y = saved.y;
      }
    }
    this.moves = snap.moves;
    this.updateGates(this.gameTimer.getElapsedSeconds(), 0, false);
  }

  private pushHistory(): void {
    this.history.push({
      player: { x: this.player.x, y: this.player.y },
      facing: this.player.facing,
      crates: this.crates.map((c) => ({ id: c.id, x: c.x, y: c.y })),
      moves: this.moves,
    });
    if (this.history.length > GAME_CONFIG.maxUndoHistory) {
      this.history.shift();
    }
  }

  private isBlockedForMovement(gx: number, gy: number): boolean {
    return isCellBlocked(this.level, this.gates, gx, gy, this.movingObstacles);
  }

  private triggerBump(): void {
    soundFX.playBlocked();
    this.player.squash = 0.6;
    this.shakeTimer = 0.11;
    this.shakeIntensity = 3.2;
    this.moveCooldown = GAME_CONFIG.bumpCooldownSeconds;
  }

  private setStatus(msg: string, duration = 2.6): void {
    this.statusMessage = msg;
    this.statusTimer = duration;
  }

  private updateTutorialProgress(): void {
    if (this.level.id === 1) {
      const firstCrate = this.crates[0];
      const firstTarget = firstCrate
        ? this.level.targets.find((t) => t.id === firstCrate.id)
        : undefined;
      if (
        firstCrate &&
        firstTarget &&
        firstCrate.x === firstTarget.x &&
        firstCrate.y === firstTarget.y
      ) {
        this.tutorialStep = 2;
      } else if (this.moves >= 4) {
        this.tutorialStep = 1;
      }
    } else {
      const matched = this.getMatchedCount();
      if (matched >= 2) this.tutorialStep = 2;
      else if (matched >= 1 || this.moves >= 8) this.tutorialStep = 1;
    }
  }

  private update(dt: number): void {
    this.totalTime += dt;

    // Smoothly interpolate visual positions at 60fps
    const lerpFactor = 1 - Math.exp(-GAME_CONFIG.visualLerpSpeed * dt);
    this.player.renderX += (this.player.x - this.player.renderX) * lerpFactor;
    this.player.renderY += (this.player.y - this.player.renderY) * lerpFactor;
    this.player.squash = Math.max(0, this.player.squash - dt * 5);

    const selectLerp = 1 - Math.exp(-24 * dt);
    for (const c of this.crates) {
      c.renderX += (c.x - c.renderX) * lerpFactor;
      c.renderY += (c.y - c.renderY) * lerpFactor;
      c.squash = Math.max(0, c.squash - dt * 5.5);
      const targetLift =
        this.selectedCrateId === c.id && !this.isAmbient ? 1 : 0;
      c.selectLift += (targetLift - c.selectLift) * selectLerp;
      if (Math.abs(targetLift - c.selectLift) < 0.005) {
        c.selectLift = targetLift;
      }
      c.wobble = Math.max(0, c.wobble - dt * 4.5);
      c.matchGlow = Math.max(0, c.matchGlow - dt * 2.8);
    }

    const hazardLerp = 1 - Math.exp(-GAME_CONFIG.hazardLerpSpeed * dt);
    for (const h of this.hazards) {
      h.renderX += (h.x - h.renderX) * hazardLerp;
      h.renderY += (h.y - h.renderY) * hazardLerp;
      h.spinAngle += dt * (h.isAlert ? 13 : 7);
    }

    const obsLerp = 1 - Math.exp(-GAME_CONFIG.obstacleLerpSpeed * dt);
    for (const obs of this.movingObstacles) {
      obs.renderX += (obs.x - obs.renderX) * obsLerp;
      obs.renderY += (obs.y - obs.renderY) * obsLerp;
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

    // Update expanding tile ring effects
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.rings.splice(i, 1);
      }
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

    if (this.invalidFlash) {
      this.invalidFlash.life += dt;
      if (this.invalidFlash.life >= this.invalidFlash.maxLife) {
        this.invalidFlash = null;
      }
    }

    if (this.activeHint && !this.isPaused) {
      this.activeHint.life += dt;
      if (this.activeHint.life >= this.activeHint.maxLife) {
        this.activeHint = null;
        this.emitHud(true);
      }
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    if (this.isPaused) return;

    // Ambient title animation updates hazards, gates & moving obstacles gently
    if (this.isAmbient) {
      this.ambientElapsed += dt;
      this.updateGates(this.ambientElapsed, dt, false);
      this.updateHazards(dt, false);
      this.updateMovingObstacles(dt, false);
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

    if (this.victoryTimeoutId !== null) {
      this.victoryAnimElapsed += dt;
      if (!this.victorySecondWaveDone && this.victoryAnimElapsed >= 0.24) {
        this.victorySecondWaveDone = true;
        for (const target of this.level.targets) {
          this.spawnMatchBurst(target.x + 0.5, target.y + 0.5);
        }
        this.spawnTileRing(
          this.level.cols / 2,
          this.level.rows / 2,
          this.level.id === 3 || this.level.difficulty === 'Hard'
            ? '#FBBF24'
            : '#34D399',
          Math.max(this.level.cols, this.level.rows) * 0.65,
          0.52
        );
      }
    }

    if (!this.isPlaying) return;

    // Active gameplay simulation
    const wholeSecondIncremented = this.gameTimer.tick(dt);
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
      this.moveCooldown = Math.max(0, this.moveCooldown - dt);
    }

    if (this.moveCooldown <= 0) {
      if (this.queuedDir) {
        const nextDir = this.queuedDir;
        this.queuedDir = null;
        this.autoPath = [];
        this.executeStep(nextDir);
      } else if (this.autoPath.length > 0) {
        const nextDir = this.autoPath.shift()!;
        this.executeStep(nextDir);
      }
    }

    this.updateGates(this.gameTimer.getElapsedSeconds(), dt, true);
    this.updateHazards(dt, true);
    this.updateMovingObstacles(dt, true);

    if (wholeSecondIncremented) {
      const secs = this.gameTimer.getWholeSeconds();
      if (secs > 0 && secs % 5 === 0) {
        this.callbacks.onSessionChange?.(this.exportSession());
      }
      this.emitHud(false);
    }
  }

  private updateGates(elapsed: number, dt: number, activePlay: boolean): void {
    const report = updateTimedGatesState(
      this.gates,
      this.crates,
      { x: this.player.x, y: this.player.y },
      elapsed,
      dt,
      activePlay,
      this.movingObstacles,
      this.difficultyProfile
    );

    if (!activePlay) return;

    for (const gate of report.warningStartedGates) {
      soundFX.playWarningTick();
      this.spawnTileRing(gate.x + 0.5, gate.y + 0.5, '#F59E0B', 0.72, 0.3);
    }

    for (const gate of report.shiftedGates) {
      soundFX.playGateShift(gate.isOpen);
      this.eventBus.emit('gate:shifted', {
        gateId: gate.id,
        isOpen: gate.isOpen,
      });
    }

    if (report.pinchedPlayerGate) {
      const gate = report.pinchedPlayerGate;
      this.nudgePlayerOffGate(gate);
      this.spawnTileRing(gate.x + 0.5, gate.y + 0.5, '#EF4444', 0.85, 0.34);
      this.applyHazardDamage('Pinched by pneumatic gate!');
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
        !this.crates.some((c) => c.x === pos.x && c.y === pos.y) &&
        !this.hazards.some((h) => h.x === pos.x && h.y === pos.y)
      ) {
        this.player.x = pos.x;
        this.player.y = pos.y;
        return;
      }
    }
  }

  private updateHazards(dt: number, activePlay: boolean): void {
    const report = updatePatrolDronesState(
      this.level,
      this.hazards,
      this.crates,
      this.gates,
      this.movingObstacles,
      { x: this.player.x, y: this.player.y },
      dt,
      activePlay,
      this.difficultyProfile
    );

    if (activePlay) {
      if (report.newlyAlertedIds.length > 0) {
        soundFX.playWarningTick();
        for (const id of report.newlyAlertedIds) {
          const drone = this.hazards.find((h) => h.id === id);
          if (drone) {
            this.spawnFloatingText(drone.x + 0.5, drone.y + 0.1, 'Alert!', '#FBBF24');
          }
        }
      }
      this.checkHazardCollision();
    }
  }

  private updateMovingObstacles(dt: number, activePlay: boolean): void {
    if (this.movingObstacles.length === 0) return;

    const report = updateMovingObstaclesState(
      this.level,
      this.movingObstacles,
      this.crates,
      this.gates,
      { x: this.player.x, y: this.player.y },
      dt,
      activePlay,
      this.difficultyProfile
    );

    if (!activePlay) return;

    for (const id of report.warningStartedIds) {
      const obs = this.movingObstacles.find((m) => m.id === id);
      if (obs && obs.alertLevel > 0.1) {
        soundFX.playWarningTick();
      }
      if (obs && obs.intendedNext) {
        this.spawnTileRing(
          obs.intendedNext.x + 0.5,
          obs.intendedNext.y + 0.5,
          '#F59E0B',
          0.65,
          0.26
        );
      }
    }

    for (const id of report.reroutedIds) {
      const obs = this.movingObstacles.find((m) => m.id === id);
      if (obs) {
        soundFX.playDeflect();
        this.spawnFloatingText(obs.x + 0.5, obs.y + 0.12, 'Rerouted!', '#38BDF8');
      }
    }

    this.checkHazardCollision();
  }

  private checkHazardCollision(): void {
    if (this.player.invulnTimer > 0) return;

    const hit = detectObstaclePlayerCollision(
      this.level,
      { x: this.player.x, y: this.player.y },
      this.lastSafePlayerPos,
      this.hazards,
      this.movingObstacles,
      this.crates,
      this.gates
    );
    if (!hit) return;

    this.player.x = hit.knockbackPos.x;
    this.player.y = hit.knockbackPos.y;
    this.spawnTileRing(
      hit.knockbackPos.x + 0.5,
      hit.knockbackPos.y + 0.5,
      '#EF4444',
      0.85,
      0.34
    );
    this.applyHazardDamage(hit.message);
  }

  private applyHazardDamage(message: string): void {
    this.autoPath = [];
    this.queuedDir = null;
    this.hearts = Math.max(0, this.hearts - 1);
    this.player.invulnTimer = GAME_CONFIG.invulnerabilitySeconds;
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
    this.eventBus.emit('player:damaged', {
      reason: message,
      heartsRemaining: this.hearts,
    });

    if (this.hearts <= 0) {
      this.isPlaying = false;
      this.gameTimer.stop();
      soundFX.playGameOver();
      this.eventBus.emit('timer:stopped', {
        elapsedSeconds: this.gameTimer.getWholeSeconds(),
        reason: 'GAME_OVER',
      });
      this.eventBus.emit('level:failed', {
        levelId: this.level.id,
        reason: message,
      });
      this.callbacks.onSessionChange?.(null);
      this.emitHud(true);
      this.callbacks.onGameOver(message, this.getHudSnapshot());
    } else {
      soundFX.playDamage();
      this.callbacks.onSessionChange?.(this.exportSession());
      this.emitHud(true);
    }
  }

  private getMatchedCount(): number {
    return countMatchedCrates(this.level, this.crates);
  }

  private computeLiveScore(): number {
    return computeLiveScore(this.level, this.crates);
  }

  private computeVictoryScore(): number {
    return computeVictoryScore(
      this.level,
      this.crates.length,
      this.moves,
      this.gameTimer.getWholeSeconds(),
      this.hearts
    );
  }

  private checkVictory(): void {
    if (!isLevelCompleted(this.level, this.crates)) return;

    this.isPlaying = false;
    this.gameTimer.stop();
    const finalSeconds = this.gameTimer.getWholeSeconds();
    soundFX.playVictory();
    this.eventBus.emit('timer:stopped', {
      elapsedSeconds: finalSeconds,
      reason: 'VICTORY',
    });

    const isExpertLevel =
      this.level.id === 3 || this.level.difficulty === 'Hard';

    for (const target of this.level.targets) {
      this.spawnMatchBurst(target.x + 0.5, target.y + 0.5);
      this.spawnTileRing(
        target.x + 0.5,
        target.y + 0.5,
        isExpertLevel ? '#FBBF24' : '#34D399',
        1.15,
        0.48
      );
    }
    if (isExpertLevel) {
      this.spawnMatchBurst(this.player.x + 0.5, this.player.y + 0.5);
      this.spawnMatchBurst(this.level.cols / 2, this.level.rows / 2);
      this.spawnTileRing(
        this.level.cols / 2,
        this.level.rows / 2,
        '#FBBF24',
        1.8,
        0.55
      );
    }

    const scoreBreakdown = computeVictoryScoreBreakdown(
      this.level,
      this.crates.length,
      this.moves,
      finalSeconds,
      this.hearts
    );
    const finalScore = scoreBreakdown.total;
    const stars = computeStarRating(
      this.moves,
      this.level.parMoves,
      finalSeconds,
      this.level.parTimeSeconds,
      this.hearts,
      this.level.maxHearts
    );
    const summary: VictorySummary = {
      levelId: this.level.id,
      levelTitle: this.level.title,
      difficulty: this.level.difficulty,
      score: finalScore,
      scoreBreakdown,
      moves: this.moves,
      parMoves: this.level.parMoves,
      elapsedSeconds: finalSeconds,
      parTimeSeconds: this.level.parTimeSeconds,
      heartsRemaining: this.hearts,
      maxHearts: this.level.maxHearts,
      stars,
      isExpertLevel,
      expertChampionEarned: isExpertLevel,
      isNewBest: false,
      hasNextLevel: hasNextLevel(this.level.id),
    };

    this.callbacks.onSessionChange?.(null);
    this.emitHud(true);
    this.eventBus.emit('level:completed', summary);

    // Celebratory delay & animation so player sees final crate lock & board celebration wave
    this.victoryAnimElapsed = 0;
    this.victorySecondWaveDone = false;
    this.victoryTimeoutId = window.setTimeout(() => {
      this.victoryTimeoutId = null;
      this.callbacks.onVictory(summary);
    }, GAME_CONFIG.victoryDelayMs);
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

  private spawnTileRing(
    gx: number,
    gy: number,
    color: string,
    maxRadiusScale = 0.85,
    maxLife = 0.34
  ): void {
    this.rings.push({
      x: gx,
      y: gy,
      color,
      life: 0,
      maxLife,
      maxRadiusScale,
    });
    if (this.rings.length > 16) {
      this.rings.shift();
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

    const selectedCrate =
      this.selectedCrateId !== null
        ? this.crates.find((c) => c.id === this.selectedCrateId) ?? null
        : null;
    const pushOptions =
      selectedCrate && this.isPlaying && !this.isPaused
        ? getCratePushOptions(
            this.level,
            { x: this.player.x, y: this.player.y },
            selectedCrate,
            this.crates,
            this.gates,
            this.movingObstacles
          )
        : [];

    renderGameFrame(this.ctx, width, height, {
      level: this.level,
      player: this.player,
      crates: this.crates,
      targets: this.level.targets,
      hazards: this.hazards,
      gates: this.gates,
      movingObstacles: this.movingObstacles,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      rings: this.rings,
      shakeOffset,
      time: this.totalTime,
      isAmbientPreview: this.isAmbient,
      hoveredCell: this.hoveredCell,
      selectedCrateId: this.selectedCrateId,
      pushOptions,
      invalidFlash: this.invalidFlash,
      activeHint: this.activeHint,
      victoryProgress:
        this.victoryTimeoutId !== null
          ? Math.min(
              1,
              this.victoryAnimElapsed / (GAME_CONFIG.victoryDelayMs / 1000)
            )
          : 0,
    });
  }

  public getHudSnapshot(): HudSnapshot {
    return {
      levelId: this.level.id,
      levelTitle: this.level.title,
      difficulty: this.level.difficulty,
      score: this.computeLiveScore(),
      moves: this.moves,
      elapsedSeconds: this.gameTimer.getWholeSeconds(),
      timerStatus: this.gameTimer.getStatus(),
      matchedCount: this.getMatchedCount(),
      totalCrates: this.crates.length,
      hearts: this.hearts,
      maxHearts: this.level.maxHearts,
      hasHazards:
        this.hazards.length > 0 ||
        this.gates.length > 0 ||
        this.movingObstacles.length > 0,
      canUndo: this.history.length > 0,
      hintsRemaining: this.hintsRemaining,
      maxHints: this.maxHints,
      hasActiveHint: this.activeHint !== null,
      selectedCrateId: this.selectedCrateId,
      statusMessage: this.statusMessage,
      tutorialStep: this.tutorialStep,
    };
  }

  private emitHud(force: boolean): void {
    const snap = this.getHudSnapshot();
    const hash = `${snap.levelId}|${snap.score}|${snap.moves}|${snap.elapsedSeconds}|${snap.timerStatus}|${snap.matchedCount}|${snap.hearts}|${snap.hasHazards}|${snap.canUndo}|${snap.hintsRemaining}|${snap.hasActiveHint}|${snap.selectedCrateId}|${snap.statusMessage}|${snap.tutorialStep}`;
    if (force || hash !== this.lastHudHash) {
      this.lastHudHash = hash;
      this.callbacks.onHudChange(snap);
    }
  }
}
