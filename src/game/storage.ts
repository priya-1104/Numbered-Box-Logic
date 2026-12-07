import {
  evaluateVictoryAchievements,
  reconcileAchievementsFromProgress,
  sanitizeAchievements,
} from './achievements';
import { GAME_CONFIG } from './config';
import { getHintLimitForDifficulty } from './hints';
import { getNextLevelId, LEVELS } from './levels';
import { validateBoardStateConsistency } from './moveValidator';
import { isLevelCompleted, validateLevelRules } from './rules';
import {
  AchievementId,
  Direction,
  LevelConfig,
  LevelRecord,
  MoveSnapshot,
  PlayerProgress,
  PlayerStatsSummary,
  SavedLevelSession,
} from './types';

const VALID_DIRECTIONS: ReadonlySet<string> = new Set([
  'UP',
  'DOWN',
  'LEFT',
  'RIGHT',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toSafeNonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.floor(value));
}

function toSafeOptionalNonNegInt(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return Math.floor(value);
}

function createEmptyLevelRecord(): LevelRecord {
  return {
    completed: false,
    bestScore: 0,
    bestMoves: null,
    bestTimeSeconds: null,
    bestStars: 0,
  };
}

function sanitizeLevelRecord(raw: unknown): LevelRecord {
  if (!isPlainObject(raw)) return createEmptyLevelRecord();
  const bestStarsRaw = toSafeNonNegInt(raw.bestStars, 0);
  return {
    completed: raw.completed === true,
    bestScore: toSafeNonNegInt(raw.bestScore, 0),
    bestMoves: toSafeOptionalNonNegInt(raw.bestMoves),
    bestTimeSeconds: toSafeOptionalNonNegInt(raw.bestTimeSeconds),
    bestStars: Math.min(3, bestStarsRaw),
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
  savedUnlocks?: Record<string, unknown>
): Record<number, boolean> {
  const unlocks: Record<number, boolean> = {};
  for (const lvl of LEVELS) {
    if (lvl.id <= 2) {
      unlocks[lvl.id] = true;
    } else {
      const savedFlag = savedUnlocks?.[String(lvl.id)] === true;
      unlocks[lvl.id] = Boolean(
        savedFlag ||
          levels[lvl.id - 1]?.completed ||
          levels[lvl.id]?.completed
      );
    }
  }
  return unlocks;
}

/**
 * Validates and sanitizes an in-progress level session before restoring it.
 * Rejects corrupted, incomplete, already-finished, or rule-violating states.
 */
export function sanitizeSavedSession(
  raw: unknown,
  unlockedLevels: Record<number, boolean>
): SavedLevelSession | null {
  if (!isPlainObject(raw)) return null;

  const levelId = toSafeNonNegInt(raw.levelId, 0);
  if (levelId < 1 || !unlockedLevels[levelId]) return null;

  if (!isPlainObject(raw.levelConfig)) return null;
  const lcRaw = raw.levelConfig;
  if (
    !Array.isArray(lcRaw.grid) ||
    !Array.isArray(lcRaw.crates) ||
    !Array.isArray(lcRaw.targets) ||
    !Array.isArray(lcRaw.hazards) ||
    !Array.isArray(lcRaw.gates)
  ) {
    return null;
  }
  const levelConfig = lcRaw as unknown as LevelConfig;
  if (levelConfig.id !== levelId) return null;

  try {
    const levelCheck = validateLevelRules(levelConfig);
    if (!levelCheck.valid) return null;
  } catch {
    return null;
  }

  if (!isPlainObject(raw.player)) return null;
  const px = toSafeOptionalNonNegInt(raw.player.x);
  const py = toSafeOptionalNonNegInt(raw.player.y);
  const facing =
    typeof raw.player.facing === 'string' && VALID_DIRECTIONS.has(raw.player.facing)
      ? (raw.player.facing as Direction)
      : 'RIGHT';
  if (px === null || py === null) return null;

  if (!Array.isArray(raw.crates) || raw.crates.length !== levelConfig.crates.length) {
    return null;
  }
  const crates: Array<{ id: number; x: number; y: number }> = [];
  const expectedIds = new Set(levelConfig.crates.map((c) => c.id));
  const seenIds = new Set<number>();

  for (const c of raw.crates) {
    if (!isPlainObject(c)) return null;
    const id = toSafeNonNegInt(c.id, 0);
    const x = toSafeOptionalNonNegInt(c.x);
    const y = toSafeOptionalNonNegInt(c.y);
    if (
      !expectedIds.has(id) ||
      seenIds.has(id) ||
      x === null ||
      y === null
    ) {
      return null;
    }
    seenIds.add(id);
    crates.push({ id, x, y });
  }

  // Validate against open gates so a crate/player on a walkable gate tile is accepted cleanly
  const openGates = levelConfig.gates.map((g) => ({
    x: g.x,
    y: g.y,
    isOpen: true,
  }));
  const boardCheck = validateBoardStateConsistency(
    levelConfig,
    { x: px, y: py },
    crates,
    openGates
  );
  if (!boardCheck.consistent) return null;

  // Do not restore a session that is already completed or out of hearts
  if (isLevelCompleted(levelConfig, crates)) return null;

  const hearts = toSafeNonNegInt(raw.hearts, levelConfig.maxHearts);
  if (hearts <= 0 || hearts > levelConfig.maxHearts) return null;

  const moves = toSafeNonNegInt(raw.moves, 0);
  const elapsedSeconds =
    typeof raw.elapsedSeconds === 'number' &&
    Number.isFinite(raw.elapsedSeconds) &&
    raw.elapsedSeconds >= 0
      ? raw.elapsedSeconds
      : 0;

  const maxHints = getHintLimitForDifficulty(levelConfig.difficulty);
  const hintsRemaining = Math.min(
    maxHints,
    toSafeNonNegInt(raw.hintsRemaining, maxHints)
  );

  // Sanitize undo history safely (drop malformed entries instead of crashing)
  const history: MoveSnapshot[] = [];
  if (Array.isArray(raw.history)) {
    for (const entry of raw.history.slice(-GAME_CONFIG.maxUndoHistory)) {
      if (!isPlainObject(entry) || !isPlainObject(entry.player) || !Array.isArray(entry.crates)) {
        continue;
      }
      const hx = toSafeOptionalNonNegInt(entry.player.x);
      const hy = toSafeOptionalNonNegInt(entry.player.y);
      const hFacing =
        typeof entry.facing === 'string' && VALID_DIRECTIONS.has(entry.facing)
          ? (entry.facing as Direction)
          : 'RIGHT';
      if (hx === null || hy === null) continue;

      const hCrates: Array<{ id: number; x: number; y: number }> = [];
      let validHistoryCrates = entry.crates.length === levelConfig.crates.length;
      for (const hc of entry.crates) {
        if (!isPlainObject(hc)) {
          validHistoryCrates = false;
          break;
        }
        const hcid = toSafeNonNegInt(hc.id, 0);
        const hcx = toSafeOptionalNonNegInt(hc.x);
        const hcy = toSafeOptionalNonNegInt(hc.y);
        if (!expectedIds.has(hcid) || hcx === null || hcy === null) {
          validHistoryCrates = false;
          break;
        }
        hCrates.push({ id: hcid, x: hcx, y: hcy });
      }
      if (!validHistoryCrates) continue;

      history.push({
        player: { x: hx, y: hy },
        facing: hFacing,
        crates: hCrates,
        moves: toSafeNonNegInt(entry.moves, 0),
      });
    }
  }

  return {
    levelId,
    levelConfig,
    player: { x: px, y: py, facing },
    crates,
    moves,
    hearts,
    elapsedSeconds,
    hintsRemaining,
    history,
    savedAt: toSafeNonNegInt(raw.savedAt, Date.now()),
  };
}

export function createDefaultProgress(): PlayerProgress {
  const levels = buildDefaultLevels();
  return {
    highScore: 0,
    completedGames: 0,
    totalScore: 0,
    bestScore: 0,
    soundEnabled: true,
    sfxEnabled: true,
    musicEnabled: true,
    soundVolume: 0.75,
    lastPlayedLevelId: 1,
    levels,
    unlockedLevels: buildDefaultUnlocks(levels),
    achievements: {},
    activeSession: null,
    tutorialCompleted: false,
  };
}

/**
 * Safely validates and normalizes any parsed localStorage JSON payload,
 * recovering clean defaults for missing or corrupted fields.
 */
export function sanitizeLoadedProgress(raw: unknown): PlayerProgress {
  const defaults = createDefaultProgress();
  if (!isPlainObject(raw)) return defaults;

  const mergedLevels: Record<number, LevelRecord> = { ...defaults.levels };
  if (isPlainObject(raw.levels)) {
    for (const [idStr, rec] of Object.entries(raw.levels)) {
      const id = Number(idStr);
      if (Number.isInteger(id) && id > 0) {
        mergedLevels[id] = sanitizeLevelRecord(rec);
      }
    }
  }

  const unlockedLevels = buildDefaultUnlocks(
    mergedLevels,
    isPlainObject(raw.unlockedLevels) ? raw.unlockedLevels : undefined
  );

  const legacyCompletedCount = Object.values(mergedLevels).filter(
    (rec) => rec.completed
  ).length;
  const legacyTotalBest = Object.values(mergedLevels).reduce(
    (sum, rec) => sum + rec.bestScore,
    0
  );
  const legacyMaxSingle = Object.values(mergedLevels).reduce(
    (max, rec) => Math.max(max, rec.bestScore),
    0
  );

  const parsedHigh = toSafeNonNegInt(raw.highScore, 0);
  const parsedCompletedGames =
    typeof raw.completedGames === 'number' && Number.isFinite(raw.completedGames)
      ? Math.max(legacyCompletedCount, Math.floor(raw.completedGames))
      : legacyCompletedCount;
  const parsedTotalScore =
    typeof raw.totalScore === 'number' && Number.isFinite(raw.totalScore)
      ? Math.max(0, Math.floor(raw.totalScore))
      : Math.max(parsedHigh, legacyTotalBest);
  const parsedBestScore =
    typeof raw.bestScore === 'number' && Number.isFinite(raw.bestScore)
      ? Math.max(legacyMaxSingle, Math.floor(raw.bestScore))
      : legacyMaxSingle;

  const rawLastLevel = toSafeNonNegInt(raw.lastPlayedLevelId, 1);
  const lastPlayedLevelId = unlockedLevels[rawLastLevel] ? rawLastLevel : 1;

  const sanitizedBest = parsedBestScore;
  const sanitizedTotal = Math.max(parsedTotalScore, parsedBestScore);
  const sanitizedAchievements = reconcileAchievementsFromProgress({
    completedGames: parsedCompletedGames,
    totalScore: sanitizedTotal,
    bestScore: sanitizedBest,
    levels: mergedLevels,
    achievements: sanitizeAchievements(raw.achievements),
  });

  const rawVolume =
    typeof raw.soundVolume === 'number' && Number.isFinite(raw.soundVolume)
      ? Math.min(1, Math.max(0, Math.round(raw.soundVolume * 100) / 100))
      : 0.75;

  return {
    highScore: Math.max(parsedHigh, legacyTotalBest),
    completedGames: parsedCompletedGames,
    totalScore: sanitizedTotal,
    bestScore: sanitizedBest,
    soundEnabled:
      typeof raw.soundEnabled === 'boolean' ? raw.soundEnabled : true,
    sfxEnabled:
      typeof raw.sfxEnabled === 'boolean' ? raw.sfxEnabled : true,
    musicEnabled:
      typeof raw.musicEnabled === 'boolean' ? raw.musicEnabled : true,
    soundVolume: rawVolume,
    lastPlayedLevelId,
    levels: mergedLevels,
    unlockedLevels,
    achievements: sanitizedAchievements,
    activeSession: sanitizeSavedSession(raw.activeSession, unlockedLevels),
    tutorialCompleted: raw.tutorialCompleted === true,
  };
}

/**
 * Parses a raw JSON string from localStorage and sanitizes it safely,
 * flagging whether recovery from malformed or invalid data occurred.
 */
export function parseStoredProgressJson(rawJson: string | null): {
  progress: PlayerProgress;
  wasRecovered: boolean;
} {
  const defaults = createDefaultProgress();
  if (!rawJson) {
    return { progress: defaults, wasRecovered: false };
  }
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!isPlainObject(parsed)) {
      return { progress: defaults, wasRecovered: true };
    }
    return { progress: sanitizeLoadedProgress(parsed), wasRecovered: false };
  } catch {
    return { progress: defaults, wasRecovered: true };
  }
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

export function hasSavedProgress(progress: PlayerProgress): boolean {
  const stats = getPlayerStats(progress);
  const hasCompletedAny = stats.levelsCompleted > 0 || stats.completedGames > 0;
  const hasScore =
    progress.highScore > 0 || stats.totalScore > 0 || stats.bestScore > 0;
  const hasExtraUnlock = LEVELS.some(
    (lvl) => lvl.id > 2 && isLevelUnlocked(progress, lvl.id)
  );
  const hasBadges = Object.keys(progress.achievements ?? {}).length > 0;
  return Boolean(
    hasCompletedAny ||
      hasScore ||
      hasExtraUnlock ||
      hasBadges ||
      progress.activeSession !== null ||
      !progress.soundEnabled ||
      progress.sfxEnabled === false ||
      progress.musicEnabled === false ||
      progress.tutorialCompleted === true ||
      (progress.soundVolume !== undefined && progress.soundVolume !== 0.75) ||
      (progress.lastPlayedLevelId ?? 1) > 1
  );
}

export function loadProgress(): PlayerProgress {
  const defaults = createDefaultProgress();
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return defaults;
    }
    const raw = window.localStorage.getItem(GAME_CONFIG.storageKey);
    const { progress, wasRecovered } = parseStoredProgressJson(raw);
    if (wasRecovered) {
      saveProgress(progress);
    }
    return progress;
  } catch {
    return defaults;
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(GAME_CONFIG.storageKey, JSON.stringify(progress));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function resetProgress(): PlayerProgress {
  const fresh = createDefaultProgress();
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(GAME_CONFIG.storageKey);
      window.localStorage.setItem(
        GAME_CONFIG.storageKey,
        JSON.stringify(fresh)
      );
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  return fresh;
}

export function updateLastPlayedLevel(
  current: PlayerProgress,
  levelId: number
): PlayerProgress {
  const unlocks =
    current.unlockedLevels ?? buildDefaultUnlocks(current.levels);
  if (!unlocks[levelId]) return current;
  const next: PlayerProgress = {
    ...current,
    lastPlayedLevelId: levelId,
  };
  saveProgress(next);
  return next;
}

export function saveActiveSession(
  current: PlayerProgress,
  session: SavedLevelSession | null
): PlayerProgress {
  const unlocks =
    current.unlockedLevels ?? buildDefaultUnlocks(current.levels);
  const safeSession = session ? sanitizeSavedSession(session, unlocks) : null;
  const next: PlayerProgress = {
    ...current,
    lastPlayedLevelId: safeSession?.levelId ?? current.lastPlayedLevelId ?? 1,
    activeSession: safeSession,
  };
  saveProgress(next);
  return next;
}

export function markTutorialCompleted(
  current: PlayerProgress,
  completed = true
): PlayerProgress {
  if (Boolean(current.tutorialCompleted) === completed) {
    return current;
  }
  const next: PlayerProgress = {
    ...current,
    tutorialCompleted: completed,
  };
  saveProgress(next);
  return next;
}

export function recordLevelVictory(
  current: PlayerProgress,
  levelId: number,
  score: number,
  moves: number,
  elapsedSeconds: number,
  stars = 1,
  heartsRemaining?: number
): {
  next: PlayerProgress;
  isNewBest: boolean;
  newlyUnlockedAchievements: AchievementId[];
} {
  const prevLevel = current.levels[levelId] ?? createEmptyLevelRecord();
  const safeScore = toSafeNonNegInt(score, 0);
  const safeMoves = toSafeNonNegInt(moves, 0);
  const safeSeconds = toSafeNonNegInt(elapsedSeconds, 0);
  const safeStars = Math.min(3, Math.max(1, toSafeNonNegInt(stars, 1)));

  const isNewBest = safeScore > prevLevel.bestScore;

  const updatedLevel: LevelRecord = {
    completed: true,
    bestScore: Math.max(prevLevel.bestScore, safeScore),
    bestMoves:
      prevLevel.bestMoves === null
        ? safeMoves
        : Math.min(prevLevel.bestMoves, safeMoves),
    bestTimeSeconds:
      prevLevel.bestTimeSeconds === null
        ? safeSeconds
        : Math.min(prevLevel.bestTimeSeconds, safeSeconds),
    bestStars: Math.max(prevLevel.bestStars ?? 0, safeStars),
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

  const nextCompletedGames = (current.completedGames ?? 0) + 1;
  const nextTotalScore = (current.totalScore ?? 0) + safeScore;
  const nextBestScore = Math.max(current.bestScore ?? 0, safeScore);

  const { achievements, newlyUnlocked } = evaluateVictoryAchievements(
    {
      completedGames: nextCompletedGames,
      totalScore: nextTotalScore,
      bestScore: nextBestScore,
      levels: nextLevels,
      achievements: current.achievements ?? {},
    },
    {
      levelId,
      moves: safeMoves,
      elapsedSeconds: safeSeconds,
      stars: safeStars,
      heartsRemaining,
    }
  );

  const next: PlayerProgress = {
    ...current,
    highScore: Math.max(current.highScore, totalBest, safeScore),
    completedGames: nextCompletedGames,
    totalScore: nextTotalScore,
    bestScore: nextBestScore,
    lastPlayedLevelId: levelId,
    levels: nextLevels,
    unlockedLevels: nextUnlocks,
    achievements,
    activeSession: null,
  };

  saveProgress(next);
  return {
    next,
    isNewBest,
    newlyUnlockedAchievements: newlyUnlocked,
  };
}
