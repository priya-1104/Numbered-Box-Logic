import {
  createDefaultProgress,
  getPlayerStats,
  recordLevelVictory,
} from './storage';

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

console.log('All player statistics & storage tests passed.');
