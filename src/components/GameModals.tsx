import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Grid2X2,
  Home,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Star,
  Trash2,
  Trophy,
} from 'lucide-react';
import { ACHIEVEMENTS, getAchievementById } from '../game/achievements';
import { LEVELS } from '../game/levels';
import { getPlayerStats } from '../game/storage';
import { HudSnapshot, PlayerProgress, VictorySummary } from '../game/types';
import { AchievementBadgeIcon, getRarityStyle } from './AchievementsModal';
import { AudioControlsPanel } from './AudioControls';
import { formatDuration } from './HudBar';
import { PlayerStatsSection } from './PlayerStatsSection';

interface PauseModalProps {
  hud: HudSnapshot;
  soundEnabled: boolean;
  sfxEnabled: boolean;
  musicEnabled: boolean;
  soundVolume: number;
  onResume: () => void;
  onRestart: () => void;
  onLevelSelect: () => void;
  onTitle: () => void;
  onToggleSound: () => void;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
  onChangeVolume: (volume: number) => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  hud,
  soundEnabled,
  sfxEnabled,
  musicEnabled,
  soundVolume,
  onResume,
  onRestart,
  onLevelSelect,
  onTitle,
  onToggleSound,
  onToggleMusic,
  onToggleSfx,
  onChangeVolume,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090E18]/88 backdrop-blur-sm p-4 animate-backdrop-in">
      <div className="w-full max-w-md bg-[#151F31] border border-slate-700/85 rounded-2xl p-6 sm:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.78),inset_0_1px_0_rgba(255,255,255,0.05)] animate-modal-in">
        <div className="text-xs text-slate-400">
          Level {hud.levelId} · {hud.levelTitle}
        </div>
        <h2 className="font-display text-2xl font-bold text-white tracking-tight mt-1">
          Game Paused
        </h2>

        <div className="flex items-center justify-between gap-4 mt-4 py-3 border-y border-slate-700/70 text-sm">
          <div>
            <span className="text-slate-400">Score </span>
            <span className="font-mono font-bold text-amber-400 tabular-nums">
              {hud.score}
            </span>
          </div>
          <div>
            <span className="text-slate-400">Moves </span>
            <span className="font-mono font-bold text-white tabular-nums">
              {hud.moves}
            </span>
          </div>
          <div>
            <span className="text-slate-400">Time </span>
            <span className="font-mono font-bold text-white tabular-nums">
              {formatDuration(hud.elapsedSeconds)}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 mt-5">
          <button
            type="button"
            onClick={onResume}
            className="h-11 px-4 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-bold bg-gradient-to-b from-amber-400 to-amber-500 text-slate-950 hover:from-amber-300 hover:to-amber-400 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] transition-all duration-150 whitespace-nowrap cursor-pointer shadow-[0_8px_20px_-6px_rgba(245,158,11,0.45),inset_0_1px_0_rgba(255,255,255,0.35)]"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            <span>Resume Game</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="h-11 px-4 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-semibold bg-slate-800/95 text-slate-100 border border-slate-700 hover:bg-slate-700 hover:border-slate-500 active:scale-[0.98] transition-all duration-150 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restart Level</span>
          </button>

          <AudioControlsPanel
            soundEnabled={soundEnabled}
            sfxEnabled={sfxEnabled}
            musicEnabled={musicEnabled}
            soundVolume={soundVolume}
            onToggleSound={onToggleSound}
            onToggleMusic={onToggleMusic}
            onToggleSfx={onToggleSfx}
            onChangeVolume={onChangeVolume}
          />

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onLevelSelect}
              className="h-10 px-3 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium bg-transparent text-slate-300 border border-slate-700/70 hover:text-white hover:bg-slate-800/75 hover:border-slate-500 active:scale-[0.98] transition-all duration-150 whitespace-nowrap cursor-pointer"
            >
              <Grid2X2 className="w-4 h-4" />
              <span>Levels</span>
            </button>

            <button
              type="button"
              onClick={onTitle}
              className="h-10 px-3 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium bg-transparent text-slate-300 border border-slate-700/70 hover:text-white hover:bg-slate-800/75 hover:border-slate-500 active:scale-[0.98] transition-all duration-150 whitespace-nowrap cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span>Main Menu</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface VictoryModalProps {
  summary: VictorySummary;
  progress: PlayerProgress;
  onNextLevel: () => void;
  onReplay: () => void;
  onLevelSelect: () => void;
  onTitle: () => void;
  onOpenAchievements?: () => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  summary,
  progress,
  onNextLevel,
  onReplay,
  onLevelSelect,
  onTitle,
  onOpenAchievements,
}) => {
  const stats = getPlayerStats(progress);
  const isFinalCompletion =
    !summary.hasNextLevel || stats.levelsCompleted >= stats.totalLevels;
  const totalStarsEarned = LEVELS.reduce(
    (sum, lvl) => sum + (progress.levels[lvl.id]?.bestStars ?? 0),
    0
  );
  const maxCampaignStars = LEVELS.length * 3;
  const unlockedBadgesCount = Object.keys(progress.achievements ?? {}).length;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090E18]/88 backdrop-blur-sm p-4 overflow-y-auto animate-backdrop-in">
      <div
        className={`w-full ${
          isFinalCompletion ? 'max-w-lg' : 'max-w-md'
        } bg-[#151F31] border rounded-2xl p-5 sm:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.78),inset_0_1px_0_rgba(255,255,255,0.05)] my-auto animate-modal-in ${
          summary.isExpertLevel || isFinalCompletion
            ? 'border-amber-400/70'
            : 'border-emerald-500/50'
        }`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border ${
              summary.isExpertLevel
                ? 'bg-amber-500/15 border-amber-400/50'
                : 'bg-emerald-500/15 border-emerald-500/40'
            }`}
          >
            <Trophy
              className={`w-6 h-6 ${
                summary.isExpertLevel ? 'text-amber-400' : 'text-emerald-400'
              }`}
            />
          </div>
          <div className="min-w-0">
            <div className="text-xs text-emerald-400 font-semibold">
              Level {summary.levelId} · {summary.levelTitle}
              {summary.isNewBest ? ' · New Best Score' : ''}
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight mt-0.5">
              {summary.isExpertLevel
                ? 'CONGRATULATIONS! EXPERT LEVEL COMPLETED!'
                : summary.hasNextLevel
                  ? 'Puzzle Solved!'
                  : 'All Challenges Cleared!'}
            </h2>
          </div>
        </div>

        {/* Three-Star Achievement Row */}
        <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-700/70">
          <div
            className="flex items-center gap-1.5"
            aria-label={`${summary.stars} of 3 stars earned`}
          >
            {[1, 2, 3].map((starIdx) => (
              <Star
                key={starIdx}
                style={{ animationDelay: `${(starIdx - 1) * 55}ms` }}
                className={`w-6 h-6 animate-star-pop ${
                  starIdx <= summary.stars
                    ? 'text-amber-400 fill-amber-400'
                    : 'text-slate-600'
                }`}
              />
            ))}
          </div>
          <span className="text-xs font-semibold text-slate-300 tabular-nums">
            {summary.stars} / 3 Stars
          </span>
        </div>

        {/* Expert Champion Badge */}
        {summary.expertChampionEarned && (
          <div className="mt-3 flex items-center gap-3 p-3 rounded-xl bg-amber-500/10 border border-amber-400/40">
            <div className="w-9 h-9 rounded-lg bg-amber-500/20 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <div className="text-sm font-bold text-amber-300">
                Expert Champion Badge
              </div>
              <div className="text-xs text-slate-300">
                Awarded for conquering Level 3 – Expert Challenge
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-3 mt-4 p-4 rounded-xl bg-[#223044] border border-slate-700/80">
          <div>
            <div className="text-xs text-slate-400">Final Score</div>
            <div className="font-mono text-xl font-bold text-amber-400 tabular-nums mt-0.5">
              {summary.score}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Total Moves</div>
            <div className="font-mono text-xl font-bold text-white tabular-nums mt-0.5">
              {summary.moves}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Time Taken</div>
            <div className="font-mono text-xl font-bold text-white tabular-nums mt-0.5">
              {formatDuration(summary.elapsedSeconds)}
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-400 mt-3 tabular-nums">
          Par target: {summary.parMoves} moves ·{' '}
          {formatDuration(summary.parTimeSeconds)} · Hearts:{' '}
          {summary.heartsRemaining}/{summary.maxHearts}
        </p>

        {/* Itemized Score Breakdown */}
        {summary.scoreBreakdown && (
          <div className="mt-3.5 rounded-xl bg-[#1A263A] border border-slate-700/75 p-3.5 text-xs space-y-1.5">
            <div className="flex items-center justify-between text-slate-300">
              <span>Level {summary.levelId} Completion</span>
              <span className="font-mono font-semibold text-white tabular-nums">
                +{summary.scoreBreakdown.levelCompletionPoints.toLocaleString()}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-300">
              <span>Matched Crates</span>
              <span className="font-mono font-semibold text-white tabular-nums">
                +{summary.scoreBreakdown.matchedCratesPoints.toLocaleString()}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-300">
              <span>
                Fewer Moves Bonus
                {summary.scoreBreakdown.movesSaved > 0
                  ? ` (${summary.scoreBreakdown.movesSaved} under par)`
                  : ''}
              </span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  summary.scoreBreakdown.fewerMovesBonus > 0
                    ? 'text-emerald-400'
                    : 'text-slate-500'
                }`}
              >
                +{summary.scoreBreakdown.fewerMovesBonus.toLocaleString()}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-300">
              <span>Speed &amp; Hearts Bonus</span>
              <span className="font-mono font-semibold text-sky-300 tabular-nums">
                +
                {(
                  summary.scoreBreakdown.timeBonus +
                  summary.scoreBreakdown.heartBonus
                ).toLocaleString()}
              </span>
            </div>
          </div>
        )}

        {/* Newly Unlocked Achievement Badges */}
        {summary.newlyUnlockedAchievements &&
          summary.newlyUnlockedAchievements.length > 0 && (
            <div className="mt-3.5 rounded-xl bg-amber-500/10 border border-amber-400/45 p-3.5">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-300 mb-2">
                Achievement Badge
                {summary.newlyUnlockedAchievements.length > 1 ? 's' : ''}{' '}
                Unlocked!
              </div>
              <div className="space-y-2">
                {summary.newlyUnlockedAchievements.map((id) => {
                  const badge = getAchievementById(id);
                  const styles = getRarityStyle(badge.rarity, true);
                  return (
                    <div key={id} className="flex items-center gap-2.5">
                      <div
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${styles.iconWrap}`}
                      >
                        <AchievementBadgeIcon
                          icon={badge.icon}
                          className="w-4 h-4"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white">
                          {badge.title}{' '}
                          <span className={`font-semibold ${styles.rarityText}`}>
                            · {badge.rarity}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300 truncate">
                          {badge.description}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        {/* Final Game Completion Screen Summary (shown when final level or all levels are cleared) */}
        {isFinalCompletion && (
          <div className="mt-4 rounded-xl bg-gradient-to-b from-amber-500/12 to-slate-900/60 border border-amber-400/40 p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Campaign Completion Summary</span>
              </div>
              {onOpenAchievements && (
                <button
                  type="button"
                  onClick={onOpenAchievements}
                  className="text-[11px] font-semibold text-amber-200 hover:text-white underline underline-offset-2 cursor-pointer"
                >
                  View Badges ({unlockedBadgesCount}/{ACHIEVEMENTS.length})
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="rounded-lg bg-slate-900/75 border border-slate-700/70 px-2 py-2">
                <div className="text-[10px] text-slate-400">Levels</div>
                <div className="font-mono text-sm font-bold text-emerald-400 tabular-nums">
                  {stats.levelsCompleted}/{stats.totalLevels}
                </div>
              </div>
              <div className="rounded-lg bg-slate-900/75 border border-slate-700/70 px-2 py-2">
                <div className="text-[10px] text-slate-400">Total Stars</div>
                <div className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                  {totalStarsEarned}/{maxCampaignStars}
                </div>
              </div>
              <div className="rounded-lg bg-slate-900/75 border border-slate-700/70 px-2 py-2">
                <div className="text-[10px] text-slate-400">Badges</div>
                <div className="font-mono text-sm font-bold text-sky-300 tabular-nums">
                  {unlockedBadgesCount}/{ACHIEVEMENTS.length}
                </div>
              </div>
              <div className="rounded-lg bg-slate-900/75 border border-slate-700/70 px-2 py-2">
                <div className="text-[10px] text-slate-400">Total Score</div>
                <div className="font-mono text-sm font-bold text-white tabular-nums">
                  {stats.totalScore.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="mt-2.5 space-y-1.5">
              {LEVELS.map((lvl) => {
                const rec = progress.levels[lvl.id];
                const done = Boolean(rec?.completed);
                return (
                  <div
                    key={lvl.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-900/60 border border-slate-800 px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2
                        className={`w-3.5 h-3.5 shrink-0 ${
                          done ? 'text-emerald-400' : 'text-slate-600'
                        }`}
                      />
                      <span className="font-medium text-slate-200 truncate">
                        Lv.{lvl.id} {lvl.title}
                      </span>
                    </div>
                    {done && rec ? (
                      <div className="flex items-center gap-2.5 font-mono text-[11px] tabular-nums shrink-0">
                        <span className="text-amber-300 font-bold">
                          {rec.bestScore.toLocaleString()}
                        </span>
                        <span className="text-slate-400">
                          {rec.bestMoves ?? '–'}m ·{' '}
                          {rec.bestTimeSeconds !== null
                            ? formatDuration(rec.bestTimeSeconds)
                            : '–'}
                        </span>
                        <span className="text-amber-400">
                          {'★'.repeat(rec.bestStars ?? 1)}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-500">
                        Not cleared
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <PlayerStatsSection
          progress={progress}
          variant="compact"
          className="mt-4"
        />

        <div className="flex flex-col gap-2.5 mt-5">
          {summary.hasNextLevel && (
            <button
              type="button"
              onClick={onNextLevel}
              className="h-11 px-4 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-bold bg-gradient-to-b from-emerald-400 to-emerald-500 text-slate-950 hover:from-emerald-300 hover:to-emerald-400 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] transition-all duration-150 whitespace-nowrap cursor-pointer shadow-[0_8px_20px_-6px_rgba(16,185,129,0.45),inset_0_1px_0_rgba(255,255,255,0.35)]"
            >
              <span>Next Level</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onReplay}
            className={`h-11 px-4 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-bold active:scale-[0.98] transition-all duration-150 whitespace-nowrap cursor-pointer ${
              summary.hasNextLevel
                ? 'bg-slate-800/95 text-slate-100 border border-slate-700 hover:bg-slate-700 hover:border-slate-500 font-semibold'
                : 'bg-gradient-to-b from-amber-400 to-amber-500 text-slate-950 hover:from-amber-300 hover:to-amber-400 hover:-translate-y-0.5 shadow-[0_8px_20px_-6px_rgba(245,158,11,0.45),inset_0_1px_0_rgba(255,255,255,0.35)]'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            <span>Play Again</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onLevelSelect}
              className="h-10 px-3 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium bg-transparent text-slate-300 border border-slate-700/70 hover:text-white hover:bg-slate-800/75 hover:border-slate-500 active:scale-[0.98] transition-all duration-150 whitespace-nowrap cursor-pointer"
            >
              <Grid2X2 className="w-4 h-4" />
              <span>Levels</span>
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="h-10 px-3 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium bg-transparent text-slate-300 border border-slate-700/70 hover:text-white hover:bg-slate-800/75 hover:border-slate-500 active:scale-[0.98] transition-all duration-150 whitespace-nowrap cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span>Main Menu</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  reason: string;
  hud: HudSnapshot;
  onRetry: () => void;
  onLevelSelect: () => void;
  onTitle: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  reason,
  hud,
  onRetry,
  onLevelSelect,
  onTitle,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090E18]/88 backdrop-blur-sm p-4 animate-backdrop-in">
      <div className="w-full max-w-md bg-[#151F31] border border-rose-500/50 rounded-2xl p-6 sm:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.78),inset_0_1px_0_rgba(255,255,255,0.05)] animate-modal-in">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-6 h-6 text-rose-400" />
          </div>
          <div>
            <div className="text-xs text-rose-400 font-semibold">
              Level {hud.levelId} · Out of Hearts
            </div>
            <h2 className="font-display text-2xl font-bold text-white tracking-tight">
              Game Over
            </h2>
          </div>
        </div>

        <p className="text-sm text-slate-300 mt-4">{reason}</p>

        <div className="flex items-center justify-between gap-4 mt-4 py-3 border-y border-slate-700/70 text-sm">
          <div>
            <span className="text-slate-400">Score </span>
            <span className="font-mono font-bold text-amber-400 tabular-nums">
              {hud.score}
            </span>
          </div>
          <div>
            <span className="text-slate-400">Moves </span>
            <span className="font-mono font-bold text-white tabular-nums">
              {hud.moves}
            </span>
          </div>
          <div>
            <span className="text-slate-400">Time </span>
            <span className="font-mono font-bold text-white tabular-nums">
              {formatDuration(hud.elapsedSeconds)}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 mt-5">
          <button
            type="button"
            onClick={onRetry}
            className="h-11 px-4 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-bold bg-gradient-to-b from-amber-400 to-amber-500 text-slate-950 hover:from-amber-300 hover:to-amber-400 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] transition-all duration-150 whitespace-nowrap cursor-pointer shadow-[0_8px_20px_-6px_rgba(245,158,11,0.45),inset_0_1px_0_rgba(255,255,255,0.35)]"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Retry Level</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onLevelSelect}
              className="h-10 px-3 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-semibold bg-slate-800/95 text-slate-100 border border-slate-700 hover:bg-slate-700 hover:border-slate-500 active:scale-[0.98] transition-all duration-150 whitespace-nowrap cursor-pointer"
            >
              <Grid2X2 className="w-4 h-4" />
              <span>Levels</span>
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="h-10 px-3 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium bg-transparent text-slate-300 border border-slate-700/70 hover:text-white hover:bg-slate-800/75 hover:border-slate-500 active:scale-[0.98] transition-all duration-150 whitespace-nowrap cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span>Main Menu</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ResetProgressModalProps {
  onConfirm: () => void;
  onCancel: () => void;
}

export const ResetProgressModal: React.FC<ResetProgressModalProps> = ({
  onConfirm,
  onCancel,
}) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-progress-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090E18]/90 backdrop-blur-sm p-4 animate-backdrop-in"
    >
      <div className="w-full max-w-md bg-[#151F31] border border-rose-500/45 rounded-2xl p-6 sm:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.05)] animate-modal-in">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-rose-400" />
          </div>
          <div>
            <div className="text-xs font-semibold text-rose-400">
              Confirm Action
            </div>
            <h2
              id="reset-progress-title"
              className="font-display text-xl font-bold text-white tracking-tight mt-0.5"
            >
              Reset All Saved Progress?
            </h2>
          </div>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed mt-4">
          This will permanently erase your completed levels, unlocked Level 3
          status, total and best scores, player statistics, sound preferences,
          and any saved in-progress game.
        </p>

        <div className="grid grid-cols-2 gap-3 mt-6">
          <button
            type="button"
            onClick={onCancel}
            className="h-11 px-4 inline-flex items-center justify-center rounded-lg text-sm font-semibold bg-slate-800/95 text-slate-100 border border-slate-700 hover:bg-slate-700 hover:border-slate-500 active:scale-[0.98] transition-all duration-150 whitespace-nowrap cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="h-11 px-4 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-bold bg-gradient-to-b from-rose-500 to-rose-600 text-white hover:from-rose-400 hover:to-rose-500 active:scale-[0.98] transition-all duration-150 whitespace-nowrap cursor-pointer shadow-[0_8px_20px_-6px_rgba(244,63,94,0.45),inset_0_1px_0_rgba(255,255,255,0.2)]"
          >
            <Trash2 className="w-4 h-4" />
            <span>Yes, Reset</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface RestartConfirmModalProps {
  levelId: number;
  levelTitle: string;
  moves: number;
  elapsedSeconds: number;
  onConfirm: () => void;
  onCancel: () => void;
}

export const RestartConfirmModal: React.FC<RestartConfirmModalProps> = ({
  levelId,
  levelTitle,
  moves,
  elapsedSeconds,
  onConfirm,
  onCancel,
}) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="restart-level-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090E18]/90 backdrop-blur-sm p-4 animate-backdrop-in"
    >
      <div className="w-full max-w-md bg-[#151F31] border border-amber-400/45 rounded-2xl p-6 sm:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.05)] animate-modal-in">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
            <RotateCcw className="w-5 h-5 text-amber-400" />
          </div>
          <div>
            <div className="text-xs font-semibold text-amber-300">
              Level {levelId} · {levelTitle}
            </div>
            <h2
              id="restart-level-title"
              className="font-display text-xl font-bold text-white tracking-tight mt-0.5"
            >
              Restart Current Level?
            </h2>
          </div>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed mt-4">
          Your current progress on this attempt ({moves} moves ·{' '}
          {formatDuration(elapsedSeconds)}) will be reset back to the starting
          layout.
        </p>

        <div className="grid grid-cols-2 gap-3 mt-6">
          <button
            type="button"
            onClick={onCancel}
            className="h-11 px-4 inline-flex items-center justify-center rounded-lg text-sm font-semibold bg-slate-800/95 text-slate-100 border border-slate-700 hover:bg-slate-700 hover:border-slate-500 active:scale-[0.98] transition-all duration-150 whitespace-nowrap cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="h-11 px-4 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-bold bg-gradient-to-b from-amber-400 to-amber-500 text-slate-950 hover:from-amber-300 hover:to-amber-400 active:scale-[0.98] transition-all duration-150 whitespace-nowrap cursor-pointer shadow-[0_8px_20px_-6px_rgba(245,158,11,0.45),inset_0_1px_0_rgba(255,255,255,0.35)]"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Yes, Restart</span>
          </button>
        </div>
      </div>
    </div>
  );
};
