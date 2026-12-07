import { findPlayerPath } from './grid';
import {
  BlockedStepReason,
  BlockCause,
  evaluateStep,
  getTileBlockCause,
  isCellBlocked,
  isStaticWallOrObstacle,
  MoveClassification,
} from './rules';
import {
  CrateState,
  Direction,
  DynamicGateState,
  GridPos,
  LevelConfig,
  MoveSnapshot,
  MovingObstacleState,
} from './types';

export interface StateConsistencyResult {
  consistent: boolean;
  errors: string[];
}

/**
 * Verifies core board-state invariants so the simulation can never enter a corrupted state:
 * - Player must be in bounds, on a walkable tile, and not overlapping any crate.
 * - Every crate must be in bounds, have a unique position and valid ID, and not sit on a wall/obstacle/closed gate.
 */
export function validateBoardStateConsistency(
  level: LevelConfig,
  playerPos: GridPos,
  crates: ReadonlyArray<Pick<CrateState, 'id' | 'x' | 'y'>>,
  gates: ReadonlyArray<Pick<DynamicGateState, 'x' | 'y' | 'isOpen'>>,
  movingObstacles: ReadonlyArray<Pick<MovingObstacleState, 'x' | 'y'>> = []
): StateConsistencyResult {
  const errors: string[] = [];

  if (
    playerPos.x < 0 ||
    playerPos.y < 0 ||
    playerPos.x >= level.cols ||
    playerPos.y >= level.rows
  ) {
    errors.push(`Player out of bounds at (${playerPos.x},${playerPos.y}).`);
  } else if (isCellBlocked(level, gates, playerPos.x, playerPos.y, movingObstacles)) {
    errors.push(
      `Player is on a blocked cell at (${playerPos.x},${playerPos.y}).`
    );
  }

  const seenPositions = new Set<string>();
  const seenIds = new Set<number>();

  for (const crate of crates) {
    if (seenIds.has(crate.id)) {
      errors.push(`Duplicate crate ID ${crate.id}.`);
    }
    seenIds.add(crate.id);

    if (
      crate.x < 0 ||
      crate.y < 0 ||
      crate.x >= level.cols ||
      crate.y >= level.rows
    ) {
      errors.push(
        `Crate ${crate.id} out of bounds at (${crate.x},${crate.y}).`
      );
      continue;
    }

    if (isStaticWallOrObstacle(level, crate.x, crate.y)) {
      errors.push(
        `Crate ${crate.id} overlaps wall/obstacle at (${crate.x},${crate.y}).`
      );
    }

    if (movingObstacles.some((m) => m.x === crate.x && m.y === crate.y)) {
      errors.push(
        `Crate ${crate.id} overlaps moving obstacle at (${crate.x},${crate.y}).`
      );
    }

    // Note: crates resting on a gate hold that gate open by rule; if gate is closed while crate is on it, flag it.
    const gateHere = gates.find((g) => g.x === crate.x && g.y === crate.y);
    if (gateHere && !gateHere.isOpen) {
      errors.push(
        `Crate ${crate.id} rests on closed gate at (${crate.x},${crate.y}).`
      );
    }

    if (crate.x === playerPos.x && crate.y === playerPos.y) {
      errors.push(
        `Player and Crate ${crate.id} overlap at (${crate.x},${crate.y}).`
      );
    }

    const posKey = `${crate.x},${crate.y}`;
    if (seenPositions.has(posKey)) {
      errors.push(`Multiple crates overlap at (${posKey}).`);
    }
    seenPositions.add(posKey);
  }

  return {
    consistent: errors.length === 0,
    errors,
  };
}

export type MoveRejectionReason =
  | BlockedStepReason
  | 'GAME_INACTIVE'
  | 'GAME_PAUSED'
  | 'STATE_INCONSISTENT';

export interface ValidatedMoveFeedback {
  classification: MoveClassification;
  floatLabel: string | null;
  floatColor: string;
  statusMessage: string | null;
}

export type MoveValidationPlan =
  | {
      valid: false;
      reason: MoveRejectionReason;
      blockedBy: BlockCause | 'SYSTEM';
      blockedAt: GridPos;
      floatLabel: string;
      statusMessage: string;
      shouldFlash: boolean;
    }
  | {
      valid: true;
      kind: 'MOVE';
      nextPlayer: GridPos;
      nextCrates: Array<Pick<CrateState, 'id' | 'x' | 'y'>>;
      classification: 'NEUTRAL';
    }
  | {
      valid: true;
      kind: 'PUSH';
      nextPlayer: GridPos;
      nextCrates: Array<Pick<CrateState, 'id' | 'x' | 'y'>>;
      crateId: number;
      crateFrom: GridPos;
      crateTo: GridPos;
      targetId: number | null;
      isMatch: boolean;
      isCornerDeadlock: boolean;
      feedback: ValidatedMoveFeedback;
    };

export interface MoveValidationInput {
  level: LevelConfig;
  playerPos: GridPos;
  crates: ReadonlyArray<Pick<CrateState, 'id' | 'x' | 'y'>>;
  gates: ReadonlyArray<Pick<DynamicGateState, 'x' | 'y' | 'isOpen'>>;
  movingObstacles?: ReadonlyArray<Pick<MovingObstacleState, 'x' | 'y'>>;
  dir: Direction;
  isPlaying: boolean;
  isPaused: boolean;
}

function getBlockedFeedback(
  reason: BlockedStepReason,
  blockedBy: BlockCause
): { floatLabel: string; statusMessage: string; shouldFlash: boolean } {
  switch (reason) {
    case 'CRATE_BLOCKED':
      if (blockedBy === 'CRATE') {
        return {
          floatLabel: '2 Boxes!',
          statusMessage: 'You can only push one box at a time.',
          shouldFlash: true,
        };
      }
      if (blockedBy === 'GATE_CLOSED') {
        return {
          floatLabel: 'Gate Closed!',
          statusMessage: 'Gate is closed — wait before pushing that box.',
          shouldFlash: true,
        };
      }
      if (blockedBy === 'MOVING_OBSTACLE') {
        return {
          floatLabel: 'Sentinel!',
          statusMessage: 'A moving sentinel blocks that box — wait for it to shift.',
          shouldFlash: true,
        };
      }
      if (blockedBy === 'OBSTACLE') {
        return {
          floatLabel: 'Pillar!',
          statusMessage: 'A pillar blocks that box from moving there.',
          shouldFlash: true,
        };
      }
      return {
        floatLabel: 'Blocked!',
        statusMessage: 'Box path is blocked by a wall or boundary.',
        shouldFlash: blockedBy !== 'OUT_OF_BOUNDS',
      };

    case 'GATE_CLOSED':
      return {
        floatLabel: 'Gate Closed!',
        statusMessage: 'Pneumatic gate is closed — wait for it to open.',
        shouldFlash: true,
      };

    case 'MOVING_OBSTACLE':
      return {
        floatLabel: 'Sentinel!',
        statusMessage: 'A moving sentinel guards that tile — time your move!',
        shouldFlash: true,
      };

    case 'OBSTACLE':
      return {
        floatLabel: 'Pillar!',
        statusMessage: 'A static pillar blocks the way.',
        shouldFlash: true,
      };

    case 'WALL':
      return {
        floatLabel: 'Wall!',
        statusMessage: 'A wall blocks the way.',
        shouldFlash: true,
      };

    case 'OUT_OF_BOUNDS':
      return {
        floatLabel: 'Boundary!',
        statusMessage: 'Cannot move outside the puzzle board.',
        shouldFlash: false,
      };
  }
}

/**
 * Validates a directional player move before mutating any state:
 * 1. Verifies gameplay is active and unpaused.
 * 2. Verifies current board state is consistent.
 * 3. Evaluates movement/pushing rules via `evaluateStep`.
 * 4. Simulates the resulting board state (with gate-hold rules) and verifies
 *    post-move consistency so invalid or corrupting transitions are always rejected.
 */
export function validateAndPlanMove(
  input: MoveValidationInput
): MoveValidationPlan {
  const {
    level,
    playerPos,
    crates,
    gates,
    movingObstacles = [],
    dir,
    isPlaying,
    isPaused,
  } = input;

  if (!isPlaying) {
    return {
      valid: false,
      reason: 'GAME_INACTIVE',
      blockedBy: 'SYSTEM',
      blockedAt: { ...playerPos },
      floatLabel: 'Inactive',
      statusMessage: 'Start or resume the level before moving.',
      shouldFlash: false,
    };
  }

  if (isPaused) {
    return {
      valid: false,
      reason: 'GAME_PAUSED',
      blockedBy: 'SYSTEM',
      blockedAt: { ...playerPos },
      floatLabel: 'Paused',
      statusMessage: 'Resume the game to continue moving.',
      shouldFlash: false,
    };
  }

  const preCheck = validateBoardStateConsistency(
    level,
    playerPos,
    crates,
    gates,
    movingObstacles
  );
  if (!preCheck.consistent) {
    return {
      valid: false,
      reason: 'STATE_INCONSISTENT',
      blockedBy: 'SYSTEM',
      blockedAt: { ...playerPos },
      floatLabel: 'Invalid State!',
      statusMessage: 'Board state check failed — move rejected for safety.',
      shouldFlash: true,
    };
  }

  const evaluation = evaluateStep(
    level,
    playerPos,
    crates,
    gates,
    dir,
    movingObstacles
  );

  if (evaluation.kind === 'BLOCKED') {
    const fb = getBlockedFeedback(evaluation.reason, evaluation.blockedBy);
    return {
      valid: false,
      reason: evaluation.reason,
      blockedBy: evaluation.blockedBy,
      blockedAt: evaluation.blockedAt,
      floatLabel: fb.floatLabel,
      statusMessage: fb.statusMessage,
      shouldFlash: fb.shouldFlash,
    };
  }

  if (evaluation.kind === 'MOVE') {
    const nextCrates = crates.map((c) => ({ id: c.id, x: c.x, y: c.y }));
    const postCheck = validateBoardStateConsistency(
      level,
      evaluation.nextPlayer,
      nextCrates,
      gates,
      movingObstacles
    );
    if (!postCheck.consistent) {
      return {
        valid: false,
        reason: 'STATE_INCONSISTENT',
        blockedBy: 'SYSTEM',
        blockedAt: evaluation.nextPlayer,
        floatLabel: 'Blocked!',
        statusMessage: 'Move rejected to keep board state consistent.',
        shouldFlash: true,
      };
    }

    return {
      valid: true,
      kind: 'MOVE',
      nextPlayer: evaluation.nextPlayer,
      nextCrates,
      classification: 'NEUTRAL',
    };
  }

  // PUSH transition: simulate crate move and gate-hold rule
  const nextCrates = crates.map((c) =>
    c.id === evaluation.crateId
      ? { id: c.id, x: evaluation.crateTo.x, y: evaluation.crateTo.y }
      : { id: c.id, x: c.x, y: c.y }
  );
  const simulatedGates = gates.map((g) => ({
    x: g.x,
    y: g.y,
    isOpen:
      g.isOpen || nextCrates.some((c) => c.x === g.x && c.y === g.y),
  }));

  const postCheck = validateBoardStateConsistency(
    level,
    evaluation.nextPlayer,
    nextCrates,
    simulatedGates,
    movingObstacles
  );
  if (!postCheck.consistent) {
    return {
      valid: false,
      reason: 'STATE_INCONSISTENT',
      blockedBy: 'SYSTEM',
      blockedAt: evaluation.crateTo,
      floatLabel: 'Blocked!',
      statusMessage: 'Push rejected to prevent overlapping or invalid placement.',
      shouldFlash: true,
    };
  }

  let feedback: ValidatedMoveFeedback = {
    classification: evaluation.classification,
    floatLabel: null,
    floatColor: '#94A3B8',
    statusMessage: null,
  };

  if (evaluation.targetId !== null) {
    if (evaluation.isMatch) {
      feedback = {
        classification: 'CORRECT',
        floatLabel: `Pad ${evaluation.crateId} Locked!`,
        floatColor: '#34D399',
        statusMessage: `Box ${evaluation.crateId} matched Pad ${evaluation.crateId}!`,
      };
    } else {
      feedback = {
        classification: 'INCORRECT',
        floatLabel: `Wrong Pad (${evaluation.crateId} ≠ ${evaluation.targetId})`,
        floatColor: '#FCA5A5',
        statusMessage: `Incorrect pad — Box ${evaluation.crateId} belongs on Pad ${evaluation.crateId}.`,
      };
    }
  } else if (evaluation.isCornerDeadlock) {
    feedback = {
      classification: 'INCORRECT',
      floatLabel: 'Corner Trap! (Z)',
      floatColor: '#FCA5A5',
      statusMessage: `Box ${evaluation.crateId} trapped in a corner! Press Z to Undo or R to Restart.`,
    };
  }

  return {
    valid: true,
    kind: 'PUSH',
    nextPlayer: evaluation.nextPlayer,
    nextCrates,
    crateId: evaluation.crateId,
    crateFrom: evaluation.crateFrom,
    crateTo: evaluation.crateTo,
    targetId: evaluation.targetId,
    isMatch: evaluation.isMatch,
    isCornerDeadlock: evaluation.isCornerDeadlock,
    feedback,
  };
}

export type UndoValidationResult =
  | { valid: true; simulatedGates: Array<{ x: number; y: number; isOpen: boolean }> }
  | { valid: false; statusMessage: string; blockedAt: GridPos };

/**
 * Validates that restoring an undo snapshot will not place the player inside
 * a closed timed gate or leave board entities inconsistent.
 */
export function validateUndoSnapshot(
  level: LevelConfig,
  snap: MoveSnapshot,
  gates: ReadonlyArray<Pick<DynamicGateState, 'x' | 'y' | 'isOpen'>>,
  movingObstacles: ReadonlyArray<Pick<MovingObstacleState, 'x' | 'y'>> = []
): UndoValidationResult {
  const simulatedGates = gates.map((g) => ({
    x: g.x,
    y: g.y,
    isOpen:
      g.isOpen || snap.crates.some((c) => c.x === g.x && c.y === g.y),
  }));

  const gateAtPlayer = simulatedGates.find(
    (g) => g.x === snap.player.x && g.y === snap.player.y && !g.isOpen
  );
  if (gateAtPlayer) {
    return {
      valid: false,
      statusMessage: 'Wait for the pneumatic gate to open before undoing onto it.',
      blockedAt: { ...snap.player },
    };
  }

  const check = validateBoardStateConsistency(
    level,
    snap.player,
    snap.crates,
    simulatedGates,
    movingObstacles
  );
  if (!check.consistent) {
    return {
      valid: false,
      statusMessage: 'Cannot undo into an invalid board state (obstacle in the way).',
      blockedAt: { ...snap.player },
    };
  }

  return { valid: true, simulatedGates };
}

export type PathValidationResult =
  | { valid: true; path: Direction[] }
  | {
      valid: false;
      floatLabel: string;
      statusMessage: string;
      reason: string;
    };

/**
 * Validates a click/tap destination tile and returns a shortest valid path
 * or a descriptive rejection if the tile is blocked or unreachable.
 */
export function validatePathDestination(
  level: LevelConfig,
  playerPos: GridPos,
  targetCell: GridPos,
  crates: ReadonlyArray<Pick<CrateState, 'id' | 'x' | 'y'>>,
  gates: ReadonlyArray<Pick<DynamicGateState, 'x' | 'y' | 'isOpen'>>,
  movingObstacles: ReadonlyArray<Pick<MovingObstacleState, 'x' | 'y'>> = []
): PathValidationResult {
  const blockCause = getTileBlockCause(
    level,
    gates,
    targetCell.x,
    targetCell.y,
    movingObstacles
  );
  if (blockCause !== null) {
    if (blockCause === 'GATE_CLOSED') {
      return {
        valid: false,
        floatLabel: 'Gate Closed!',
        statusMessage: 'Wait for the pneumatic gate to open!',
        reason: 'GATE_CLOSED',
      };
    }
    if (blockCause === 'MOVING_OBSTACLE') {
      return {
        valid: false,
        floatLabel: 'Sentinel!',
        statusMessage: 'A moving sentinel occupies that tile!',
        reason: 'MOVING_OBSTACLE',
      };
    }
    return {
      valid: false,
      floatLabel: 'Blocked!',
      statusMessage: 'Walls and pillars cannot be selected!',
      reason: 'WALL_OR_OBSTACLE',
    };
  }

  const path = findPlayerPath(
    level,
    playerPos,
    targetCell,
    crates,
    gates,
    movingObstacles
  );
  if (path === null) {
    return {
      valid: false,
      floatLabel: 'No Path!',
      statusMessage: 'Cannot reach that tile right now!',
      reason: 'UNREACHABLE_TILE',
    };
  }

  return { valid: true, path };
}
