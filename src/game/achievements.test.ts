import {
  ACHIEVEMENTS,
  getAchievementProgressSummary,
  sanitizeAchievements,
} from './achievements';
import { getLevelById } from './levels';
import { computeVictoryScore, computeVictoryScoreBreakdown } from './rules';
import {
  createDefaultProgress,
  getPlayerStats,
  loadProgress,
  recordLevelVictory,
  resetProgress,
  sanitizeLoadedProgress,
} from './storage';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Achievement test failed: ${message}`);
  }
}

// 1. Score breakdown awards level completion points and fewer-moves bonus
{
  const lvl1 = getLevelById(1); // parMoves = 34, parTimeSeconds = 45, 2 crates
  const breakdown = computeVictoryScoreBreakdown(lvl1, 2, 24, 30, 3);
  assert(
    breakdown.levelCompletionPoints === 1000,
    'Level 1 completion should award 1000 base points'
  );
  assert(
    breakdown.matchedCratesPoints === 500,
    '2 matched crates should award 500 points'
  );
  assert(
    breakdown.movesSaved === 10 && breakdown.fewerMovesBonus === 250,
    'Finishing 10 moves under par should award 250 bonus points'
  );
  assert(
    breakdown.total === computeVictoryScore(lvl1, 2, 24, 30, 3),
    'Breakdown total must equal computeVictoryScore'
  );

  const overPar = computeVictoryScoreBreakdown(lvl1, 2, 40, 60, 3);
  assert(
    overPar.movesSaved === 0 && overPar.fewerMovesBonus === 0,
    'Over-par moves should yield 0 fewer-moves bonus'
  );
}

// 2. Victory tracking updates Player Statistics and unlocks achievement badges persistently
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

  let p = createDefaultProgress();
  assert(
    getAchievementProgressSummary(p).unlockedCount === 0,
    'Fresh profile starts with 0 badges'
  );

  // Beat Level 1 under par moves (24 <= 34) and par time (30 <= 45) with 3 stars
  const v1 = recordLevelVictory(p, 1, 2380, 24, 30, 3, 3);
  p = v1.next;
  assert(
    v1.newlyUnlockedAchievements.includes('first_shift') &&
      v1.newlyUnlockedAchievements.includes('efficiency_expert') &&
      v1.newlyUnlockedAchievements.includes('speed_solver') &&
      v1.newlyUnlockedAchievements.includes('three_star_ace'),
    'Level 1 fast/efficient 3-star clear should unlock 4 badges'
  );
  assert(
    !v1.newlyUnlockedAchievements.includes('untouchable'),
    'Level 1 (no hazards) should not unlock Untouchable'
  );

  // Beat Level 2 (hazard level) with full 3 hearts & 3 stars -> unlocks Untouchable + Score Hunter
  const v2 = recordLevelVictory(p, 2, 3400, 48, 70, 3, 3);
  p = v2.next;
  assert(
    v2.newlyUnlockedAchievements.includes('untouchable') &&
      v2.newlyUnlockedAchievements.includes('score_hunter'),
    'Flawless high-scoring Level 2 clear unlocks Untouchable and Score Hunter'
  );

  // Beat Level 3 with 3 stars -> unlocks Expert Champion + Grand Architect (all 8 badges!)
  const v3 = recordLevelVictory(p, 3, 4500, 95, 130, 3, 3);
  p = v3.next;
  assert(
    v3.newlyUnlockedAchievements.includes('expert_champion') &&
      v3.newlyUnlockedAchievements.includes('master_architect'),
    'Clearing Level 3 with 3 stars unlocks Expert Champion and Grand Architect'
  );

  const summary = getAchievementProgressSummary(p);
  assert(
    summary.unlockedCount === ACHIEVEMENTS.length,
    'All 8 achievement badges should now be unlocked'
  );

  // Verify Player Statistics & Badges survive reload from localStorage
  const reloaded = loadProgress();
  const stats = getPlayerStats(reloaded);
  assert(stats.completedGames === 3, 'Completed games saved as 3');
  assert(stats.totalScore === 10280, 'Total score accumulated to 10280');
  assert(stats.bestScore === 4500, 'Best score saved as 4500');
  assert(stats.levelsCompleted === 3, 'Levels completed saved as 3');
  assert(
    getAchievementProgressSummary(reloaded).unlockedCount === ACHIEVEMENTS.length,
    'All unlocked achievement badges survive page refresh'
  );

  // Reset clears badges as well
  const afterReset = resetProgress();
  assert(
    getAchievementProgressSummary(afterReset).unlockedCount === 0,
    'Reset clears unlocked achievement badges'
  );
}

// 3. Corrupted achievement payloads are sanitized and reconciled cleanly
{
  const sanitized = sanitizeAchievements({
    first_shift: { unlockedAt: 12345, levelId: 1 },
    non_existent_badge: { unlockedAt: 999 },
    efficiency_expert: 'corrupted',
  });
  assert(Boolean(sanitized.first_shift), 'Valid badge kept');
  assert(!('non_existent_badge' in sanitized), 'Unknown badge ID stripped');
  assert(!sanitized.efficiency_expert, 'Malformed badge record dropped');

  const reconciled = sanitizeLoadedProgress({
    completedGames: 1,
    bestScore: 2600,
    totalScore: 2600,
    levels: {
      1: { completed: true, bestScore: 2600, bestMoves: 25, bestTimeSeconds: 30, bestStars: 3 },
    },
    achievements: {},
  });
  assert(
    Boolean(reconciled.achievements?.first_shift) &&
      Boolean(reconciled.achievements?.efficiency_expert) &&
      Boolean(reconciled.achievements?.score_hunter),
    'Reconciliation restores earned achievement badges from saved level stats'
  );
}

console.log('All advanced scoring & achievement tests passed.');
