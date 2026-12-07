import React, { useEffect, useRef, useState } from 'react';
import {
  Music,
  Pause,
  Play,
  SlidersHorizontal,
  Sparkles,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';

export interface AudioControlProps {
  soundEnabled: boolean;
  sfxEnabled: boolean;
  musicEnabled: boolean;
  soundVolume: number;
  onToggleSound: () => void;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
  onChangeVolume: (volume: number) => void;
}

function VolumeIcon({
  soundEnabled,
  volume,
  className = 'w-4 h-4',
}: {
  soundEnabled: boolean;
  volume: number;
  className?: string;
}) {
  if (!soundEnabled || volume <= 0.01) {
    return <VolumeX className={`${className} text-slate-400`} />;
  }
  if (volume < 0.45) {
    return <Volume1 className={`${className} text-emerald-400`} />;
  }
  return <Volume2 className={`${className} text-emerald-400`} />;
}

/**
 * Full inline audio mixer card used inside the Pause Modal.
 */
export const AudioControlsPanel: React.FC<AudioControlProps> = ({
  soundEnabled,
  sfxEnabled,
  musicEnabled,
  soundVolume,
  onToggleSound,
  onToggleMusic,
  onToggleSfx,
  onChangeVolume,
}) => {
  const pct = Math.round(soundVolume * 100);

  return (
    <div className="rounded-xl bg-[#101827]/90 border border-slate-700/80 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Audio &amp; Music
        </span>
        <button
          type="button"
          onClick={onToggleSound}
          className={`h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md text-xs font-semibold border transition-all duration-150 cursor-pointer ${
            soundEnabled
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/25'
              : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
          }`}
        >
          <VolumeIcon soundEnabled={soundEnabled} volume={soundVolume} className="w-3.5 h-3.5" />
          <span>{soundEnabled ? 'Unmuted' : 'Muted'}</span>
        </button>
      </div>

      {/* Master Volume Slider */}
      <div className="flex items-center gap-3">
        <label
          htmlFor="pause-volume-slider"
          className="text-xs text-slate-300 shrink-0 w-14"
        >
          Volume
        </label>
        <input
          id="pause-volume-slider"
          type="range"
          min={0}
          max={100}
          value={pct}
          onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
          aria-label="Master Volume"
          className="flex-1 h-1.5 rounded-lg appearance-none bg-slate-700 accent-amber-400 cursor-pointer"
        />
        <span className="font-mono text-xs font-semibold text-amber-300 tabular-nums w-9 text-right">
          {pct}%
        </span>
      </div>

      {/* Background Music Play/Pause & Optional SFX Toggle */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onToggleMusic}
          className={`h-9 px-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold border transition-all duration-150 cursor-pointer ${
            musicEnabled && soundEnabled
              ? 'bg-sky-500/15 text-sky-300 border-sky-400/45 hover:bg-sky-500/25'
              : 'bg-slate-800/90 text-slate-300 border-slate-700 hover:bg-slate-700'
          }`}
        >
          {musicEnabled ? (
            <>
              <Pause className="w-3.5 h-3.5" />
              <span>Music: On</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5" />
              <span>Music: Paused</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleSfx}
          className={`h-9 px-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold border transition-all duration-150 cursor-pointer ${
            sfxEnabled && soundEnabled
              ? 'bg-amber-500/15 text-amber-300 border-amber-400/45 hover:bg-amber-500/25'
              : 'bg-slate-800/90 text-slate-300 border-slate-700 hover:bg-slate-700'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{sfxEnabled ? 'SFX: On' : 'SFX: Off'}</span>
        </button>
      </div>
    </div>
  );
};

interface AudioPopoverButtonProps extends AudioControlProps {
  size?: 'hud' | 'title';
}

/**
 * Compact audio bar (Music Play/Pause + Mute/Unmute + Volume/SFX popover)
 * for the Title Screen and Gameplay HUD.
 */
export const AudioControlsCluster: React.FC<AudioPopoverButtonProps> = ({
  size = 'hud',
  soundEnabled,
  sfxEnabled,
  musicEnabled,
  soundVolume,
  onToggleSound,
  onToggleMusic,
  onToggleSfx,
  onChangeVolume,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const pct = Math.round(soundVolume * 100);
  const btnSize =
    size === 'title'
      ? 'h-12 w-12 rounded-xl border-slate-600/80 shadow-[0_6px_18px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)]'
      : 'h-9 sm:h-10 w-9 sm:w-10 rounded-lg border-slate-700';

  const musicBtnClass =
    size === 'title'
      ? 'h-12 px-3.5 rounded-xl border-slate-600/80 shadow-[0_6px_18px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)]'
      : 'h-9 sm:h-10 w-9 sm:w-10 rounded-lg border-slate-700';

  return (
    <div ref={rootRef} className="relative inline-flex items-center gap-1.5 sm:gap-2 shrink-0">
      {/* Music Play/Pause Button */}
      <button
        type="button"
        onClick={onToggleMusic}
        title={
          musicEnabled
            ? 'Pause Background Music'
            : 'Play Background Music'
        }
        aria-label={
          musicEnabled ? 'Pause Background Music' : 'Play Background Music'
        }
        className={`${musicBtnClass} inline-flex items-center justify-center gap-1.5 bg-slate-800/95 text-slate-100 border hover:bg-slate-700 hover:border-sky-400/60 active:scale-95 transition-all duration-150 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400`}
      >
        <Music
          className={`w-4 h-4 ${
            musicEnabled && soundEnabled ? 'text-sky-400' : 'text-slate-400'
          }`}
        />
        {size === 'title' && (
          <span className="text-sm font-semibold hidden sm:inline">
            {musicEnabled ? 'Music On' : 'Music Off'}
          </span>
        )}
      </button>

      {/* Master Mute / Unmute Button */}
      <button
        type="button"
        onClick={onToggleSound}
        title={soundEnabled ? 'Mute All Audio (M)' : 'Unmute Audio (M)'}
        aria-label={soundEnabled ? 'Mute Sound' : 'Unmute Sound'}
        className={`${btnSize} inline-flex items-center justify-center bg-slate-800/95 text-slate-100 border hover:bg-slate-700 hover:border-slate-500 active:scale-95 transition-all duration-150 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400`}
      >
        <VolumeIcon
          soundEnabled={soundEnabled}
          volume={soundVolume}
          className={size === 'title' ? 'w-5 h-5' : 'w-4 h-4'}
        />
      </button>

      {/* Volume & SFX Settings Popover Trigger */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Volume & Sound Effects Settings"
        aria-label="Audio Settings"
        aria-expanded={open}
        className={`${btnSize} inline-flex items-center justify-center bg-slate-800/95 text-slate-100 border hover:bg-slate-700 hover:border-amber-400/60 active:scale-95 transition-all duration-150 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400`}
      >
        <SlidersHorizontal
          className={`${size === 'title' ? 'w-4 h-4' : 'w-4 h-4'} ${
            open ? 'text-amber-400' : 'text-slate-300'
          }`}
        />
      </button>

      {open && (
        <div
          role="region"
          aria-label="Audio Settings"
          className={`absolute right-0 ${
            size === 'title' ? 'bottom-14 sm:bottom-auto sm:top-14' : 'top-11'
          } z-50 w-64 rounded-xl bg-[#151F31] border border-slate-700/90 p-3.5 shadow-[0_18px_48px_rgba(0,0,0,0.75)] space-y-3`}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200">Master Volume</span>
            <span className="font-mono font-bold text-amber-300 tabular-nums">
              {pct}%
            </span>
          </div>

          <input
            type="range"
            min={0}
            max={100}
            value={pct}
            onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
            aria-label="Master Volume"
            className="w-full h-1.5 rounded-lg appearance-none bg-slate-700 accent-amber-400 cursor-pointer"
          />

          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-700/70">
            <button
              type="button"
              onClick={onToggleMusic}
              className={`h-8 px-2 inline-flex items-center justify-center gap-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                musicEnabled
                  ? 'bg-sky-500/15 text-sky-300 border-sky-400/45 hover:bg-sky-500/25'
                  : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700'
              }`}
            >
              {musicEnabled ? (
                <Pause className="w-3 h-3" />
              ) : (
                <Play className="w-3 h-3" />
              )}
              <span>{musicEnabled ? 'Music On' : 'Paused'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleSfx}
              className={`h-8 px-2 inline-flex items-center justify-center gap-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                sfxEnabled
                  ? 'bg-amber-500/15 text-amber-300 border-amber-400/45 hover:bg-amber-500/25'
                  : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>{sfxEnabled ? 'SFX On' : 'SFX Off'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
