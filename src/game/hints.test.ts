import { computeNextMoveHint, getHintLimitForDifficulty } from './hints';
import { getLevelById } from './levels';
import { validatePlayerAction } from './rules';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Hint test failed: ${message}`);
  }
}

// 1. Difficulty limits enforce fewer hints on harder levels
{
  const beginner = getHintLimitForDifficulty('Beginner');
  const intermediate = getHintLimitForDifficulty('Intermediate');
  const advanced = getHintLimitForDifficulty('Advanced');
  const hard = getHintLimitForDifficulty('Hard');
  const expert = getHintLimitForDifficulty('Expert');

  assert(beginner === 3, 'Beginner limit should be 3');
  assert(intermediate === 3, 'Intermediate limit should be 3');
  assert(advanced === 2, 'Advanced limit should be 2');
  assert(hard === 1, 'Hard limit should be 1');
  assert(expert === 1, 'Expert limit should be 1');
  assert(
    beginner > advanced && advanced > hard,
    'Hint limits must decrease as difficulty rises'
  );
}

// 2. Action guard blocks HINT when hintsRemaining is 0
{
  const blocked = validatePlayerAction('HINT', {
    isPlaying: true,
    isPaused: false,
    canUndo: false,
    hasSelection: false,
    hintsRemaining: 0,
  });
  assert(!blocked.allowed, 'HINT must be blocked when 0 hints remain');

  const allowed = validatePlayerAction('HINT', {
    isPlaying: true,
    isPaused: false,
    canUndo: false,
    hasSelection: false,
    hintsRemaining: 1,
  });
  assert(allowed.allowed, 'HINT must be allowed when >= 1 hints remain');
}

// 3. Levels 1, 2, and 3 produce a valid single next push without exposing full solution
for (const levelId of [1, 2, 3]) {
  const lvl = getLevelById(levelId);
  const openGates = lvl.gates.map((g) => ({ x: g.x, y: g.y, isOpen: true }));
  const t0 = performance.now();
  const hint = computeNextMoveHint(lvl, lvl.playerStart, lvl.crates, openGates);
  const elapsedMs = performance.now() - t0;

  assert(
    hint.kind === 'NEXT_PUSH',
    `Level ${levelId} must return NEXT_PUSH hint (got ${hint.kind})`
  );
  assert(hint.dir !== null && hint.pushTo !== null && hint.standAt !== null, `Level ${levelId} hint must specify single crate & push`);
  assert(
    elapsedMs < 500,
    `Level ${levelId} hint computed fast (${elapsedMs.toFixed(1)}ms)`
  );
  // Ensure no multi-step sequence array or full solution dump exists on the hint object
  assert(
    !('solution' in hint) && !('steps' in hint) && !('path' in hint),
    'Hint output must never expose full solution sequence'
  );
}

// 4. Deadlocked state yields RECOVERY hint pointing to the trapped crate
{
  const lvl1 = getLevelById(1);
  const deadlockedCrates = [
    { id: 1, x: 1, y: 1 }, // trapped in top-left wall corner
    { id: 2, x: 2, y: 4 },
  ];
  const hint = computeNextMoveHint(lvl1, { x: 1, y: 2 }, deadlockedCrates, []);
  assert(
    hint.kind === 'RECOVERY' && hint.crateId === 1,
    'Deadlocked crate 1 should trigger RECOVERY hint'
  );
  assert(
    hint.message.includes('Undo') || hint.message.includes('Restart'),
    'Recovery hint should guide player to Undo or Restart'
  );
}

console.log('All hint system tests passed.');
