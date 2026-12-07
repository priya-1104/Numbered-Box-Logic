import { GAME_CONFIG } from './config';
import { isCellBlocked } from './rules';
import {
  CrateState,
  Direction,
  DynamicGateState,
  GridPos,
  LevelConfig,
  MovingObstacleState,
} from './types';

export interface BoardMetrics {
  tileSize: number;
  boardW: number;
  boardH: number;
  originX: number;
  originY: number;
}

export function computeBoardMetrics(
  canvasWidth: number,
  canvasHeight: number,
  cols: number,
  rows: number,
  shakeOffset: { x: number; y: number } = { x: 0, y: 0 }
): BoardMetrics {
  const padX = canvasWidth < 640 ? 12 : 32;
  const padY = canvasHeight < 480 ? 12 : 24;
  const availW = Math.max(180, canvasWidth - padX * 2);
  const availH = Math.max(180, canvasHeight - padY * 2);

  const tileSize = Math.floor(
    Math.min(availW / cols, availH / rows, GAME_CONFIG.maxTileSizePx)
  );
  const boardW = tileSize * cols;
  const boardH = tileSize * rows;
  const originX = Math.floor((canvasWidth - boardW) / 2 + shakeOffset.x);
  const originY = Math.floor((canvasHeight - boardH) / 2 + shakeOffset.y);

  return { tileSize, boardW, boardH, originX, originY };
}

export function pixelToGridCell(
  px: number,
  py: number,
  metrics: BoardMetrics,
  cols: number,
  rows: number
): GridPos | null {
  const gx = Math.floor((px - metrics.originX) / metrics.tileSize);
  const gy = Math.floor((py - metrics.originY) / metrics.tileSize);
  if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) {
    return null;
  }
  return { x: gx, y: gy };
}

const STEP_DIRS: Array<{ dir: Direction; dx: number; dy: number }> = [
  { dir: 'UP', dx: 0, dy: -1 },
  { dir: 'DOWN', dx: 0, dy: 1 },
  { dir: 'LEFT', dx: -1, dy: 0 },
  { dir: 'RIGHT', dx: 1, dy: 0 },
];

/**
 * Pure BFS shortest pathfinder for click/tap-to-move on the grid.
 * Treats walls, obstacles, closed gates, and crates as impassable.
 */
export function findPlayerPath(
  level: LevelConfig,
  start: GridPos,
  goal: GridPos,
  crates: ReadonlyArray<Pick<CrateState, 'x' | 'y'>>,
  gates: ReadonlyArray<Pick<DynamicGateState, 'x' | 'y' | 'isOpen'>>,
  movingObstacles: ReadonlyArray<Pick<MovingObstacleState, 'x' | 'y'>> = []
): Direction[] | null {
  if (start.x === goal.x && start.y === goal.y) return [];
  if (isCellBlocked(level, gates, goal.x, goal.y, movingObstacles)) return null;
  if (crates.some((c) => c.x === goal.x && c.y === goal.y)) return null;

  const crateSet = new Set(crates.map((c) => `${c.x},${c.y}`));
  const key = (x: number, y: number) => `${x},${y}`;

  const queue: GridPos[] = [start];
  const parent = new Map<string, { prev: string; dir: Direction }>();
  const visited = new Set<string>([key(start.x, start.y)]);

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    if (cur.x === goal.x && cur.y === goal.y) {
      const path: Direction[] = [];
      let trace = key(goal.x, goal.y);
      const startKey = key(start.x, start.y);
      while (trace !== startKey) {
        const node = parent.get(trace);
        if (!node) break;
        path.push(node.dir);
        trace = node.prev;
      }
      return path.reverse();
    }

    for (const { dir, dx, dy } of STEP_DIRS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const nk = key(nx, ny);
      if (visited.has(nk)) continue;
      if (isCellBlocked(level, gates, nx, ny, movingObstacles)) continue;
      if (crateSet.has(nk)) continue;

      visited.add(nk);
      parent.set(nk, { prev: key(cur.x, cur.y), dir });
      queue.push({ x: nx, y: ny });
    }
  }

  return null;
}

export interface PushOption {
  dir: Direction;
  pushTo: GridPos;
  standAt: GridPos;
  reachable: boolean;
}

export function getCratePushOptions(
  level: LevelConfig,
  playerPos: GridPos,
  crate: Pick<CrateState, 'x' | 'y'>,
  crates: ReadonlyArray<Pick<CrateState, 'x' | 'y'>>,
  gates: ReadonlyArray<Pick<DynamicGateState, 'x' | 'y' | 'isOpen'>>,
  movingObstacles: ReadonlyArray<Pick<MovingObstacleState, 'x' | 'y'>> = []
): PushOption[] {
  const options: PushOption[] = [];

  for (const { dir, dx, dy } of STEP_DIRS) {
    const pushTo = { x: crate.x + dx, y: crate.y + dy };
    const standAt = { x: crate.x - dx, y: crate.y - dy };

    const pushBlocked =
      isCellBlocked(level, gates, pushTo.x, pushTo.y, movingObstacles) ||
      crates.some((c) => c.x === pushTo.x && c.y === pushTo.y);

    const standBlocked =
      isCellBlocked(level, gates, standAt.x, standAt.y, movingObstacles) ||
      crates.some((c) => c.x === standAt.x && c.y === standAt.y);

    if (pushBlocked || standBlocked) continue;

    const path = findPlayerPath(
      level,
      playerPos,
      standAt,
      crates,
      gates,
      movingObstacles
    );
    options.push({
      dir,
      pushTo,
      standAt,
      reachable: path !== null,
    });
  }

  return options;
}

export type SelectionValidation =
  | { allowed: true; reachableOptions: PushOption[] }
  | {
      allowed: false;
      reason: 'LOCKED_ON_TARGET' | 'NO_REACHABLE_PUSH' | 'CRATE_BLOCKED';
      message: string;
    };

/**
 * Enforces game rules for selecting a numbered box:
 * Only crates with at least one reachable, unblocked push direction may be selected.
 */
export function validateCrateSelection(
  level: LevelConfig,
  playerPos: GridPos,
  crate: Pick<CrateState, 'id' | 'x' | 'y'>,
  crates: ReadonlyArray<Pick<CrateState, 'id' | 'x' | 'y'>>,
  gates: ReadonlyArray<Pick<DynamicGateState, 'x' | 'y' | 'isOpen'>>,
  movingObstacles: ReadonlyArray<Pick<MovingObstacleState, 'x' | 'y'>> = []
): SelectionValidation {
  const options = getCratePushOptions(
    level,
    playerPos,
    crate,
    crates,
    gates,
    movingObstacles
  );
  const reachableOptions = options.filter((o) => o.reachable);

  if (reachableOptions.length > 0) {
    return { allowed: true, reachableOptions };
  }

  const isOnMatchingTarget = level.targets.some(
    (t) => t.id === crate.id && t.x === crate.x && t.y === crate.y
  );

  if (options.length === 0) {
    if (isOnMatchingTarget) {
      return {
        allowed: false,
        reason: 'LOCKED_ON_TARGET',
        message: `Box ${crate.id} is locked on Pad ${crate.id}!`,
      };
    }
    return {
      allowed: false,
      reason: 'CRATE_BLOCKED',
      message: `Box ${crate.id} cannot be pushed from any side!`,
    };
  }

  return {
    allowed: false,
    reason: 'NO_REACHABLE_PUSH',
    message: `No reachable push side for Box ${crate.id} right now!`,
  };
}

