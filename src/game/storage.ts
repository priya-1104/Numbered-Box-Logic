import { GAME_CONFIG } from './config';
import { getNextLevelId, LEVELS } from './levels';
import { LevelRecord, PlayerProgress } from './types';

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

function createDefaultProgress(): PlayerProgress {
  const levels = buildDefaultLevels();
  return {
    highScore: 0,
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

    return {
      highScore: typeof parsed.highScore === 'number' ? parsed.highScore : 0,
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

  const next: PlayerProgress = {
    ...current,
    highScore: Math.max(current.highScore, totalBest, score),
    levels: nextLevels,
    unlockedLevels: nextUnlocks,
  };

  saveProgress(next);
  return { next, isNewBest };
}
