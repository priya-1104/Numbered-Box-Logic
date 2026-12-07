import React from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { Direction } from '../game/types';

interface TouchControlsProps {
  onMove: (dir: Direction) => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({ onMove }) => {
  const btnClass =
    'w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-gradient-to-b from-slate-700/95 to-slate-800/95 border border-slate-600/80 text-slate-100 hover:border-slate-500 active:from-amber-400 active:to-amber-500 active:text-slate-950 active:scale-95 transition-all duration-100 flex items-center justify-center select-none touch-manipulation cursor-pointer shadow-[0_4px_12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.08)] focus-visible:outline-2 focus-visible:outline-amber-400';

  return (
    <div
      className="flex lg:hidden items-center justify-center py-2.5 px-4 bg-[#131C2B]/95 border-t border-slate-800 shrink-0"
      aria-label="Touch direction pad"
    >
      <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
        <div />
        <button
          type="button"
          onClick={() => onMove('UP')}
          aria-label="Move Up"
          className={btnClass}
        >
          <ArrowUp className="w-5 h-5 sm:w-6 sm:h-6" />
        </button>
        <div />

        <button
          type="button"
          onClick={() => onMove('LEFT')}
          aria-label="Move Left"
          className={btnClass}
        >
          <ArrowLeft className="w-5 h-5 sm:w-6 sm:h-6" />
        </button>
        <button
          type="button"
          onClick={() => onMove('DOWN')}
          aria-label="Move Down"
          className={btnClass}
        >
          <ArrowDown className="w-5 h-5 sm:w-6 sm:h-6" />
        </button>
        <button
          type="button"
          onClick={() => onMove('RIGHT')}
          aria-label="Move Right"
          className={btnClass}
        >
          <ArrowRight className="w-5 h-5 sm:w-6 sm:h-6" />
        </button>
      </div>
    </div>
  );
};
