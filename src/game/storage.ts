import { GAME_CONFIG } from './config';
import { LEVELS } from './levels';
import { LevelRecord, PlayerProgress } from './types';

function createEmptyLevelRecord(): LevelRecord {
  return {
    completed: false,
    bestScore: 0,
    bestMoves: null,
    bestTimeSeconds: null,
  };
}

function buildDefaultLevels(): Record<number, LevelRecord> {
  const map: Record<number, LevelRecord> = {};
  for (const lvl of LEVELS) {
    map[lvl.id] = createEmptyLevelRecord();
  }
  return map;
}

function createDefaultProgress(): PlayerProgress {
  return {
    highScore: 0,
    soundEnabled: true,
    levels: buildDefaultLevels(),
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

    return {
      highScore: typeof parsed.highScore === 'number' ? parsed.highScore : 0,
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      levels: mergedLevels,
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
  elapsedSeconds: number
): { next: PlayerProgress; isNewBest: boolean } {
  const prevLevel = current.levels[levelId] ?? {
    completed: false,
    bestScore: 0,
    bestMoves: null,
    bestTimeSeconds: null,
  };

  const isNewBest = score > prevLevel.bestScore;

  const updatedLevel = {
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
  };

  const nextLevels = {
    ...current.levels,
    [levelId]: updatedLevel,
  };

  const totalBest = Object.values(nextLevels).reduce(
    (sum, rec) => sum + (rec.bestScore || 0),
    0
  );

  const next: PlayerProgress = {
    ...current,
    highScore: Math.max(current.highScore, totalBest, score),
    levels: nextLevels,
  };

  saveProgress(next);
  return { next, isNewBest };
}
