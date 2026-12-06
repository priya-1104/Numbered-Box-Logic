import React from 'react';
import {
  ArrowRight,
  Award,
  Grid2X2,
  Home,
  Play,
  RotateCcw,
  ShieldAlert,
  Star,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HudSnapshot, PlayerProgress, VictorySummary } from '../game/types';
import { formatDuration } from './HudBar';
import { PlayerStatsSection } from './PlayerStatsSection';

interface PauseModalProps {
  hud: HudSnapshot;
  soundEnabled: boolean;
  onResume: () => void;
  onRestart: () => void;
  onLevelSelect: () => void;
  onTitle: () => void;
  onToggleSound: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  hud,
  soundEnabled,
  onResume,
  onRestart,
  onLevelSelect,
  onTitle,
  onToggleSound,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0D1420]/85 p-4 animate-backdrop-in">
      <div className="w-full max-w-md bg-[#1A2536] border border-slate-700 rounded-2xl p-6 sm:p-7 shadow-2xl animate-modal-in">
        <div className="text-xs text-slate-400">
          Level {hud.levelId} · {hud.levelTitle}
        </div>
        <h2 className="font-display text-2xl font-bold text-white mt-1">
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
            className="h-11 px-4 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-bold bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            <span>Resume Game</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="h-11 px-4 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-semibold bg-slate-800 text-slate-100 border border-slate-700 hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restart Level</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className="h-11 px-4 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-semibold bg-slate-800 text-slate-100 border border-slate-700 hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer"
          >
            {soundEnabled ? (
              <>
                <Volume2 className="w-4 h-4 text-emerald-400" />
                <span>Sound: On</span>
              </>
            ) : (
              <>
                <VolumeX className="w-4 h-4 text-slate-400" />
                <span>Sound: Off</span>
              </>
            )}
          </button>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onLevelSelect}
              className="h-10 px-3 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium bg-transparent text-slate-300 border border-slate-700/70 hover:text-white hover:bg-slate-800/70 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Grid2X2 className="w-4 h-4" />
              <span>Levels</span>
            </button>

            <button
              type="button"
              onClick={onTitle}
              className="h-10 px-3 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium bg-transparent text-slate-300 border border-slate-700/70 hover:text-white hover:bg-slate-800/70 transition-colors whitespace-nowrap cursor-pointer"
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
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  summary,
  progress,
  onNextLevel,
  onReplay,
  onLevelSelect,
  onTitle,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0D1420]/85 p-4 overflow-y-auto animate-backdrop-in">
      <div
        className={`w-full max-w-md bg-[#1A2536] border rounded-2xl p-6 sm:p-7 shadow-2xl my-auto animate-modal-in ${
          summary.isExpertLevel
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
              className="h-11 px-4 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-bold bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Next Level</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onReplay}
            className={`h-11 px-4 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
              summary.hasNextLevel
                ? 'bg-slate-800 text-slate-100 border border-slate-700 hover:bg-slate-700 font-semibold'
                : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            <span>Play Again</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onLevelSelect}
              className="h-10 px-3 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium bg-transparent text-slate-300 border border-slate-700/70 hover:text-white hover:bg-slate-800/70 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Grid2X2 className="w-4 h-4" />
              <span>Levels</span>
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="h-10 px-3 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium bg-transparent text-slate-300 border border-slate-700/70 hover:text-white hover:bg-slate-800/70 transition-colors whitespace-nowrap cursor-pointer"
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
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0D1420]/85 p-4 animate-backdrop-in">
      <div className="w-full max-w-md bg-[#1A2536] border border-rose-500/50 rounded-2xl p-6 sm:p-7 shadow-2xl animate-modal-in">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-6 h-6 text-rose-400" />
          </div>
          <div>
            <div className="text-xs text-rose-400 font-semibold">
              Level {hud.levelId} · Out of Hearts
            </div>
            <h2 className="font-display text-2xl font-bold text-white">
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
            className="h-11 px-4 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-bold bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Retry Level</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onLevelSelect}
              className="h-10 px-3 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-semibold bg-slate-800 text-slate-100 border border-slate-700 hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Grid2X2 className="w-4 h-4" />
              <span>Levels</span>
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="h-10 px-3 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium bg-transparent text-slate-300 border border-slate-700/70 hover:text-white hover:bg-slate-800/70 transition-colors whitespace-nowrap cursor-pointer"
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
