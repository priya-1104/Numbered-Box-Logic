import { getLevelById, LEVELS } from './levels';
import {
  AchievementId,
  AchievementUnlockRecord,
  PlayerProgress,
} from './types';

export type AchievementRarity = 'Common' | 'Rare' | 'Epic' | 'Legendary';

export interface AchievementDefinition {
  id: AchievementId;
  title: string;
  description: string;
  rarity: AchievementRarity;
  icon: 'flag' | 'zap' | 'timer' | 'shield' | 'star' | 'gem' | 'crown' | 'trophy';
}

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'first_shift',
    title: 'First Shift',
    description: 'Complete your first Numbered Box Logic level.',
    rarity: 'Common',
    icon: 'flag',
  },
  {
    id: 'efficiency_expert',
    title: 'Move Optimizer',
    description: 'Clear any level using fewer moves than the par target.',
    rarity: 'Rare',
    icon: 'zap',
  },
  {
    id: 'speed_solver',
    title: 'Chrono Runner',
    description: 'Finish any level faster than its par completion time.',
    rarity: 'Rare',
    icon: 'timer',
  },
  {
    id: 'untouchable',
    title: 'Untouchable',
    description: 'Clear a hazard level (Level 2 or 3) without losing a heart.',
    rarity: 'Epic',
    icon: 'shield',
  },
  {
    id: 'three_star_ace',
    title: 'Star Collector',
    description: 'Earn a 3-Star rating on any level.',
    rarity: 'Rare',
    icon: 'star',
  },
  {
    id: 'score_hunter',
    title: 'Point Vanguard',
    description: 'Reach 2,500+ Best Score or 5,000+ Total Score.',
    rarity: 'Rare',
    icon: 'gem',
  },
  {
    id: 'expert_champion',
    title: 'Expert Champion',
    description: 'Conquer Level 3 – Expert Challenge.',
    rarity: 'Legendary',
    icon: 'crown',
  },
  {
    id: 'master_architect',
    title: 'Grand Architect',
    description: 'Earn 3 Stars on every handcrafted level (3/3).',
    rarity: 'Legendary',
    icon: 'trophy',
  },
];

const VALID_ACHIEVEMENT_IDS: ReadonlySet<string> = new Set(
  ACHIEVEMENTS.map((a) => a.id)
);

export function getAchievementById(
  id: AchievementId
): AchievementDefinition {
  return ACHIEVEMENTS.find((a) => a.id === id) ?? ACHIEVEMENTS[0];
}

export function sanitizeAchievements(
  raw: unknown
): Partial<Record<AchievementId, AchievementUnlockRecord>> {
  const result: Partial<Record<AchievementId, AchievementUnlockRecord>> = {};
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return result;
  }

  for (const [key, value] of Object.entries(raw)) {
    if (!VALID_ACHIEVEMENT_IDS.has(key)) continue;
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      continue;
    }
    const rec = value as Record<string, unknown>;
    const unlockedAt =
      typeof rec.unlockedAt === 'number' &&
      Number.isFinite(rec.unlockedAt) &&
      rec.unlockedAt >= 0
        ? Math.floor(rec.unlockedAt)
        : Date.now();
    const levelId =
      typeof rec.levelId === 'number' &&
      Number.isInteger(rec.levelId) &&
      rec.levelId > 0
        ? rec.levelId
        : undefined;
    result[key as AchievementId] =
      levelId !== undefined ? { unlockedAt, levelId } : { unlockedAt };
  }

  return result;
}

/**
 * Reconciles achievements that can be inferred from persisted level records and scores
 * (preserving existing unlock timestamps).
 */
export function reconcileAchievementsFromProgress(
  progress: Pick<
    PlayerProgress,
    'completedGames' | 'totalScore' | 'bestScore' | 'levels' | 'achievements'
  >,
  now = Date.now()
): Partial<Record<AchievementId, AchievementUnlockRecord>> {
  const next: Partial<Record<AchievementId, AchievementUnlockRecord>> = {
    ...(progress.achievements ?? {}),
  };

  const unlock = (id: AchievementId, levelId?: number) => {
    if (!next[id]) {
      next[id] = levelId !== undefined ? { unlockedAt: now, levelId } : { unlockedAt: now };
    }
  };

  const completedEntries = LEVELS.filter(
    (lvl) => progress.levels[lvl.id]?.completed
  );
  if (completedEntries.length > 0 || (progress.completedGames ?? 0) > 0) {
    unlock('first_shift', completedEntries[0]?.id);
  }

  for (const lvl of completedEntries) {
    const rec = progress.levels[lvl.id];
    if (!rec) continue;
    if (rec.bestMoves !== null && rec.bestMoves < lvl.parMoves) {
      unlock('efficiency_expert', lvl.id);
    }
    if (rec.bestTimeSeconds !== null && rec.bestTimeSeconds < lvl.parTimeSeconds) {
      unlock('speed_solver', lvl.id);
    }
    if ((rec.bestStars ?? 0) >= 3) {
      unlock('three_star_ace', lvl.id);
    }
  }

  if ((progress.bestScore ?? 0) >= 2500 || (progress.totalScore ?? 0) >= 5000) {
    unlock('score_hunter');
  }

  if (progress.levels[3]?.completed) {
    unlock('expert_champion', 3);
  }

  const allThreeStars = LEVELS.every(
    (lvl) =>
      progress.levels[lvl.id]?.completed &&
      (progress.levels[lvl.id]?.bestStars ?? 0) >= 3
  );
  if (allThreeStars) {
    unlock('master_architect');
  }

  return next;
}

export interface VictoryAchievementContext {
  levelId: number;
  moves: number;
  elapsedSeconds: number;
  stars: number;
  heartsRemaining?: number;
}

/**
 * Evaluates and unlocks any new achievement badges earned from a victory run,
 * returning both the updated badge map and the list of newly unlocked badge IDs.
 */
export function evaluateVictoryAchievements(
  progressAfterRun: Pick<
    PlayerProgress,
    'completedGames' | 'totalScore' | 'bestScore' | 'levels' | 'achievements'
  >,
  ctx: VictoryAchievementContext,
  now = Date.now()
): {
  achievements: Partial<Record<AchievementId, AchievementUnlockRecord>>;
  newlyUnlocked: AchievementId[];
} {
  const prev = progressAfterRun.achievements ?? {};
  const next = reconcileAchievementsFromProgress(
    { ...progressAfterRun, achievements: prev },
    now
  );

  const lvl = getLevelById(ctx.levelId);
  const unlockIfNew = (id: AchievementId, condition: boolean) => {
    if (condition && !next[id]) {
      next[id] = { unlockedAt: now, levelId: ctx.levelId };
    }
  };

  unlockIfNew('first_shift', true);
  unlockIfNew('efficiency_expert', ctx.moves < lvl.parMoves);
  unlockIfNew('speed_solver', ctx.elapsedSeconds < lvl.parTimeSeconds);

  const hasHazards =
    lvl.hazards.length > 0 ||
    lvl.gates.length > 0 ||
    (lvl.movingObstacles?.length ?? 0) > 0;
  unlockIfNew(
    'untouchable',
    hasHazards &&
      ctx.heartsRemaining !== undefined &&
      ctx.heartsRemaining >= lvl.maxHearts
  );

  unlockIfNew('three_star_ace', ctx.stars >= 3);
  unlockIfNew(
    'score_hunter',
    (progressAfterRun.bestScore ?? 0) >= 2500 ||
      (progressAfterRun.totalScore ?? 0) >= 5000
  );
  unlockIfNew('expert_champion', ctx.levelId === 3);

  const allThreeStars = LEVELS.every(
    (item) =>
      progressAfterRun.levels[item.id]?.completed &&
      (progressAfterRun.levels[item.id]?.bestStars ?? 0) >= 3
  );
  unlockIfNew('master_architect', allThreeStars);

  const newlyUnlocked = ACHIEVEMENTS.map((a) => a.id).filter(
    (id) => Boolean(next[id]) && !prev[id]
  );

  return { achievements: next, newlyUnlocked };
}

export function getAchievementProgressSummary(progress: PlayerProgress): {
  unlockedCount: number;
  totalCount: number;
  unlockedIds: AchievementId[];
} {
  const map = progress.achievements ?? {};
  const unlockedIds = ACHIEVEMENTS.map((a) => a.id).filter((id) =>
    Boolean(map[id])
  );
  return {
    unlockedCount: unlockedIds.length,
    totalCount: ACHIEVEMENTS.length,
    unlockedIds,
  };
}
