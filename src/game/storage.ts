import { PlayerProgress } from './types';

const STORAGE_KEY = 'numbered_box_logic_progress_v1';

const DEFAULT_PROGRESS: PlayerProgress = {
  highScore: 0,
  soundEnabled: true,
  levels: {
    1: {
      completed: false,
      bestScore: 0,
      bestMoves: null,
      bestTimeSeconds: null,
    },
    2: {
      completed: false,
      bestScore: 0,
      bestMoves: null,
      bestTimeSeconds: null,
    },
  },
};

export function loadProgress(): PlayerProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_PROGRESS);
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    return {
      highScore: typeof parsed.highScore === 'number' ? parsed.highScore : 0,
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      levels: {
        1: {
          ...DEFAULT_PROGRESS.levels[1],
          ...(parsed.levels?.[1] ?? {}),
        },
        2: {
          ...DEFAULT_PROGRESS.levels[2],
          ...(parsed.levels?.[2] ?? {}),
        },
      },
    };
  } catch {
    return structuredClone(DEFAULT_PROGRESS);
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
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
