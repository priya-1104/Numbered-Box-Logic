import React from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Lock,
  Play,
  Shuffle,
  Star,
} from 'lucide-react';
import { LEVELS } from '../game/levels';
import { isLevelUnlocked } from '../game/storage';
import { PlayerProgress } from '../game/types';
import { formatDuration } from './HudBar';
import { PlayerStatsSection } from './PlayerStatsSection';

interface LevelSelectModalProps {
  progress: PlayerProgress;
  onSelectLevel: (levelId: number) => void;
  onSelectGeneratedLevel: (levelId: number) => void;
  onResetProgress?: () => void;
  onOpenAchievements?: () => void;
  onBack: () => void;
}

export const LevelSelectModal: React.FC<LevelSelectModalProps> = ({
  progress,
  onSelectLevel,
  onSelectGeneratedLevel,
  onResetProgress,
  onOpenAchievements,
  onBack,
}) => {
  const expertCleared = progress.levels[3]?.completed ?? false;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090E18]/90 backdrop-blur-sm p-3.5 sm:p-6 overflow-y-auto animate-backdrop-in">
      <div className="w-full max-w-5xl bg-[#151F31] border border-slate-700/80 rounded-2xl p-5 sm:p-8 shadow-[0_24px_64px_rgba(0,0,0,0.78),inset_0_1px_0_rgba(255,255,255,0.05)] my-auto animate-modal-in">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-700/70">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Select Challenge
            </h2>
            <div className="flex flex-wrap items-center gap-3 text-sm text-slate-400 mt-1">
              <span>
                High Score:{' '}
                <span className="font-mono font-bold text-amber-400 tabular-nums">
                  {progress.highScore.toLocaleString()}
                </span>
              </span>
              {expertCleared && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1.5 text-amber-300 font-semibold">
                    <Award className="w-4 h-4 text-amber-400" />
                    Expert Champion
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onBack}
            className="h-10 px-4 inline-flex items-center gap-2 rounded-lg text-sm font-medium bg-slate-800/95 text-slate-200 border border-slate-700 hover:bg-slate-700 hover:border-slate-500 active:scale-95 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
        </div>

        <PlayerStatsSection
          progress={progress}
          onResetProgress={onResetProgress}
          onOpenAchievements={onOpenAchievements}
          className="mt-5"
        />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 mt-5">
          {LEVELS.map((lvl) => {
            const record = progress.levels[lvl.id];
            const isCompleted = record?.completed ?? false;
            const unlocked = isLevelUnlocked(progress, lvl.id);
            const bestStars = record?.bestStars ?? 0;

            return (
              <div
                key={lvl.id}
                className={`flex flex-col justify-between rounded-xl p-5 border transition-all duration-150 ${
                  unlocked
                    ? 'bg-[#1D293E] border-slate-700/90 hover:border-amber-400/70 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-10px_rgba(245,158,11,0.2)] shadow-[0_8px_24px_-8px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.04)]'
                    : 'bg-[#141D2C] border-slate-800 opacity-85'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-400 mb-2">
                    <span>
                      Level {lvl.id} · {lvl.difficulty} · {lvl.crates.length}{' '}
                      Crates
                    </span>
                    {!unlocked ? (
                      <span className="inline-flex items-center gap-1 text-slate-400 font-semibold">
                        <Lock className="w-3.5 h-3.5" />
                        Locked
                      </span>
                    ) : isCompleted ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Cleared
                      </span>
                    ) : null}
                  </div>

                  <h3 className="font-display text-xl font-bold text-white">
                    {lvl.title}
                  </h3>

                  {isCompleted && bestStars > 0 && (
                    <div
                      className="flex items-center gap-1 mt-1.5"
                      aria-label={`${bestStars} of 3 stars earned`}
                    >
                      {[1, 2, 3].map((starIdx) => (
                        <Star
                          key={starIdx}
                          className={`w-4 h-4 ${
                            starIdx <= bestStars
                              ? 'text-amber-400 fill-amber-400'
                              : 'text-slate-600'
                          }`}
                        />
                      ))}
                    </div>
                  )}

                  <p className="text-sm text-slate-300 leading-relaxed mt-2">
                    {unlocked
                      ? lvl.description
                      : `Complete Level ${lvl.id - 1} to unlock ${lvl.title}.`}
                  </p>

                  <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-slate-700/70 text-xs">
                    <div>
                      <div className="text-slate-400">Best Score</div>
                      <div className="font-mono font-bold text-amber-400 tabular-nums mt-0.5">
                        {record?.bestScore ? record.bestScore : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Fewest Moves</div>
                      <div className="font-mono font-bold text-slate-100 tabular-nums mt-0.5">
                        {record?.bestMoves !== null &&
                        record?.bestMoves !== undefined
                          ? record.bestMoves
                          : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Best Time</div>
                      <div className="font-mono font-bold text-slate-100 tabular-nums mt-0.5">
                        {record?.bestTimeSeconds !== null &&
                        record?.bestTimeSeconds !== undefined
                          ? formatDuration(record.bestTimeSeconds)
                          : '—'}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={!unlocked}
                    onClick={() => onSelectLevel(lvl.id)}
                    className="flex-1 h-11 px-4 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-bold bg-gradient-to-b from-amber-400 to-amber-500 text-slate-950 hover:from-amber-300 hover:to-amber-400 disabled:from-slate-700 disabled:to-slate-700 disabled:text-slate-400 disabled:cursor-not-allowed active:scale-[0.98] transition-all duration-150 whitespace-nowrap cursor-pointer shadow-[0_6px_16px_-4px_rgba(245,158,11,0.35),inset_0_1px_0_rgba(255,255,255,0.35)] disabled:shadow-none focus-visible:outline-2 focus-visible:outline-white"
                  >
                    {unlocked ? (
                      <Play className="w-4 h-4 fill-slate-950" />
                    ) : (
                      <Lock className="w-4 h-4" />
                    )}
                    <span>
                      {unlocked ? `Play Level ${lvl.id}` : 'Locked'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!unlocked}
                    onClick={() => onSelectGeneratedLevel(lvl.id)}
                    title={
                      unlocked
                        ? `Play Level ${lvl.id} with freshly generated valid box numbers`
                        : `Complete Level ${lvl.id - 1} to unlock`
                    }
                    className="h-11 px-3 inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold bg-slate-800/95 text-slate-100 border border-slate-600/80 hover:bg-slate-700 hover:border-slate-500 disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
                  >
                    <Shuffle className="w-4 h-4 text-sky-400" />
                    <span>New Numbers</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
