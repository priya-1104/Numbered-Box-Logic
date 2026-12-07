import React from 'react';
import {
  Clock,
  Grid2X2,
  Heart,
  Lightbulb,
  Pause,
  RotateCcw,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatElapsedTime } from '../game/timer';
import { HudSnapshot } from '../game/types';
import { Logo } from './Logo';

interface HudBarProps {
  hud: HudSnapshot;
  highScore: number;
  soundEnabled: boolean;
  onHint: () => void;
  onUndo: () => void;
  onRestart: () => void;
  onPause: () => void;
  onLevelSelect: () => void;
  onTitle: () => void;
  onToggleSound: () => void;
}

export function formatDuration(seconds: number): string {
  return formatElapsedTime(seconds);
}

export const HudBar: React.FC<HudBarProps> = ({
  hud,
  highScore,
  soundEnabled,
  onHint,
  onUndo,
  onRestart,
  onPause,
  onLevelSelect,
  onTitle,
  onToggleSound,
}) => {
  return (
    <header className="w-full shrink-0 bg-[#131C2B]/95 backdrop-blur-md border-b border-slate-700/75 px-3 sm:px-5 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 z-20 shadow-[0_6px_24px_rgba(0,0,0,0.4)]">
      {/* Zone 1: Game Title & Level Display */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onTitle}
          title="Return to Main Title"
          aria-label="Numbered Box Logic — Return to Main Title"
          className="inline-flex items-center gap-2 rounded-lg py-0.5 pr-1 hover:opacity-90 active:scale-95 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 shrink-0"
        >
          <Logo iconOnly />
          <span className="hidden xl:inline font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
            Numbered Box Logic
          </span>
        </button>

        <span className="hidden xl:inline text-slate-600" aria-hidden="true">
          /
        </span>

        <div className="flex items-center gap-2 min-w-0">
          <span className="font-display text-sm sm:text-base font-bold text-amber-400 whitespace-nowrap">
            Level {hud.levelId}
          </span>
          <span className="hidden sm:inline text-slate-500" aria-hidden="true">
            –
          </span>
          <span className="hidden sm:inline text-sm font-semibold text-slate-100 truncate max-w-[170px]">
            {hud.levelTitle}
          </span>
          <span className="hidden lg:inline text-slate-600" aria-hidden="true">
            ·
          </span>
          <span
            className={`hidden lg:inline text-xs font-semibold whitespace-nowrap ${
              hud.difficulty === 'Hard' || hud.difficulty === 'Expert'
                ? 'text-rose-400'
                : 'text-slate-300'
            }`}
          >
            Difficulty: {hud.difficulty}
          </span>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <span
            title="Targets Completed"
            className="font-mono text-xs sm:text-sm font-bold text-emerald-400 tabular-nums whitespace-nowrap"
          >
            {hud.matchedCount}/{hud.totalCrates}
          </span>
        </div>
      </div>

      {/* Zone 2: Score, Moves, Time, Hearts Display */}
      <div className="flex items-center gap-3 sm:gap-5 text-xs sm:text-sm">
        {hud.hasHazards && (
          <div
            className="flex items-center gap-1"
            aria-label={`${hud.hearts} of ${hud.maxHearts} hearts remaining`}
          >
            {Array.from({ length: hud.maxHearts }).map((_, idx) => (
              <Heart
                key={idx}
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
                  idx < hud.hearts
                    ? 'text-rose-500 fill-rose-500'
                    : 'text-slate-600'
                }`}
              />
            ))}
          </div>
        )}

        <div className="flex items-baseline gap-1.5 whitespace-nowrap">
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

        <div className="flex items-baseline gap-1.5 whitespace-nowrap">
          <span className="text-slate-400">Moves</span>
          <span className="font-mono font-bold text-slate-100 tabular-nums">
            {hud.moves}
          </span>
        </div>

        <div
          className="flex items-center gap-1.5 whitespace-nowrap"
          aria-label={`Elapsed playing time ${formatDuration(hud.elapsedSeconds)}${
            hud.timerStatus === 'PAUSED'
              ? ' (Paused)'
              : hud.timerStatus === 'STOPPED'
                ? ' (Stopped)'
                : ''
          }`}
        >
          <Clock
            className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
              hud.timerStatus === 'PAUSED'
                ? 'text-amber-400'
                : hud.timerStatus === 'STOPPED'
                  ? 'text-emerald-400'
                  : 'text-slate-400'
            }`}
          />
          <span className="text-slate-400">Time</span>
          <span
            className={`font-mono font-bold tabular-nums ${
              hud.timerStatus === 'PAUSED'
                ? 'text-amber-300'
                : hud.timerStatus === 'STOPPED'
                  ? 'text-emerald-300'
                  : 'text-slate-100'
            }`}
          >
            {formatDuration(hud.elapsedSeconds)}
          </span>
        </div>
      </div>

      {/* Zone 3: Navigation & Gameplay Controls */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto sm:ml-0">
        <button
          type="button"
          onClick={onLevelSelect}
          title="Select Level"
          aria-label="Select Level"
          className="h-9 sm:h-10 px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-lg text-xs sm:text-sm font-medium bg-slate-800/95 text-slate-200 border border-slate-700 hover:bg-slate-700 hover:border-slate-500 active:scale-95 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <Grid2X2 className="w-4 h-4 text-sky-400" />
          <span className="hidden lg:inline">Levels</span>
        </button>

        <button
          type="button"
          onClick={onHint}
          disabled={hud.hintsRemaining <= 0 && !hud.hasActiveHint}
          title={`Show Next Move Hint (H) — ${hud.hintsRemaining} of ${hud.maxHints} left`}
          aria-label={`Hint, ${hud.hintsRemaining} of ${hud.maxHints} remaining`}
          className={`h-9 sm:h-10 px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-lg text-xs sm:text-sm font-medium border active:scale-95 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 disabled:opacity-40 disabled:pointer-events-none ${
            hud.hasActiveHint
              ? 'bg-amber-500/20 text-amber-300 border-amber-400/60 hover:bg-amber-500/30'
              : 'bg-slate-800/95 text-slate-200 border-slate-700 hover:bg-slate-700 hover:border-slate-500'
          }`}
        >
          <Lightbulb className="w-4 h-4 text-amber-400" />
          <span className="hidden md:inline">Hint</span>
          <span className="font-mono font-bold tabular-nums text-amber-300">
            {hud.hintsRemaining}
          </span>
        </button>

        <button
          type="button"
          onClick={onUndo}
          disabled={!hud.canUndo}
          title="Undo Move (Z)"
          aria-label="Undo Move"
          className="h-9 sm:h-10 px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-lg text-xs sm:text-sm font-medium bg-slate-800/95 text-slate-200 border border-slate-700 hover:bg-slate-700 hover:border-slate-500 disabled:opacity-40 disabled:pointer-events-none active:scale-95 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <Undo2 className="w-4 h-4" />
          <span className="hidden md:inline">Undo</span>
        </button>

        <button
          type="button"
          onClick={onRestart}
          title="Restart Level (R)"
          aria-label="Restart Level"
          className="h-9 sm:h-10 px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-lg text-xs sm:text-sm font-medium bg-slate-800/95 text-slate-200 border border-slate-700 hover:bg-slate-700 hover:border-slate-500 active:scale-95 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <RotateCcw className="w-4 h-4" />
          <span className="hidden md:inline">Restart</span>
        </button>

        <button
          type="button"
          onClick={onToggleSound}
          title={soundEnabled ? 'Mute Sound (M)' : 'Enable Sound (M)'}
          aria-label={soundEnabled ? 'Mute Sound' : 'Enable Sound'}
          className="h-9 sm:h-10 w-9 sm:w-10 inline-flex items-center justify-center rounded-lg bg-slate-800/95 text-slate-200 border border-slate-700 hover:bg-slate-700 hover:border-slate-500 active:scale-95 transition-all duration-150 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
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
          className="h-9 sm:h-10 px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-lg text-xs sm:text-sm font-bold bg-gradient-to-b from-amber-400 to-amber-500 text-slate-950 hover:from-amber-300 hover:to-amber-400 active:scale-95 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer shadow-[0_4px_14px_rgba(245,158,11,0.3),inset_0_1px_0_rgba(255,255,255,0.35)] focus-visible:outline-2 focus-visible:outline-white"
        >
          <Pause className="w-4 h-4" />
          <span className="hidden sm:inline">Pause</span>
        </button>
      </div>
    </header>
  );
};
