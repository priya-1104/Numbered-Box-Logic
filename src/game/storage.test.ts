import { GAME_CONFIG } from './config';
import { getLevelById } from './levels';
import {
  createDefaultProgress,
  getPlayerStats,
  hasSavedProgress,
  loadProgress,
  markTutorialCompleted,
  parseStoredProgressJson,
  recordLevelVictory,
  resetProgress,
  sanitizeLoadedProgress,
  saveActiveSession,
  saveProgress,
  updateLastPlayedLevel,
} from './storage';
import { SavedLevelSession } from './types';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Storage test failed: ${message}`);
  }
}

// 1. Default progress starts all player statistics at 0
{
  const initial = createDefaultProgress();
  const stats = getPlayerStats(initial);
  assert(stats.completedGames === 0, 'Initial completedGames must be 0');
  assert(stats.totalScore === 0, 'Initial totalScore must be 0');
  assert(stats.bestScore === 0, 'Initial bestScore must be 0');
  assert(stats.levelsCompleted === 0, 'Initial levelsCompleted must be 0');
  assert(stats.totalLevels === 3, 'Total levels should be 3');
  assert(initial.activeSession === null, 'Initial activeSession must be null');
  assert(initial.tutorialCompleted === false, 'Initial tutorialCompleted must be false');
  assert(!hasSavedProgress(initial), 'Fresh default progress has no saved changes');
}

// 2. Completing games updates completedGames, totalScore, bestScore, and levelsCompleted after every victory
{
  let progress = createDefaultProgress();

  // First victory on Level 1 (score 1400)
  const r1 = recordLevelVictory(progress, 1, 1400, 30, 35, 3);
  progress = r1.next;
  let stats = getPlayerStats(progress);
  assert(r1.isNewBest, 'First win on Level 1 should be a new best');
  assert(stats.completedGames === 1, 'Completed games should be 1');
  assert(stats.totalScore === 1400, 'Total score should be 1400');
  assert(stats.bestScore === 1400, 'Best score should be 1400');
  assert(stats.levelsCompleted === 1, 'Levels completed should be 1');
  assert(hasSavedProgress(progress), 'Completed level marks saved progress');

  // Replay Level 1 with higher score (1650)
  const r2 = recordLevelVictory(progress, 1, 1650, 24, 28, 3);
  progress = r2.next;
  stats = getPlayerStats(progress);
  assert(r2.isNewBest, 'Higher score on Level 1 should be a new best');
  assert(stats.completedGames === 2, 'Completed games increments to 2 on replay');
  assert(stats.totalScore === 3050, 'Total score accumulates to 3050');
  assert(stats.bestScore === 1650, 'Best score updates to 1650');
  assert(stats.levelsCompleted === 1, 'Unique levels completed remains 1');

  // First victory on Level 2 with lower score (1200) -> unlocks Level 3
  const r3 = recordLevelVictory(progress, 2, 1200, 55, 90, 2);
  progress = r3.next;
  stats = getPlayerStats(progress);
  assert(stats.completedGames === 3, 'Completed games increments to 3');
  assert(stats.totalScore === 4250, 'Total score accumulates to 4250');
  assert(stats.bestScore === 1650, 'Best score stays at highest single score 1650');
  assert(stats.levelsCompleted === 2, 'Levels completed increments to 2');
  assert(progress.unlockedLevels?.[3] === true, 'Level 3 unlocks after Level 2 victory');

  // Complete Level 3 (score 3100)
  const r4 = recordLevelVictory(progress, 3, 3100, 102, 140, 3);
  progress = r4.next;
  stats = getPlayerStats(progress);
  assert(stats.completedGames === 4, 'Completed games increments to 4');
  assert(stats.totalScore === 7350, 'Total score accumulates to 7350');
  assert(stats.bestScore === 3100, 'Best score updates to 3100');
  assert(stats.levelsCompleted === 3, 'All 3 levels completed');
}

// 3. Corrupted, malformed JSON, or invalid saved data recovers safely to valid progress
{
  const fromBadJson = parseStoredProgressJson('{corrupted_json');
  assert(fromBadJson.wasRecovered, 'Malformed JSON should flag wasRecovered');
  assert(fromBadJson.progress.highScore === 0, 'Malformed JSON falls back to 0 highScore');

  const fromMissing = parseStoredProgressJson(null);
  assert(!fromMissing.wasRecovered, 'Missing key returns defaults cleanly');
  assert(fromMissing.progress.soundEnabled === true, 'Missing key defaults soundEnabled true');

  const fromNull = sanitizeLoadedProgress(null);
  assert(fromNull.highScore === 0, 'Null payload resets to default highScore');
  assert(fromNull.soundEnabled === true, 'Null payload resets soundEnabled to true');
  assert(fromNull.activeSession === null, 'Null payload resets activeSession to null');

  const fromArray = sanitizeLoadedProgress([1, 2, 3]);
  assert(fromArray.unlockedLevels?.[1] === true, 'Array payload restores Level 1 unlock');
  assert(fromArray.unlockedLevels?.[3] === false, 'Array payload keeps Level 3 locked');

  const corruptedNumbers = sanitizeLoadedProgress({
    highScore: Number.NaN,
    completedGames: -10,
    totalScore: Infinity,
    bestScore: 'invalid',
    soundEnabled: false,
    lastPlayedLevelId: 99,
    levels: {
      1: {
        completed: true,
        bestScore: -500,
        bestMoves: -2,
        bestTimeSeconds: Number.NaN,
        bestStars: 99,
      },
      2: 'bad-record',
    },
    unlockedLevels: { 3: 'yes' },
  });
  assert(corruptedNumbers.soundEnabled === false, 'Valid soundEnabled setting preserved');
  assert(corruptedNumbers.lastPlayedLevelId === 1, 'Invalid lastPlayedLevelId falls back safely to 1');
  assert(corruptedNumbers.levels[1].completed === true, 'Valid completed boolean preserved');
  assert(corruptedNumbers.levels[1].bestScore === 0, 'Negative bestScore clamped to 0');
  assert(corruptedNumbers.levels[1].bestMoves === null, 'Negative bestMoves sanitized to null');
  assert(corruptedNumbers.levels[1].bestStars === 3, 'Excessive stars clamped to 3');
  assert(corruptedNumbers.unlockedLevels?.[3] === false, 'Non-boolean unlock for Level 3 stays locked');
}

// 4. Active session validation rejects invalid states and restores valid states, clearing on victory
{
  const level1 = getLevelById(1);
  let progress = createDefaultProgress();

  // Valid in-progress session on Level 1 (crate 1 pushed 1 step, crate 2 moved away from start)
  const validSession: SavedLevelSession = {
    levelId: 1,
    levelConfig: level1,
    player: { x: 2, y: 2, facing: 'RIGHT' },
    crates: [
      { id: 1, x: 4, y: 2 },
      { id: 2, x: 5, y: 4 },
    ],
    moves: 4,
    hearts: 3,
    elapsedSeconds: 17.5,
    hintsRemaining: 2,
    history: [
      {
        player: { x: 1, y: 2 },
        facing: 'RIGHT',
        crates: level1.crates.map((c) => ({ ...c })),
        moves: 0,
      },
    ],
    savedAt: Date.now(),
  };

  progress = saveActiveSession(progress, validSession);
  assert(progress.activeSession !== null, 'Valid active session should persist');
  assert(progress.activeSession?.moves === 4, 'Saved moves preserved');
  assert(progress.activeSession?.elapsedSeconds === 17.5, 'Saved elapsedSeconds preserved');

  // Victory clears activeSession
  const win = recordLevelVictory(progress, 1, 1500, 20, 30, 3);
  assert(win.next.activeSession === null, 'Completing a level clears activeSession');

  // Reject locked Level 3 session when Level 2 is not yet completed
  const level3 = getLevelById(3);
  const lockedSession = sanitizeLoadedProgress({
    ...createDefaultProgress(),
    activeSession: {
      levelId: 3,
      levelConfig: level3,
      player: { ...level3.playerStart, facing: 'RIGHT' },
      crates: level3.crates.map((c) => ({ ...c })),
      moves: 3,
      hearts: 3,
      elapsedSeconds: 12,
      hintsRemaining: 1,
      history: [],
      savedAt: Date.now(),
    },
  });
  assert(lockedSession.activeSession === null, 'Session for locked Level 3 must be rejected');

  // Reject overlapping crate/wall session on Level 1
  const invalidBoardSession = sanitizeLoadedProgress({
    ...createDefaultProgress(),
    activeSession: {
      ...validSession,
      player: { x: 0, y: 0, facing: 'UP' }, // Wall tile
    },
  });
  assert(invalidBoardSession.activeSession === null, 'Session with player on wall must be rejected');

  // Reject already-solved session
  const solvedSession = sanitizeLoadedProgress({
    ...createDefaultProgress(),
    activeSession: {
      ...validSession,
      crates: level1.targets.map((t) => ({ id: t.id, x: t.x, y: t.y })),
    },
  });
  assert(solvedSession.activeSession === null, 'Already completed board session must be rejected');
}

// 5. Full browser localStorage round-trip (refresh survival, corruption auto-repair, and resetProgress)
{
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, val: string) => {
      store.set(key, val);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
  (globalThis as unknown as { window: { localStorage: typeof mockLocalStorage } }).window = {
    localStorage: mockLocalStorage,
  };

  // Save sound toggle, level 2 win (unlocking level 3), lastPlayedLevelId, and active session
  let p = createDefaultProgress();
  p = { ...p, soundEnabled: false };
  saveProgress(p);
  p = recordLevelVictory(p, 2, 2400, 48, 70, 3).next;
  p = updateLastPlayedLevel(p, 3);
  const lvl3 = getLevelById(3);
  p = saveActiveSession(p, {
    levelId: 3,
    levelConfig: lvl3,
    player: { x: 2, y: 3, facing: 'RIGHT' },
    crates: lvl3.crates.map((c) => ({ ...c })),
    moves: 2,
    hearts: 3,
    elapsedSeconds: 9,
    hintsRemaining: 1,
    history: [],
    savedAt: Date.now(),
  });

  // Simulate page reload / reopen via loadProgress()
  const reloaded = loadProgress();
  assert(reloaded.soundEnabled === false, 'Sound setting survives page refresh');
  assert(reloaded.levels[2].completed === true, 'Completed Level 2 survives page refresh');
  assert(reloaded.unlockedLevels?.[3] === true, 'Unlocked Level 3 survives page refresh');
  assert(reloaded.totalScore === 2400 && reloaded.bestScore === 2400, 'Scores survive refresh');
  assert(reloaded.lastPlayedLevelId === 3, 'Last played level survives refresh');
  assert(reloaded.activeSession?.levelId === 3 && reloaded.activeSession.moves === 2, 'Active session survives refresh');

  // Simulate corrupted localStorage payload -> loadProgress() recovers cleanly and repairs storage
  mockLocalStorage.setItem(GAME_CONFIG.storageKey, '<<<not-json>>>');
  const repaired = loadProgress();
  assert(repaired.highScore === 0 && repaired.unlockedLevels?.[3] === false, 'Corrupted storage recovers to defaults');
  assert(mockLocalStorage.getItem(GAME_CONFIG.storageKey) !== '<<<not-json>>>', 'Corrupted storage is replaced with valid defaults');

  // Tutorial completion survives refresh and resets on resetProgress()
  let t = createDefaultProgress();
  t = markTutorialCompleted(t, true);
  assert(t.tutorialCompleted === true, 'markTutorialCompleted sets flag true');
  assert(hasSavedProgress(t), 'Completed tutorial marks saved progress');
  const reloadedTut = loadProgress();
  assert(reloadedTut.tutorialCompleted === true, 'tutorialCompleted survives refresh');

  const sanitizedBadTut = sanitizeLoadedProgress({ tutorialCompleted: 'invalid' });
  assert(sanitizedBadTut.tutorialCompleted === false, 'Invalid tutorialCompleted sanitizes to false');

  // Re-populate and test resetProgress()
  saveProgress(p);
  const afterReset = resetProgress();
  const reloadedAfterReset = loadProgress();
  assert(!hasSavedProgress(afterReset), 'resetProgress returns clean default state');
  assert(
    reloadedAfterReset.levels[2].completed === false &&
      reloadedAfterReset.unlockedLevels?.[3] === false &&
      reloadedAfterReset.totalScore === 0 &&
      reloadedAfterReset.bestScore === 0 &&
      reloadedAfterReset.completedGames === 0 &&
      reloadedAfterReset.soundEnabled === true &&
      reloadedAfterReset.tutorialCompleted === false &&
      reloadedAfterReset.activeSession === null,
    'resetProgress clears all persisted progress across reloads'
  );
}

console.log('All player statistics & storage tests passed.');
