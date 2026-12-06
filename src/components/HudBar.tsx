import React from 'react';
import {
  Heart,
  Pause,
  RotateCcw,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface HudBarProps {
  hud: HudSnapshot;
  highScore: number;
  soundEnabled: boolean;
  onUndo: () => void;
  onRestart: () => void;
  onPause: () => void;
  onToggleSound: () => void;
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const HudBar: React.FC<HudBarProps> = ({
  hud,
  highScore,
  soundEnabled,
  onUndo,
  onRestart,
  onPause,
  onToggleSound,
}) => {
  return (
    <header className="w-full shrink-0 bg-[#182232] border-b border-slate-700/70 px-3 sm:px-6 py-2.5 flex items-center justify-between gap-4 z-20">
      {/* Left: Level Identity & Match Count */}
      <div className="flex items-center gap-3 min-w-0">
        <span className="font-display text-sm sm:text-base font-bold text-white whitespace-nowrap">
          Level {hud.levelId}
        </span>
        <span className="hidden md:inline text-slate-500" aria-hidden="true">
          ·
        </span>
        <span className="hidden md:inline text-sm text-slate-300 truncate">
          {hud.levelTitle}
        </span>
        <span className="text-slate-600" aria-hidden="true">
          ·
        </span>
        <span className="font-mono text-xs sm:text-sm font-bold text-emerald-400 tabular-nums whitespace-nowrap">
          {hud.matchedCount}/{hud.totalCrates} Pads
        </span>
      </div>

      {/* Center: Tabular Metrics (Score, Timer, Moves, Hearts when hazards exist) */}
      <div className="flex items-center gap-3 sm:gap-5 text-xs sm:text-sm">
        {hud.hasHazards && (
          <div
            className="flex items-center gap-1"
            aria-label={`${hud.hearts} of ${hud.maxHearts} hearts remaining`}
          >
            {Array.from({ length: hud.maxHearts }).map((_, idx) => (
              <Heart
                key={idx}
                className={`w-4 h-4 ${
                  idx < hud.hearts
                    ? 'text-rose-500 fill-rose-500'
                    : 'text-slate-600'
                }`}
              />
            ))}
          </div>
        )}

        <div className="flex items-baseline gap-1.5 whitespace-nowrap">
          <span className="text-slate-400">Moves</span>
          <span className="font-mono font-bold text-slate-100 tabular-nums">
            {hud.moves}
          </span>
        </div>

        <div className="flex items-baseline gap-1.5 whitespace-nowrap">
          <span className="text-slate-400">Time</span>
          <span className="font-mono font-bold text-slate-100 tabular-nums">
            {formatDuration(hud.elapsedSeconds)}
          </span>
        </div>

        <div className="hidden sm:flex items-baseline gap-1.5 whitespace-nowrap">
          <span className="text-slate-400">Score</span>
          <span className="font-mono font-bold text-amber-400 tabular-nums">
            {hud.score}
          </span>
        </div>

        <div className="hidden lg:flex items-baseline gap-1.5 whitespace-nowrap">
          <span className="text-slate-400">Best</span>
          <span className="font-mono font-semibold text-slate-300 tabular-nums">
            {highScore}
          </span>
        </div>
      </div>

      {/* Right: Functional Action Controls */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          type="button"
          onClick={onUndo}
          disabled={!hud.canUndo}
          title="Undo Move (Z)"
          aria-label="Undo Move"
          className="h-9 sm:h-10 px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-lg text-xs sm:text-sm font-medium bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <Undo2 className="w-4 h-4" />
          <span className="hidden sm:inline">Undo</span>
        </button>

        <button
          type="button"
          onClick={onRestart}
          title="Restart Level (R)"
          aria-label="Restart Level"
          className="h-9 sm:h-10 px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-lg text-xs sm:text-sm font-medium bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <RotateCcw className="w-4 h-4" />
          <span className="hidden sm:inline">Restart</span>
        </button>

        <button
          type="button"
          onClick={onToggleSound}
          title={soundEnabled ? 'Mute Sound (M)' : 'Enable Sound (M)'}
          aria-label={soundEnabled ? 'Mute Sound' : 'Enable Sound'}
          className="h-9 sm:h-10 w-9 sm:w-10 inline-flex items-center justify-center rounded-lg bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          {soundEnabled ? (
            <Volume2 className="w-4 h-4 text-emerald-400" />
          ) : (
            <VolumeX className="w-4 h-4 text-slate-400" />
          )}
        </button>

        <button
          type="button"
          onClick={onPause}
          title="Pause Game (Esc)"
          aria-label="Pause Game"
          className="h-9 sm:h-10 px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-lg text-xs sm:text-sm font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
        >
          <Pause className="w-4 h-4" />
          <span className="hidden sm:inline">Pause</span>
        </button>
      </div>
    </header>
  );
};
