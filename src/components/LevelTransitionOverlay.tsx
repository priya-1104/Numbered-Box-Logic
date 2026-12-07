import React from 'react';
import { Sparkles } from 'lucide-react';
import { LevelConfig } from '../game/types';

export interface LevelTransitionInfo {
  key: number;
  levelId: number;
  levelTitle: string;
  difficulty: LevelConfig['difficulty'];
  isRemixed?: boolean;
}

interface LevelTransitionOverlayProps {
  transition: LevelTransitionInfo;
}

export const LevelTransitionOverlay: React.FC<LevelTransitionOverlayProps> = ({
  transition,
}) => {
  const isHardOrExpert =
    transition.difficulty === 'Hard' || transition.difficulty === 'Expert';

  return (
    <div
      key={transition.key}
      aria-live="polite"
      className="pointer-events-none fixed inset-0 z-[35] flex items-center justify-center bg-[#090E18]/72 backdrop-blur-[3px] p-4 animate-level-curtain"
    >
      <div
        className={`w-full max-w-sm rounded-2xl border bg-[#141E30]/95 px-6 py-5 text-center shadow-[0_24px_60px_rgba(0,0,0,0.75)] animate-level-card ${
          isHardOrExpert ? 'border-amber-400/60' : 'border-sky-400/50'
        }`}
      >
        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-amber-300">
          <Sparkles className="w-3.5 h-3.5" />
          <span>
            {transition.isRemixed
              ? `Remixed · ${transition.difficulty}`
              : `${transition.difficulty} Challenge`}
          </span>
        </div>

        <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">
          Level {transition.levelId}
        </h2>
        <p className="text-sm font-medium text-slate-300 mt-0.5">
          {transition.levelTitle}
        </p>

        <div className="mt-4 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
          <div
            className={`h-full w-full rounded-full animate-transition-bar ${
              isHardOrExpert
                ? 'bg-gradient-to-r from-amber-400 to-rose-400'
                : 'bg-gradient-to-r from-emerald-400 to-sky-400'
            }`}
          />
        </div>
      </div>
    </div>
  );
};
