import { getLevelById, LEVELS } from './levels';
import {
  validateAndPlanMove,
  validateBoardStateConsistency,
  validatePathDestination,
  validateUndoSnapshot,
} from './moveValidator';
import type { MoveSnapshot } from './types';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`MoveValidator test failed: ${message}`);
  }
}

// 1. All initial level board states pass state consistency
for (const lvl of LEVELS) {
  const openGates = lvl.gates.map((g) => ({
    x: g.x,
    y: g.y,
    isOpen: true,
  }));
  const check = validateBoardStateConsistency(
    lvl,
    lvl.playerStart,
    lvl.crates,
    openGates
  );
  assert(
    check.consistent,
    `Level ${lvl.id} initial state must be consistent: ${check.errors.join(', ')}`
  );
}

// 2. State consistency detector catches every invalid board state
{
  const lvl1 = getLevelById(1);
  assert(
    !validateBoardStateConsistency(
      lvl1,
      { x: 2, y: 2 }, // overlaps Crate 1!
      lvl1.crates,
      []
    ).consistent,
    'Must reject player overlapping a crate'
  );

  assert(
    !validateBoardStateConsistency(
      lvl1,
      { x: 0, y: 0 }, // wall!
      lvl1.crates,
      []
    ).consistent,
    'Must reject player inside a wall'
  );

  assert(
    !validateBoardStateConsistency(
      lvl1,
      lvl1.playerStart,
      [
        { id: 1, x: 2, y: 2 },
        { id: 2, x: 2, y: 2 },
      ],
      []
    ).consistent,
    'Must reject two crates on the same tile'
  );

  assert(
    !validateBoardStateConsistency(
      lvl1,
      lvl1.playerStart,
      [
        { id: 1, x: 2, y: 2 },
        { id: 1, x: 2, y: 4 },
      ],
      []
    ).consistent,
    'Must reject duplicate crate IDs'
  );
}

// 3. Reject invalid directional moves without mutating inputs
{
  const lvl1 = getLevelById(1);
  const crates = lvl1.crates.map((c) => ({ ...c }));

  // Inactive / paused rejection
  const pausedPlan = validateAndPlanMove({
    level: lvl1,
    playerPos: { x: 1, y: 2 },
    crates,
    gates: [],
    dir: 'UP',
    isPlaying: true,
    isPaused: true,
  });
  assert(
    !pausedPlan.valid && pausedPlan.reason === 'GAME_PAUSED',
    'Paused move must be rejected'
  );

  // Wall rejection
  const wallPlan = validateAndPlanMove({
    level: lvl1,
    playerPos: { x: 1, y: 2 },
    crates,
    gates: [],
    dir: 'LEFT',
    isPlaying: true,
    isPaused: false,
  });
  assert(
    !wallPlan.valid &&
      wallPlan.reason === 'WALL' &&
      wallPlan.floatLabel === 'Wall!' &&
      wallPlan.shouldFlash,
    'Wall move must be rejected with helpful feedback'
  );

  // Two-crate push rejection
  const blockedPush = validateAndPlanMove({
    level: lvl1,
    playerPos: { x: 1, y: 2 },
    crates: [
      { id: 1, x: 2, y: 2 },
      { id: 2, x: 3, y: 2 },
    ],
    gates: [],
    dir: 'RIGHT',
    isPlaying: true,
    isPaused: false,
  });
  assert(
    !blockedPush.valid &&
      blockedPush.reason === 'CRATE_BLOCKED' &&
      blockedPush.floatLabel === '2 Boxes!',
    'Pushing two crates at once must be rejected with 2 Boxes feedback'
  );

  // Inconsistent pre-move state rejection
  const corruptedPlan = validateAndPlanMove({
    level: lvl1,
    playerPos: { x: 2, y: 2 }, // overlapping Crate 1
    crates,
    gates: [],
    dir: 'RIGHT',
    isPlaying: true,
    isPaused: false,
  });
  assert(
    !corruptedPlan.valid && corruptedPlan.reason === 'STATE_INCONSISTENT',
    'Inconsistent pre-move state must be rejected'
  );
}

// 4. Valid moves, pushes, gate-hold consistency, and correct/incorrect feedback
{
  const lvl3 = getLevelById(3);
  const closedGates = lvl3.gates.map((g) => ({
    x: g.x,
    y: g.y,
    isOpen: false,
  }));

  // Pushing crate onto closed gate is rejected cleanly
  const pushClosedGate = validateAndPlanMove({
    level: lvl3,
    playerPos: { x: 4, y: 3 },
    crates: [
      { id: 1, x: 5, y: 3 },
      { id: 2, x: 3, y: 5 },
      { id: 3, x: 7, y: 5 },
    ],
    gates: closedGates,
    dir: 'RIGHT',
    isPlaying: true,
    isPaused: false,
  });
  assert(
    !pushClosedGate.valid &&
      pushClosedGate.reason === 'CRATE_BLOCKED' &&
      pushClosedGate.blockedBy === 'GATE_CLOSED',
    'Pushing crate onto closed gate must be rejected'
  );

  // Pushing crate onto open gate is valid and holds gate open
  const openGates = lvl3.gates.map((g) => ({
    x: g.x,
    y: g.y,
    isOpen: true,
  }));
  const pushOpenGate = validateAndPlanMove({
    level: lvl3,
    playerPos: { x: 4, y: 3 },
    crates: [
      { id: 1, x: 5, y: 3 },
      { id: 2, x: 3, y: 5 },
      { id: 3, x: 7, y: 5 },
    ],
    gates: openGates,
    dir: 'RIGHT',
    isPlaying: true,
    isPaused: false,
  });
  assert(
    pushOpenGate.valid &&
      pushOpenGate.kind === 'PUSH' &&
      pushOpenGate.crateTo.x === 6 &&
      pushOpenGate.crateTo.y === 3,
    'Pushing crate onto open gate must succeed'
  );

  // Matching pad produces CORRECT feedback; corner trap produces INCORRECT feedback
  const lvl1 = getLevelById(1);
  const matchPlan = validateAndPlanMove({
    level: lvl1,
    playerPos: { x: 4, y: 4 },
    crates: [
      { id: 1, x: 5, y: 4 },
      { id: 2, x: 2, y: 4 },
    ],
    gates: [],
    dir: 'RIGHT',
    isPlaying: true,
    isPaused: false,
  });
  assert(
    matchPlan.valid &&
      matchPlan.kind === 'PUSH' &&
      matchPlan.feedback.classification === 'CORRECT' &&
      matchPlan.feedback.floatLabel === 'Pad 1 Locked!',
    'Matching target push must yield CORRECT feedback'
  );

  const cornerPlan = validateAndPlanMove({
    level: lvl1,
    playerPos: { x: 1, y: 3 },
    crates: [
      { id: 1, x: 1, y: 4 },
      { id: 2, x: 2, y: 4 },
    ],
    gates: [],
    dir: 'DOWN',
    isPlaying: true,
    isPaused: false,
  });
  assert(
    cornerPlan.valid &&
      cornerPlan.kind === 'PUSH' &&
      cornerPlan.isCornerDeadlock &&
      cornerPlan.feedback.classification === 'INCORRECT',
    'Corner trap push must yield INCORRECT deadlock feedback'
  );
}

// 5. Undo snapshot validation prevents undoing into a closed pneumatic gate
{
  const lvl3 = getLevelById(3);
  const closedGates = lvl3.gates.map((g) => ({
    x: g.x,
    y: g.y,
    isOpen: false,
  }));
  const openGates = lvl3.gates.map((g) => ({
    x: g.x,
    y: g.y,
    isOpen: true,
  }));

  const snapOnGate: MoveSnapshot = {
    player: { x: 6, y: 3 }, // gate tile!
    facing: 'RIGHT',
    crates: lvl3.crates.map((c) => ({ ...c })),
    moves: 10,
  };

  const blockedUndo = validateUndoSnapshot(lvl3, snapOnGate, closedGates);
  assert(!blockedUndo.valid, 'Undo onto closed gate must be rejected');

  const allowedUndo = validateUndoSnapshot(lvl3, snapOnGate, openGates);
  assert(allowedUndo.valid, 'Undo onto open gate must be allowed');
}

// 6. Path destination validation
{
  const lvl2 = getLevelById(2);
  const closedGates = lvl2.gates.map((g) => ({
    x: g.x,
    y: g.y,
    isOpen: false,
  }));
  const wallDest = validatePathDestination(
    lvl2,
    lvl2.playerStart,
    { x: 0, y: 0 },
    lvl2.crates,
    closedGates
  );
  assert(!wallDest.valid && wallDest.reason === 'WALL_OR_OBSTACLE', 'Wall destination rejected');

  const closedGateDest = validatePathDestination(
    lvl2,
    lvl2.playerStart,
    { x: 4, y: 2 },
    lvl2.crates,
    closedGates
  );
  assert(!closedGateDest.valid && closedGateDest.reason === 'GATE_CLOSED', 'Closed gate destination rejected');

  const validDest = validatePathDestination(
    lvl2,
    lvl2.playerStart,
    { x: 2, y: 1 },
    lvl2.crates,
    closedGates
  );
  assert(validDest.valid && validDest.path.length === 1, 'Adjacent walkable tile path valid');
}

console.log('All move validation & state consistency tests passed.');
