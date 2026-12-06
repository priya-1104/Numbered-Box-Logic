import { GAME_CONFIG } from './config';
import { findPlayerPath } from './grid';
import {
  DIR_DELTA,
  isCrateCornerDeadlocked,
  isLevelCompleted,
  isStaticWallOrObstacle,
} from './rules';
import {
  CrateState,
  Direction,
  DynamicGateState,
  GridPos,
  LevelConfig,
} from './types';

export interface NextMoveHint {
  kind: 'NEXT_PUSH' | 'RECOVERY' | 'ALREADY_SOLVED';
  crateId: number;
  dir: Direction | null;
  standAt: GridPos | null;
  pushTo: GridPos | null;
  message: string;
  boardKey: string;
}

const DIRECTIONS: Direction[] = ['UP', 'DOWN', 'LEFT', 'RIGHT'];

const DIR_LABEL: Record<Direction, { word: string; arrow: string }> = {
  UP: { word: 'Up', arrow: '↑' },
  DOWN: { word: 'Down', arrow: '↓' },
  LEFT: { word: 'Left', arrow: '←' },
  RIGHT: { word: 'Right', arrow: '→' },
};

/**
 * Returns the maximum number of hints allowed per level attempt
 * based on the level's difficulty tier.
 */
export function getHintLimitForDifficulty(
  difficulty: LevelConfig['difficulty']
): number {
  return GAME_CONFIG.hintLimitsByDifficulty[difficulty] ?? 2;
}

export function buildHintBoardKey(
  playerPos: GridPos,
  crates: ReadonlyArray<Pick<CrateState, 'id' | 'x' | 'y'>>
): string {
  const ordered = [...crates].sort((a, b) => a.id - b.id);
  const cratePart = ordered.map((c) => `${c.id}:${c.x},${c.y}`).join(';');
  return `${playerPos.x},${playerPos.y}|${cratePart}`;
}

interface RootPush {
  crateId: number;
  dir: Direction;
  standAt: GridPos;
  pushTo: GridPos;
}

interface SearchNode {
  px: number;
  py: number;
  crates: Array<{ id: number; x: number; y: number }>;
  pushes: number;
  score: number;
  firstPush: RootPush | null;
}

/**
 * Precomputes the exact set of board cells from which a crate could ever be pushed
 * to `target` on an empty board (sound static deadlock pruning).
 */
function computeTargetReachableCells(
  level: LevelConfig,
  target: GridPos
): Set<number> {
  const cols = level.cols;
  const startCell = target.y * cols + target.x;
  const valid = new Set<number>([startCell]);
  const queue: number[] = [startCell];

  let head = 0;
  while (head < queue.length) {
    const cell = queue[head++];
    const cx = cell % cols;
    const cy = Math.floor(cell / cols);

    for (const dir of DIRECTIONS) {
      const { dx, dy } = DIR_DELTA[dir];
      // Forward push (prev -> cur) requires prev = cur - d and stand = prev - d = cur - 2d
      const prevX = cx - dx;
      const prevY = cy - dy;
      const standX = cx - dx * 2;
      const standY = cy - dy * 2;

      if (
        isStaticWallOrObstacle(level, prevX, prevY) ||
        isStaticWallOrObstacle(level, standX, standY)
      ) {
        continue;
      }

      const prevCell = prevY * cols + prevX;
      if (!valid.has(prevCell)) {
        valid.add(prevCell);
        queue.push(prevCell);
      }
    }
  }

  return valid;
}

function getReachableArea(
  level: LevelConfig,
  px: number,
  py: number,
  crates: ReadonlyArray<{ x: number; y: number }>
): { minCell: number; reachable: Set<number> } {
  const cols = level.cols;
  const crateCells = new Set<number>(crates.map((c) => c.y * cols + c.x));
  const startCell = py * cols + px;
  const reachable = new Set<number>([startCell]);
  const queue: number[] = [startCell];
  let minCell = startCell;

  let head = 0;
  while (head < queue.length) {
    const cell = queue[head++];
    if (cell < minCell) minCell = cell;
    const cx = cell % cols;
    const cy = Math.floor(cell / cols);

    for (const dir of DIRECTIONS) {
      const { dx, dy } = DIR_DELTA[dir];
      const nx = cx + dx;
      const ny = cy + dy;
      if (isStaticWallOrObstacle(level, nx, ny)) continue;
      const nCell = ny * cols + nx;
      if (crateCells.has(nCell) || reachable.has(nCell)) continue;
      reachable.add(nCell);
      queue.push(nCell);
    }
  }

  return { minCell, reachable };
}

function encodeSearchState(
  minCell: number,
  crates: ReadonlyArray<{ id: number; x: number; y: number }>
): string {
  let key = `${minCell}`;
  for (let i = 0; i < crates.length; i++) {
    key += `|${crates[i].x},${crates[i].y}`;
  }
  return key;
}

function computeManhattanHeuristic(
  crates: ReadonlyArray<{ id: number; x: number; y: number }>,
  targetByCrateId: Map<number, GridPos>
): number {
  let total = 0;
  for (const c of crates) {
    const t = targetByCrateId.get(c.id);
    if (t) {
      total += Math.abs(c.x - t.x) + Math.abs(c.y - t.y);
    }
  }
  return total;
}

class MinHeap<T extends { score: number }> {
  private items: T[] = [];

  public get length(): number {
    return this.items.length;
  }

  public push(item: T): void {
    this.items.push(item);
    let idx = this.items.length - 1;
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (this.items[parent].score <= this.items[idx].score) break;
      const tmp = this.items[parent];
      this.items[parent] = this.items[idx];
      this.items[idx] = tmp;
      idx = parent;
    }
  }

  public pop(): T | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0];
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      let idx = 0;
      const len = this.items.length;
      while (true) {
        const left = idx * 2 + 1;
        const right = left + 1;
        let smallest = idx;
        if (left < len && this.items[left].score < this.items[smallest].score) {
          smallest = left;
        }
        if (right < len && this.items[right].score < this.items[smallest].score) {
          smallest = right;
        }
        if (smallest === idx) break;
        const tmp = this.items[idx];
        this.items[idx] = this.items[smallest];
        this.items[smallest] = tmp;
        idx = smallest;
      }
    }
    return top;
  }
}

/**
 * Finds ONLY the single immediate next constructive push (or a deadlock recovery tip)
 * from the current board state without ever exposing the remaining solution sequence.
 */
export function computeNextMoveHint(
  level: LevelConfig,
  playerPos: GridPos,
  crates: ReadonlyArray<Pick<CrateState, 'id' | 'x' | 'y'>>,
  gates: ReadonlyArray<Pick<DynamicGateState, 'x' | 'y' | 'isOpen'>>,
  maxSearchStates = 25000
): NextMoveHint {
  const boardKey = buildHintBoardKey(playerPos, crates);
  const sortedCrates = [...crates]
    .sort((a, b) => a.id - b.id)
    .map((c) => ({ id: c.id, x: c.x, y: c.y }));

  if (isLevelCompleted(level, sortedCrates)) {
    return {
      kind: 'ALREADY_SOLVED',
      crateId: sortedCrates[0]?.id ?? 1,
      dir: null,
      standAt: null,
      pushTo: null,
      message: 'All boxes are already matched to their target pads!',
      boardKey,
    };
  }

  const cols = level.cols;
  const targetByCrateId = new Map<number, GridPos>();
  const reachableCellsByCrateId = new Map<number, Set<number>>();
  for (const t of level.targets) {
    targetByCrateId.set(t.id, { x: t.x, y: t.y });
    reachableCellsByCrateId.set(t.id, computeTargetReachableCells(level, t));
  }

  // Fast deadlock check: if any crate is already off its target-reachable cells
  const deadlockedStartCrate = sortedCrates.find((c) => {
    const allowed = reachableCellsByCrateId.get(c.id);
    return allowed && !allowed.has(c.y * cols + c.x);
  });

  let foundRootPush: RootPush | null = null;

  if (!deadlockedStartCrate) {
    const visited = new Set<string>();
    const startArea = getReachableArea(
      level,
      playerPos.x,
      playerPos.y,
      sortedCrates
    );
    visited.add(encodeSearchState(startArea.minCell, sortedCrates));

    const heap = new MinHeap<SearchNode>();
    heap.push({
      px: playerPos.x,
      py: playerPos.y,
      crates: sortedCrates,
      pushes: 0,
      score: computeManhattanHeuristic(sortedCrates, targetByCrateId),
      firstPush: null,
    });

    let expanded = 0;

    while (heap.length > 0 && expanded < maxSearchStates) {
      const node = heap.pop()!;
      expanded += 1;

      const area =
        expanded === 1
          ? startArea
          : getReachableArea(level, node.px, node.py, node.crates);

      for (let i = 0; i < node.crates.length; i++) {
        const crate = node.crates[i];
        const allowedCells = reachableCellsByCrateId.get(crate.id);

        for (const dir of DIRECTIONS) {
          const { dx, dy } = DIR_DELTA[dir];
          const standX = crate.x - dx;
          const standY = crate.y - dy;
          const standCell = standY * cols + standX;

          if (isStaticWallOrObstacle(level, standX, standY)) continue;
          if (!area.reachable.has(standCell)) continue;

          const pushX = crate.x + dx;
          const pushY = crate.y + dy;
          if (isStaticWallOrObstacle(level, pushX, pushY)) continue;
          if (
            node.crates.some((other) => other.x === pushX && other.y === pushY)
          ) {
            continue;
          }
          if (allowedCells && !allowedCells.has(pushY * cols + pushX)) {
            continue;
          }

          const nextCrates = node.crates.map((c, idx) =>
            idx === i ? { id: c.id, x: pushX, y: pushY } : c
          );
          const rootPush: RootPush =
            node.firstPush ?? {
              crateId: crate.id,
              dir,
              standAt: { x: standX, y: standY },
              pushTo: { x: pushX, y: pushY },
            };

          if (isLevelCompleted(level, nextCrates)) {
            foundRootPush = rootPush;
            break;
          }

          const nextArea = getReachableArea(level, crate.x, crate.y, nextCrates);
          const stateKey = encodeSearchState(nextArea.minCell, nextCrates);
          if (visited.has(stateKey)) continue;

          visited.add(stateKey);
          const nextPushes = node.pushes + 1;
          const h = computeManhattanHeuristic(nextCrates, targetByCrateId);
          heap.push({
            px: crate.x,
            py: crate.y,
            crates: nextCrates,
            pushes: nextPushes,
            score: nextPushes + h * 1.4,
            firstPush: rootPush,
          });
        }

        if (foundRootPush) break;
      }

      if (foundRootPush) break;
    }
  }

  if (foundRootPush) {
    const { crateId, dir, standAt, pushTo } = foundRootPush;
    const { word, arrow } = DIR_LABEL[dir];
    const atStandPos =
      playerPos.x === standAt.x && playerPos.y === standAt.y;
    const pushGateClosed = gates.some(
      (g) => g.x === pushTo.x && g.y === pushTo.y && !g.isOpen
    );

    if (atStandPos) {
      return {
        kind: 'NEXT_PUSH',
        crateId,
        dir,
        standAt,
        pushTo,
        message: pushGateClosed
          ? `Hint: Wait for the gate to open, then push Box ${crateId} ${word} (${arrow}).`
          : `Hint: Push Box ${crateId} ${word} (${arrow}) for your next move.`,
        boardKey,
      };
    }

    const liveWalkPath = findPlayerPath(level, playerPos, standAt, crates, gates);
    return {
      kind: 'NEXT_PUSH',
      crateId,
      dir,
      standAt,
      pushTo,
      message:
        liveWalkPath === null && gates.some((g) => !g.isOpen)
          ? `Hint: Once the gate opens, move beside Box ${crateId} and push it ${word} (${arrow}).`
          : `Hint: Move to the glowing spot beside Box ${crateId} and push it ${word} (${arrow}).`,
      boardKey,
    };
  }

  // Fallback: detect deadlocked crate and guide the player to Undo or Restart
  const trappedCrate =
    deadlockedStartCrate ??
    sortedCrates.find((c) => isCrateCornerDeadlocked(level, c.id, c));
  if (trappedCrate) {
    return {
      kind: 'RECOVERY',
      crateId: trappedCrate.id,
      dir: null,
      standAt: null,
      pushTo: null,
      message: `Hint: Box ${trappedCrate.id} cannot reach its pad from here — press Undo (Z) or Restart (R).`,
      boardKey,
    };
  }

  const unmatchedCrate =
    sortedCrates.find(
      (c) =>
        !level.targets.some(
          (t) => t.id === c.id && t.x === c.x && t.y === c.y
        )
    ) ?? sortedCrates[0];

  return {
    kind: 'RECOVERY',
    crateId: unmatchedCrate?.id ?? 1,
    dir: null,
    standAt: null,
    pushTo: null,
    message:
      'Hint: No valid completion from here — press Undo (Z) or Restart (R) to step back.',
    boardKey,
  };
}
