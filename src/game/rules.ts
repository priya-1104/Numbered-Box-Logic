import { GAME_CONFIG } from './config';
import {
  CrateState,
  Direction,
  DynamicGateState,
  GridPos,
  LevelConfig,
} from './types';

export const DIR_DELTA: Record<Direction, { dx: number; dy: number }> = {
  UP: { dx: 0, dy: -1 },
  DOWN: { dx: 0, dy: 1 },
  LEFT: { dx: -1, dy: 0 },
  RIGHT: { dx: 1, dy: 0 },
};

export function isCellBlocked(
  level: LevelConfig,
  gates: ReadonlyArray<Pick<DynamicGateState, 'x' | 'y' | 'isOpen'>>,
  gx: number,
  gy: number
): boolean {
  if (gx < 0 || gy < 0 || gx >= level.cols || gy >= level.rows) {
    return true;
  }
  const ch = level.grid[gy][gx];
  if (ch === '#' || ch === 'O') return true;
  const gate = gates.find((g) => g.x === gx && g.y === gy);
  if (gate && !gate.isOpen) return true;
  return false;
}

export type StepEvaluation =
  | { kind: 'BLOCKED'; reason: 'WALL_OR_GATE' | 'CRATE_BLOCKED' }
  | { kind: 'MOVE'; nextPlayer: GridPos }
  | {
      kind: 'PUSH';
      nextPlayer: GridPos;
      crateId: number;
      crateFrom: GridPos;
      crateTo: GridPos;
      targetId: number | null;
      isMatch: boolean;
    };

export function evaluateStep(
  level: LevelConfig,
  playerPos: GridPos,
  crates: ReadonlyArray<Pick<CrateState, 'id' | 'x' | 'y'>>,
  gates: ReadonlyArray<Pick<DynamicGateState, 'x' | 'y' | 'isOpen'>>,
  dir: Direction
): StepEvaluation {
  const { dx, dy } = DIR_DELTA[dir];
  const nx = playerPos.x + dx;
  const ny = playerPos.y + dy;

  if (isCellBlocked(level, gates, nx, ny)) {
    return { kind: 'BLOCKED', reason: 'WALL_OR_GATE' };
  }

  const crate = crates.find((c) => c.x === nx && c.y === ny);
  if (!crate) {
    return { kind: 'MOVE', nextPlayer: { x: nx, y: ny } };
  }

  const cx = nx + dx;
  const cy = ny + dy;
  if (
    isCellBlocked(level, gates, cx, cy) ||
    crates.some((c) => c.x === cx && c.y === cy)
  ) {
    return { kind: 'BLOCKED', reason: 'CRATE_BLOCKED' };
  }

  const target = level.targets.find((t) => t.x === cx && t.y === cy);
  return {
    kind: 'PUSH',
    nextPlayer: { x: nx, y: ny },
    crateId: crate.id,
    crateFrom: { x: crate.x, y: crate.y },
    crateTo: { x: cx, y: cy },
    targetId: target ? target.id : null,
    isMatch: target ? target.id === crate.id : false,
  };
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

export function computeVictoryScore(
  level: LevelConfig,
  crateCount: number,
  moves: number,
  elapsedSeconds: number,
  heartsRemaining: number
): number {
  const { scoring } = GAME_CONFIG;
  const base = scoring.basePerLevel * level.id;
  const matchedBonus = crateCount * scoring.perMatchedCrate;
  const moveBonus = Math.max(0, (level.parMoves - moves) * scoring.perMoveSaved);
  const timeBonus = Math.max(
    0,
    (level.parTimeSeconds - elapsedSeconds) * scoring.perSecondSaved
  );
  const heartBonus = heartsRemaining * scoring.perHeartRemaining;
  return base + matchedBonus + moveBonus + timeBonus + heartBonus;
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
