import { GAME_CONFIG } from './config';
import { getNextLevelId, LEVELS } from './levels';
import {
  LevelRecord,
  PlayerProgress,
  PlayerStatsSummary,
} from './types';

function createEmptyLevelRecord(): LevelRecord {
  return {
    completed: false,
    bestScore: 0,
    bestMoves: null,
    bestTimeSeconds: null,
    bestStars: 0,
  };
}

function buildDefaultLevels(): Record<number, LevelRecord> {
  const map: Record<number, LevelRecord> = {};
  for (const lvl of LEVELS) {
    map[lvl.id] = createEmptyLevelRecord();
  }
  return map;
}

function buildDefaultUnlocks(
  levels: Record<number, LevelRecord>,
  savedUnlocks?: Record<number, boolean>
): Record<number, boolean> {
  const unlocks: Record<number, boolean> = {};
  for (const lvl of LEVELS) {
    if (lvl.id <= 2) {
      unlocks[lvl.id] = true;
    } else {
      unlocks[lvl.id] = Boolean(
        savedUnlocks?.[lvl.id] ||
          levels[lvl.id - 1]?.completed ||
          levels[lvl.id]?.completed
      );
    }
  }
  return unlocks;
}

export function createDefaultProgress(): PlayerProgress {
  const levels = buildDefaultLevels();
  return {
    highScore: 0,
    completedGames: 0,
    totalScore: 0,
    bestScore: 0,
    soundEnabled: true,
    levels,
    unlockedLevels: buildDefaultUnlocks(levels),
  };
}

export function isLevelUnlocked(
  progress: PlayerProgress,
  levelId: number
): boolean {
  if (levelId <= 2) return true;
  return Boolean(
    progress.unlockedLevels?.[levelId] ||
      progress.levels[levelId - 1]?.completed ||
      progress.levels[levelId]?.completed
  );
}

export function getPlayerStats(progress: PlayerProgress): PlayerStatsSummary {
  const levelsCompleted = LEVELS.filter(
    (lvl) => progress.levels[lvl.id]?.completed
  ).length;

  const maxLevelBest = Object.values(progress.levels).reduce(
    (max, rec) => Math.max(max, rec.bestScore || 0),
    0
  );

  return {
    completedGames: Math.max(progress.completedGames ?? 0, levelsCompleted),
    totalScore: Math.max(progress.totalScore ?? 0, maxLevelBest),
    bestScore: Math.max(progress.bestScore ?? 0, maxLevelBest),
    levelsCompleted,
    totalLevels: LEVELS.length,
  };
}

export function loadProgress(): PlayerProgress {
  const defaults = createDefaultProgress();
  try {
    const raw = window.localStorage.getItem(GAME_CONFIG.storageKey);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const mergedLevels: Record<number, LevelRecord> = { ...defaults.levels };

    if (parsed.levels) {
      for (const [idStr, rec] of Object.entries(parsed.levels)) {
        const id = Number(idStr);
        if (!Number.isNaN(id)) {
          mergedLevels[id] = {
            ...createEmptyLevelRecord(),
            ...(rec ?? {}),
          };
        }
      }
    }

    const legacyCompletedCount = Object.values(mergedLevels).filter(
      (rec) => rec.completed
    ).length;
    const legacyTotalBest = Object.values(mergedLevels).reduce(
      (sum, rec) => sum + (rec.bestScore || 0),
      0
    );
    const legacyMaxSingle = Object.values(mergedLevels).reduce(
      (max, rec) => Math.max(max, rec.bestScore || 0),
      0
    );

    const parsedHigh =
      typeof parsed.highScore === 'number' ? parsed.highScore : 0;

    return {
      highScore: Math.max(parsedHigh, legacyTotalBest),
      completedGames:
        typeof parsed.completedGames === 'number'
          ? Math.max(0, parsed.completedGames)
          : legacyCompletedCount,
      totalScore:
        typeof parsed.totalScore === 'number'
          ? Math.max(0, parsed.totalScore)
          : Math.max(parsedHigh, legacyTotalBest),
      bestScore:
        typeof parsed.bestScore === 'number'
          ? Math.max(parsed.bestScore, legacyMaxSingle)
          : legacyMaxSingle,
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      levels: mergedLevels,
      unlockedLevels: buildDefaultUnlocks(mergedLevels, parsed.unlockedLevels),
    };
  } catch {
    return defaults;
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    window.localStorage.setItem(GAME_CONFIG.storageKey, JSON.stringify(progress));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function recordLevelVictory(
  current: PlayerProgress,
  levelId: number,
  score: number,
  moves: number,
  elapsedSeconds: number,
  stars = 1
): { next: PlayerProgress; isNewBest: boolean } {
  const prevLevel = current.levels[levelId] ?? createEmptyLevelRecord();

  const isNewBest = score > prevLevel.bestScore;

  const updatedLevel: LevelRecord = {
    completed: true,
    bestScore: Math.max(prevLevel.bestScore, score),
    bestMoves:
      prevLevel.bestMoves === null
        ? moves
        : Math.min(prevLevel.bestMoves, moves),
    bestTimeSeconds:
      prevLevel.bestTimeSeconds === null
        ? elapsedSeconds
        : Math.min(prevLevel.bestTimeSeconds, elapsedSeconds),
    bestStars: Math.max(prevLevel.bestStars ?? 0, stars),
  };

  const nextLevels = {
    ...current.levels,
    [levelId]: updatedLevel,
  };

  const nextUnlocks = buildDefaultUnlocks(nextLevels, current.unlockedLevels);
  nextUnlocks[levelId] = true;
  const nextId = getNextLevelId(levelId);
  if (nextId !== null) {
    nextUnlocks[nextId] = true;
  }

  const totalBest = Object.values(nextLevels).reduce(
    (sum, rec) => sum + (rec.bestScore || 0),
    0
  );
  const safeScore = Math.max(0, Math.round(score));

  const next: PlayerProgress = {
    ...current,
    highScore: Math.max(current.highScore, totalBest, safeScore),
    completedGames: (current.completedGames ?? 0) + 1,
    totalScore: (current.totalScore ?? 0) + safeScore,
    bestScore: Math.max(current.bestScore ?? 0, safeScore),
    levels: nextLevels,
    unlockedLevels: nextUnlocks,
  };

  saveProgress(next);
  return { next, isNewBest };
}
