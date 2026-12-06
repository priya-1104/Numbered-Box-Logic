import { validateCrateSelection } from './grid';
import { createGeneratedLevel, getLevelById, LEVELS } from './levels';
import {
  computeLiveScore,
  computeStarRating,
  computeVictoryScore,
  evaluateStep,
  isCrateCornerDeadlocked,
  isLevelCompleted,
  validateLevelRules,
  validatePlayerAction,
} from './rules';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Rule test failed: ${message}`);
  }
}

// 1. Cross-level consistency across ALL levels and generated variants
for (const lvl of LEVELS) {
  const report = validateLevelRules(lvl);
  assert(
    report.valid,
    `Level ${lvl.id} (${lvl.title}) failed rule consistency: ${report.errors.join(', ')}`
  );

  const remixed = createGeneratedLevel(lvl.id, 42 + lvl.id);
  const remixReport = validateLevelRules(remixed);
  assert(
    remixReport.valid,
    `Generated variant of Level ${lvl.id} failed rule consistency: ${remixReport.errors.join(', ')}`
  );
}

// 2. Reject invalid level configurations
{
  const lvl1 = getLevelById(1);
  const badOverlap = {
    ...lvl1,
    crates: [
      { id: 1, x: 2, y: 2 },
      { id: 2, x: 2, y: 2 },
    ],
  };
  const report = validateLevelRules(badOverlap);
  assert(!report.valid, 'Overlapping crates must fail validateLevelRules');

  const badStart = {
    ...lvl1,
    playerStart: { x: 0, y: 0 },
  };
  assert(!validateLevelRules(badStart).valid, 'Player start inside wall must fail');
}

// 3. Evaluate all step types (MOVE, BLOCKED, PUSH CORRECT/NEUTRAL/INCORRECT)
{
  const lvl1 = getLevelById(1);
  const crates = lvl1.crates.map((c) => ({ ...c }));

  // Normal floor move -> NEUTRAL
  const moveRes = evaluateStep(lvl1, { x: 1, y: 2 }, crates, [], 'UP');
  assert(moveRes.kind === 'MOVE' && moveRes.classification === 'NEUTRAL', 'Expected neutral MOVE up');

  // Wall collision -> BLOCKED + INCORRECT
  const wallRes = evaluateStep(lvl1, { x: 1, y: 1 }, crates, [], 'UP');
  assert(
    wallRes.kind === 'BLOCKED' &&
      wallRes.reason === 'WALL' &&
      wallRes.classification === 'INCORRECT',
    'Expected WALL BLOCKED'
  );

  // Pillar collision -> BLOCKED + INCORRECT
  const pillarRes = evaluateStep(lvl1, { x: 3, y: 1 }, crates, [], 'RIGHT');
  assert(
    pillarRes.kind === 'BLOCKED' &&
      pillarRes.reason === 'OBSTACLE' &&
      pillarRes.classification === 'INCORRECT',
    'Expected OBSTACLE BLOCKED'
  );

  // Pushing crate into another crate -> CRATE_BLOCKED
  const stackedCrates = [
    { id: 1, x: 2, y: 2 },
    { id: 2, x: 3, y: 2 },
  ];
  const crateBlockRes = evaluateStep(lvl1, { x: 1, y: 2 }, stackedCrates, [], 'RIGHT');
  assert(
    crateBlockRes.kind === 'BLOCKED' &&
      crateBlockRes.reason === 'CRATE_BLOCKED' &&
      crateBlockRes.blockedBy === 'CRATE',
    'Expected crate-into-crate CRATE_BLOCKED'
  );

  // Pushing crate onto matching target -> PUSH + isMatch + CORRECT
  const preMatchCrates = [
    { id: 1, x: 5, y: 4 },
    { id: 2, x: 2, y: 4 },
  ];
  const matchPush = evaluateStep(lvl1, { x: 4, y: 4 }, preMatchCrates, [], 'RIGHT');
  assert(
    matchPush.kind === 'PUSH' &&
      matchPush.isMatch &&
      matchPush.classification === 'CORRECT',
    'Expected CORRECT push onto matching target Pad 1'
  );

  // Pushing crate onto wrong target -> PUSH + !isMatch + INCORRECT
  const preWrongCrates = [
    { id: 1, x: 5, y: 2 },
    { id: 2, x: 2, y: 4 },
  ];
  const wrongPush = evaluateStep(lvl1, { x: 4, y: 2 }, preWrongCrates, [], 'RIGHT');
  assert(
    wrongPush.kind === 'PUSH' &&
      !wrongPush.isMatch &&
      wrongPush.targetId === 2 &&
      wrongPush.classification === 'INCORRECT',
    'Expected INCORRECT push onto wrong target Pad 2'
  );

  // Pushing crate into non-target static corner -> isCornerDeadlock + INCORRECT
  const preCornerCrates = [
    { id: 1, x: 1, y: 4 },
    { id: 2, x: 2, y: 4 },
  ];
  const deadlockPush = evaluateStep(lvl1, { x: 1, y: 3 }, preCornerCrates, [], 'DOWN');
  assert(
    deadlockPush.kind === 'PUSH' &&
      deadlockPush.isCornerDeadlock &&
      deadlockPush.classification === 'INCORRECT',
    'Expected corner deadlock INCORRECT push at (1,5)'
  );
  assert(
    isCrateCornerDeadlocked(lvl1, 1, { x: 1, y: 5 }),
    'Expected (1,5) to be flagged as corner deadlocked for Crate 1'
  );

  // Target square in a corner is NOT considered deadlocked for its own crate
  const lvl3 = getLevelById(3);
  assert(
    !isCrateCornerDeadlocked(lvl3, 3, { x: 11, y: 1 }),
    'Matching target Pad 3 in corner must NOT be flagged as deadlocked'
  );
}

// 4. Timed gate validation on Level 2 & Level 3
{
  const lvl3 = getLevelById(3);
  const closedGates = lvl3.gates.map((g) => ({ ...g, isOpen: false }));
  const openGates = lvl3.gates.map((g) => ({ ...g, isOpen: true }));
  const crates = lvl3.crates.map((c) => ({ ...c }));

  const closedRes = evaluateStep(lvl3, { x: 5, y: 3 }, crates, closedGates, 'RIGHT');
  assert(
    closedRes.kind === 'BLOCKED' && closedRes.reason === 'GATE_CLOSED',
    'Closed gate must block movement'
  );

  const openRes = evaluateStep(lvl3, { x: 5, y: 3 }, crates, openGates, 'RIGHT');
  assert(openRes.kind === 'MOVE', 'Open gate must allow movement');
}

// 5. Action state guard validation
{
  assert(
    !validatePlayerAction('MOVE', {
      isPlaying: false,
      isPaused: false,
      canUndo: false,
      hasSelection: false,
    }).allowed,
    'MOVE rejected when not playing'
  );
  assert(
    !validatePlayerAction('MOVE', {
      isPlaying: true,
      isPaused: true,
      canUndo: true,
      hasSelection: true,
    }).allowed,
    'MOVE rejected while paused'
  );
  assert(
    !validatePlayerAction('UNDO', {
      isPlaying: true,
      isPaused: false,
      canUndo: false,
      hasSelection: false,
    }).allowed,
    'UNDO rejected when history is empty'
  );
  assert(
    !validatePlayerAction('DESELECT_BOX', {
      isPlaying: true,
      isPaused: false,
      canUndo: false,
      hasSelection: false,
    }).allowed,
    'DESELECT_BOX rejected when nothing is selected'
  );
  assert(
    validatePlayerAction('PAUSE', {
      isPlaying: true,
      isPaused: false,
      canUndo: false,
      hasSelection: false,
    }).allowed,
    'PAUSE allowed during active play'
  );
}

// 6. Box selection rules & completion/scoring consistency
{
  const lvl2 = getLevelById(2);
  const openGates = lvl2.gates.map((g) => ({ ...g, isOpen: true }));
  const validSel = validateCrateSelection(
    lvl2,
    lvl2.playerStart,
    lvl2.crates[0],
    lvl2.crates,
    openGates
  );
  assert(validSel.allowed, 'Crate 1 on Level 2 should be selectable');

  const solvedCrates = lvl2.targets.map((t) => ({ id: t.id, x: t.x, y: t.y }));
  assert(isLevelCompleted(lvl2, solvedCrates), 'All matching targets completes level');
  assert(computeLiveScore(lvl2, solvedCrates) === 750, 'Live score matches 3 crates');
  assert(
    computeStarRating(lvl2.parMoves, lvl2.parMoves, lvl2.parTimeSeconds, lvl2.parTimeSeconds, 3, 3) === 3,
    'Par run with full hearts yields 3 stars'
  );
  assert(
    computeVictoryScore(lvl2, 3, lvl2.parMoves, lvl2.parTimeSeconds, 3) > 0,
    'Victory score positive'
  );
}

console.log('All game rule & action validation tests passed.');
