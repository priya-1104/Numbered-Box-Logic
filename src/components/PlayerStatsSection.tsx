import React from 'react';
import { getPlayerStats } from '../game/storage';
import { PlayerProgress } from '../game/types';

interface PlayerStatsSectionProps {
  progress: PlayerProgress;
  variant?: 'strip' | 'compact';
  className?: string;
}

export const PlayerStatsSection: React.FC<PlayerStatsSectionProps> = ({
  progress,
  variant = 'strip',
  className = '',
}) => {
  const stats = getPlayerStats(progress);

  if (variant === 'compact') {
    return (
      <section
        aria-label="Player Statistics"
        className={`pt-4 border-t border-slate-700/70 ${className}`}
      >
        <h3 className="text-xs font-semibold text-slate-400">
          Player Statistics
        </h3>
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-2.5">
          <div>
            <dt className="text-xs text-slate-400">Completed Games</dt>
            <dd className="font-mono text-sm font-bold text-slate-100 tabular-nums mt-0.5">
              {stats.completedGames}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Total Score</dt>
            <dd className="font-mono text-sm font-bold text-amber-400 tabular-nums mt-0.5">
              {stats.totalScore.toLocaleString()}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Best Score</dt>
            <dd className="font-mono text-sm font-bold text-emerald-400 tabular-nums mt-0.5">
              {stats.bestScore.toLocaleString()}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Levels Completed</dt>
            <dd className="font-mono text-sm font-bold text-slate-100 tabular-nums mt-0.5">
              {stats.levelsCompleted} / {stats.totalLevels}
            </dd>
          </div>
        </dl>
      </section>
    );
  }

  return (
    <section
      aria-label="Player Statistics"
      className={`rounded-xl bg-[#162133]/92 backdrop-blur-md border border-slate-700/80 px-4 sm:px-5 py-3.5 shadow-[0_12px_30px_-10px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.05)] ${className}`}
    >
      <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-slate-700/60">
        <h3 className="font-display text-sm font-bold text-white tracking-tight">
          Player Statistics
        </h3>
        <span className="text-xs text-slate-400 tabular-nums">
          {stats.levelsCompleted === stats.totalLevels
            ? 'All challenges cleared'
            : `${stats.totalLevels - stats.levelsCompleted} level${
                stats.totalLevels - stats.levelsCompleted === 1 ? '' : 's'
              } remaining`}
        </span>
      </div>

      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 pt-3">
        <div className="rounded-lg p-1.5 -m-1.5 transition-colors duration-150 hover:bg-slate-800/45">
          <dt className="text-xs text-slate-400">Completed Games</dt>
          <dd className="font-mono text-lg sm:text-xl font-bold text-slate-100 tabular-nums mt-0.5">
            {stats.completedGames}
          </dd>
        </div>
        <div className="rounded-lg p-1.5 -m-1.5 transition-colors duration-150 hover:bg-slate-800/45">
          <dt className="text-xs text-slate-400">Total Score</dt>
          <dd className="font-mono text-lg sm:text-xl font-bold text-amber-400 tabular-nums mt-0.5">
            {stats.totalScore.toLocaleString()}
          </dd>
        </div>
        <div className="rounded-lg p-1.5 -m-1.5 transition-colors duration-150 hover:bg-slate-800/45">
          <dt className="text-xs text-slate-400">Best Score</dt>
          <dd className="font-mono text-lg sm:text-xl font-bold text-emerald-400 tabular-nums mt-0.5">
            {stats.bestScore.toLocaleString()}
          </dd>
        </div>
        <div className="rounded-lg p-1.5 -m-1.5 transition-colors duration-150 hover:bg-slate-800/45">
          <dt className="text-xs text-slate-400">Levels Completed</dt>
          <dd className="font-mono text-lg sm:text-xl font-bold text-slate-100 tabular-nums mt-0.5">
            {stats.levelsCompleted} / {stats.totalLevels}
          </dd>
        </div>
      </dl>
    </section>
  );
};
