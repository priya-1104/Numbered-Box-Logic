import { GAME_CONFIG } from './config';
import { validatePuzzleNumbers } from './numberGenerator';
import {
  CrateState,
  Direction,
  DynamicGateState,
  GridPos,
  LevelConfig,
  MovingObstacleState,
  ScoreBreakdown,
} from './types';

export const DIR_DELTA: Record<Direction, { dx: number; dy: number }> = {
  UP: { dx: 0, dy: -1 },
  DOWN: { dx: 0, dy: 1 },
  LEFT: { dx: -1, dy: 0 },
  RIGHT: { dx: 1, dy: 0 },
};

export type TileBlockCause =
  | 'OUT_OF_BOUNDS'
  | 'WALL'
  | 'OBSTACLE'
  | 'GATE_CLOSED'
  | 'MOVING_OBSTACLE';

export type BlockCause = TileBlockCause | 'CRATE';

/**
 * Checks whether a tile is permanently impassable (out of bounds, wall `#`, or pillar `O`),
 * ignoring dynamic timed gates and movable crates.
 */
export function isStaticWallOrObstacle(
  level: LevelConfig,
  gx: number,
  gy: number
): boolean {
  if (gx < 0 || gy < 0 || gx >= level.cols || gy >= level.rows) {
    return true;
  }
  const ch = level.grid[gy]?.[gx];
  return ch === '#' || ch === 'O';
}

/**
 * Returns the exact blocking cause for a tile, or `null` when walkable
 * (given current gate states).
 */
export function getTileBlockCause(
  level: LevelConfig,
  gates: ReadonlyArray<Pick<DynamicGateState, 'x' | 'y' | 'isOpen'>>,
  gx: number,
  gy: number,
  movingObstacles: ReadonlyArray<Pick<MovingObstacleState, 'x' | 'y'>> = []
): TileBlockCause | null {
  if (gx < 0 || gy < 0 || gx >= level.cols || gy >= level.rows) {
    return 'OUT_OF_BOUNDS';
  }
  const ch = level.grid[gy]?.[gx];
  if (ch === '#') return 'WALL';
  if (ch === 'O') return 'OBSTACLE';
  const gate = gates.find((g) => g.x === gx && g.y === gy);
  if (gate && !gate.isOpen) return 'GATE_CLOSED';
  if (movingObstacles.some((m) => m.x === gx && m.y === gy)) {
    return 'MOVING_OBSTACLE';
  }
  return null;
}

export function isCellBlocked(
  level: LevelConfig,
  gates: ReadonlyArray<Pick<DynamicGateState, 'x' | 'y' | 'isOpen'>>,
  gx: number,
  gy: number,
  movingObstacles: ReadonlyArray<Pick<MovingObstacleState, 'x' | 'y'>> = []
): boolean {
  return getTileBlockCause(level, gates, gx, gy, movingObstacles) !== null;
}

/**
 * Detects whether pushing a numbered crate onto `(pos.x, pos.y)` permanently traps it
 * in a static wall/pillar corner away from its matching target pad.
 */
export function isCrateCornerDeadlocked(
  level: LevelConfig,
  crateId: number,
  pos: GridPos
): boolean {
  const isOnOwnTarget = level.targets.some(
    (t) => t.id === crateId && t.x === pos.x && t.y === pos.y
  );
  if (isOnOwnTarget) return false;

  const up = isStaticWallOrObstacle(level, pos.x, pos.y - 1);
  const down = isStaticWallOrObstacle(level, pos.x, pos.y + 1);
  const left = isStaticWallOrObstacle(level, pos.x - 1, pos.y);
  const right = isStaticWallOrObstacle(level, pos.x + 1, pos.y);

  return (up || down) && (left || right);
}

export type BlockedStepReason =
  | 'OUT_OF_BOUNDS'
  | 'WALL'
  | 'OBSTACLE'
  | 'GATE_CLOSED'
  | 'MOVING_OBSTACLE'
  | 'CRATE_BLOCKED';

export type MoveClassification = 'CORRECT' | 'INCORRECT' | 'NEUTRAL';

export type StepEvaluation =
  | {
      kind: 'BLOCKED';
      reason: BlockedStepReason;
      blockedBy: BlockCause;
      blockedAt: GridPos;
      classification: 'INCORRECT';
    }
  | {
      kind: 'MOVE';
      nextPlayer: GridPos;
      classification: 'NEUTRAL';
    }
  | {
      kind: 'PUSH';
      nextPlayer: GridPos;
      crateId: number;
      crateFrom: GridPos;
      crateTo: GridPos;
      targetId: number | null;
      isMatch: boolean;
      isCornerDeadlock: boolean;
      classification: MoveClassification;
    };

/**
 * Evaluates a single directional player step against all Numbered Box Logic rules:
 * - Movement allowed into empty floor/pad/open-gate cells.
 * - Crates may be pushed 1 tile forward if the destination cell is clear; never pulled.
 * - Crates cannot pass through walls, obstacles, closed gates, or other crates.
 * - Detects correct target matches, wrong target mismatches, and corner deadlocks.
 */
export function evaluateStep(
  level: LevelConfig,
  playerPos: GridPos,
  crates: ReadonlyArray<Pick<CrateState, 'id' | 'x' | 'y'>>,
  gates: ReadonlyArray<Pick<DynamicGateState, 'x' | 'y' | 'isOpen'>>,
  dir: Direction,
  movingObstacles: ReadonlyArray<Pick<MovingObstacleState, 'x' | 'y'>> = []
): StepEvaluation {
  const delta = DIR_DELTA[dir];
  if (!delta) {
    return {
      kind: 'BLOCKED',
      reason: 'OUT_OF_BOUNDS',
      blockedBy: 'OUT_OF_BOUNDS',
      blockedAt: { ...playerPos },
      classification: 'INCORRECT',
    };
  }

  const nx = playerPos.x + delta.dx;
  const ny = playerPos.y + delta.dy;

  const playerBlock = getTileBlockCause(
    level,
    gates,
    nx,
    ny,
    movingObstacles
  );
  if (playerBlock !== null) {
    return {
      kind: 'BLOCKED',
      reason: playerBlock,
      blockedBy: playerBlock,
      blockedAt: { x: nx, y: ny },
      classification: 'INCORRECT',
    };
  }

  const crate = crates.find((c) => c.x === nx && c.y === ny);
  if (!crate) {
    return {
      kind: 'MOVE',
      nextPlayer: { x: nx, y: ny },
      classification: 'NEUTRAL',
    };
  }

  const cx = nx + delta.dx;
  const cy = ny + delta.dy;
  const crateTileBlock = getTileBlockCause(
    level,
    gates,
    cx,
    cy,
    movingObstacles
  );
  if (crateTileBlock !== null) {
    return {
      kind: 'BLOCKED',
      reason: 'CRATE_BLOCKED',
      blockedBy: crateTileBlock,
      blockedAt: { x: cx, y: cy },
      classification: 'INCORRECT',
    };
  }

  if (crates.some((c) => c.x === cx && c.y === cy)) {
    return {
      kind: 'BLOCKED',
      reason: 'CRATE_BLOCKED',
      blockedBy: 'CRATE',
      blockedAt: { x: cx, y: cy },
      classification: 'INCORRECT',
    };
  }

  const target = level.targets.find((t) => t.x === cx && t.y === cy);
  const isMatch = target ? target.id === crate.id : false;
  const isCornerDeadlock = isCrateCornerDeadlocked(level, crate.id, {
    x: cx,
    y: cy,
  });

  let classification: MoveClassification = 'NEUTRAL';
  if (isMatch) {
    classification = 'CORRECT';
  } else if ((target !== undefined && !isMatch) || isCornerDeadlock) {
    classification = 'INCORRECT';
  }

  return {
    kind: 'PUSH',
    nextPlayer: { x: nx, y: ny },
    crateId: crate.id,
    crateFrom: { x: crate.x, y: crate.y },
    crateTo: { x: cx, y: cy },
    targetId: target ? target.id : null,
    isMatch,
    isCornerDeadlock,
    classification,
  };
}

export type PlayerActionKind =
  | 'MOVE'
  | 'SELECT_BOX'
  | 'DESELECT_BOX'
  | 'HINT'
  | 'UNDO'
  | 'PAUSE'
  | 'RESUME'
  | 'RESTART';

export interface ActionGuardState {
  isPlaying: boolean;
  isPaused: boolean;
  canUndo: boolean;
  hasSelection: boolean;
  hintsRemaining?: number;
}

export interface ActionValidationResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Validates whether a high-level player action is permitted in the current game state.
 */
export function validatePlayerAction(
  action: PlayerActionKind,
  state: ActionGuardState
): ActionValidationResult {
  switch (action) {
    case 'MOVE':
    case 'SELECT_BOX':
    case 'DESELECT_BOX':
    case 'HINT':
      if (!state.isPlaying) {
        return { allowed: false, reason: 'Game is not currently active.' };
      }
      if (state.isPaused) {
        return { allowed: false, reason: 'Game is paused.' };
      }
      if (action === 'DESELECT_BOX' && !state.hasSelection) {
        return { allowed: false, reason: 'No box is currently selected.' };
      }
      if (action === 'HINT' && (state.hintsRemaining ?? 0) <= 0) {
        return { allowed: false, reason: 'No hints remaining for this level.' };
      }
      return { allowed: true };

    case 'UNDO':
      if (!state.isPlaying || state.isPaused) {
        return { allowed: false, reason: 'Cannot undo while inactive or paused.' };
      }
      if (!state.canUndo) {
        return { allowed: false, reason: 'No moves to undo.' };
      }
      return { allowed: true };

    case 'PAUSE':
      if (!state.isPlaying || state.isPaused) {
        return { allowed: false, reason: 'Can only pause during active play.' };
      }
      return { allowed: true };

    case 'RESUME':
      if (!state.isPlaying || !state.isPaused) {
        return { allowed: false, reason: 'Game is not paused.' };
      }
      return { allowed: true };

    case 'RESTART':
      return { allowed: true };
  }
}

export interface LevelConsistencyReport {
  valid: boolean;
  errors: string[];
}

/**
 * Validates that a LevelConfig obeys all shared Numbered Box Logic rules consistently
 * across every level (grid dimensions, entity bounds, no illegal overlaps, valid numbers).
 */
export function validateLevelRules(level: LevelConfig): LevelConsistencyReport {
  const errors: string[] = [];

  if (level.rows <= 0 || level.cols <= 0) {
    errors.push('Grid dimensions must be positive.');
  }
  if (level.grid.length !== level.rows) {
    errors.push(`Expected ${level.rows} rows in grid, found ${level.grid.length}.`);
  }
  for (let y = 0; y < level.grid.length; y++) {
    if (level.grid[y].length !== level.cols) {
      errors.push(`Row ${y} length ${level.grid[y].length} !== ${level.cols}.`);
    }
  }

  const numValidation = validatePuzzleNumbers(level.crates, level.targets);
  if (!numValidation.valid) {
    errors.push(...numValidation.errors);
  }

  if (isStaticWallOrObstacle(level, level.playerStart.x, level.playerStart.y)) {
    errors.push('Player start must be on a walkable tile.');
  }

  const cratePosSet = new Set<string>();
  for (const c of level.crates) {
    if (isStaticWallOrObstacle(level, c.x, c.y)) {
      errors.push(`Crate ${c.id} starts on a wall or obstacle.`);
    }
    if (c.x === level.playerStart.x && c.y === level.playerStart.y) {
      errors.push(`Crate ${c.id} overlaps playerStart.`);
    }
    const key = `${c.x},${c.y}`;
    if (cratePosSet.has(key)) {
      errors.push(`Multiple crates overlap at (${key}).`);
    }
    cratePosSet.add(key);
  }

  const targetPosSet = new Set<string>();
  for (const t of level.targets) {
    if (isStaticWallOrObstacle(level, t.x, t.y)) {
      errors.push(`Target ${t.id} sits on a wall or obstacle.`);
    }
    const key = `${t.x},${t.y}`;
    if (targetPosSet.has(key)) {
      errors.push(`Multiple targets overlap at (${key}).`);
    }
    targetPosSet.add(key);
  }

  for (const g of level.gates) {
    if (isStaticWallOrObstacle(level, g.x, g.y)) {
      errors.push(`Gate ${g.id} sits on a wall or obstacle.`);
    }
    if (g.openDuration <= 0 || g.openDuration >= g.cycleDuration) {
      errors.push(`Gate ${g.id} has invalid cycle timings.`);
    }
  }

  for (const h of level.hazards) {
    if (
      isStaticWallOrObstacle(level, h.start.x, h.start.y) ||
      isStaticWallOrObstacle(level, h.end.x, h.end.y)
    ) {
      errors.push(`Hazard ${h.id} endpoints must be walkable.`);
    }
    if (h.stepInterval <= 0) {
      errors.push(`Hazard ${h.id} must have a positive stepInterval.`);
    }
  }

  if (level.movingObstacles) {
    for (const obs of level.movingObstacles) {
      if (obs.waypoints.length < 2) {
        errors.push(`Moving obstacle ${obs.id} must have at least 2 waypoints.`);
        continue;
      }
      for (const wp of obs.waypoints) {
        if (isStaticWallOrObstacle(level, wp.x, wp.y)) {
          errors.push(`Moving obstacle ${obs.id} waypoint (${wp.x},${wp.y}) must be walkable.`);
        }
      }
      const startIdx = Math.min(
        Math.max(0, obs.initialWaypointIndex ?? 0),
        obs.waypoints.length - 1
      );
      const startPos = obs.waypoints[startIdx];
      if (
        startPos.x === level.playerStart.x &&
        startPos.y === level.playerStart.y
      ) {
        errors.push(`Moving obstacle ${obs.id} overlaps playerStart.`);
      }
      if (level.crates.some((c) => c.x === startPos.x && c.y === startPos.y)) {
        errors.push(`Moving obstacle ${obs.id} overlaps an initial crate.`);
      }
      if (obs.stepInterval <= 0 || obs.warningDuration <= 0) {
        errors.push(`Moving obstacle ${obs.id} timings must be positive.`);
      }
    }
  }

  if (level.maxHearts < 1) errors.push('maxHearts must be at least 1.');
  if (level.parMoves < 1) errors.push('parMoves must be at least 1.');
  if (level.parTimeSeconds < 1) errors.push('parTimeSeconds must be at least 1.');

  return { valid: errors.length === 0, errors };
}

export function isLevelCompleted(
  level: LevelConfig,
  crates: ReadonlyArray<Pick<CrateState, 'id' | 'x' | 'y'>>
): boolean {
  return (
    level.targets.length > 0 &&
    countMatchedCrates(level, crates) === level.targets.length
  );
}

export function countMatchedCrates(
  level: LevelConfig,
  crates: ReadonlyArray<Pick<CrateState, 'id' | 'x' | 'y'>>
): number {
  let matched = 0;
  for (const target of level.targets) {
    if (
      crates.some(
        (c) => c.x === target.x && c.y === target.y && c.id === target.id
      )
    ) {
      matched += 1;
    }
  }
  return matched;
}

export function computeLiveScore(
  level: LevelConfig,
  crates: ReadonlyArray<Pick<CrateState, 'id' | 'x' | 'y'>>
): number {
  return countMatchedCrates(level, crates) * GAME_CONFIG.scoring.perMatchedCrate;
}

export function computeVictoryScoreBreakdown(
  level: LevelConfig,
  crateCount: number,
  moves: number,
  elapsedSeconds: number,
  heartsRemaining: number
): ScoreBreakdown {
  const { scoring } = GAME_CONFIG;
  const levelCompletionPoints = scoring.basePerLevel * level.id;
  const matchedCratesPoints = crateCount * scoring.perMatchedCrate;
  const movesSaved = Math.max(0, level.parMoves - moves);
  const fewerMovesBonus = movesSaved * scoring.perMoveSaved;
  const secondsSaved = Math.max(0, level.parTimeSeconds - elapsedSeconds);
  const timeBonus = secondsSaved * scoring.perSecondSaved;
  const heartBonus = Math.max(0, heartsRemaining) * scoring.perHeartRemaining;
  const total =
    levelCompletionPoints +
    matchedCratesPoints +
    fewerMovesBonus +
    timeBonus +
    heartBonus;

  return {
    levelCompletionPoints,
    matchedCratesPoints,
    fewerMovesBonus,
    movesSaved,
    timeBonus,
    secondsSaved,
    heartBonus,
    total,
  };
}

export function computeVictoryScore(
  level: LevelConfig,
  crateCount: number,
  moves: number,
  elapsedSeconds: number,
  heartsRemaining: number
): number {
  return computeVictoryScoreBreakdown(
    level,
    crateCount,
    moves,
    elapsedSeconds,
    heartsRemaining
  ).total;
}

export function computeStarRating(
  moves: number,
  parMoves: number,
  elapsedSeconds: number,
  parTimeSeconds: number,
  heartsRemaining: number,
  maxHearts: number
): 1 | 2 | 3 {
  if (
    moves <= parMoves &&
    elapsedSeconds <= parTimeSeconds &&
    heartsRemaining >= Math.max(1, maxHearts - 1)
  ) {
    return 3;
  }
  if (
    moves <= Math.ceil(parMoves * 1.35) &&
    elapsedSeconds <= Math.ceil(parTimeSeconds * 1.35)
  ) {
    return 2;
  }
  return 1;
}
