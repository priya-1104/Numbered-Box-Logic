import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Award, BookOpen, Grid2X2, Play, X } from 'lucide-react';
import { AchievementsModal } from './components/AchievementsModal';
import { AudioControlsCluster } from './components/AudioControls';
import { BeginnerTutorial } from './components/BeginnerTutorial';
import {
  GameOverModal,
  PauseModal,
  ResetProgressModal,
  RestartConfirmModal,
  VictoryModal,
} from './components/GameModals';
import { HudBar, formatDuration } from './components/HudBar';
import { LevelSelectModal } from './components/LevelSelectModal';
import {
  LevelTransitionInfo,
  LevelTransitionOverlay,
} from './components/LevelTransitionOverlay';
import { Logo } from './components/Logo';
import { PlayerStatsSection } from './components/PlayerStatsSection';
import { TouchControls } from './components/TouchControls';
import { soundFX } from './game/audio';
import { GAME_CONFIG } from './game/config';
import { PuzzleEngine } from './game/engine';
import {
  createGeneratedLevel,
  getLevelById,
  getNextLevelId,
  getTotalLevels,
} from './game/levels';
import {
  isLevelUnlocked,
  loadProgress,
  markTutorialCompleted,
  parseStoredProgressJson,
  recordLevelVictory,
  resetProgress,
  saveActiveSession,
  saveProgress,
  updateLastPlayedLevel,
} from './game/storage';
import {
  Direction,
  GameScreenState,
  HudSnapshot,
  LevelConfig,
  PlayerProgress,
  VictorySummary,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  levelId: 1,
  levelTitle: 'First Shift',
  difficulty: 'Beginner',
  score: 0,
  moves: 0,
  elapsedSeconds: 0,
  timerStatus: 'IDLE',
  matchedCount: 0,
  totalCrates: 2,
  hearts: 3,
  maxHearts: 3,
  hasHazards: false,
  canUndo: false,
  hintsRemaining: 3,
  maxHints: 3,
  hasActiveHint: false,
  selectedCrateId: null,
  statusMessage: null,
  tutorialStep: 0,
};

export default function App() {
  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const [screen, setScreen] = useState<GameScreenState>('TITLE');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [victorySummary, setVictorySummary] = useState<VictorySummary | null>(
    null
  );
  const [gameOverReason, setGameOverReason] = useState<string>(
    'Caught by a hazard.'
  );

  const [isCellHovered, setIsCellHovered] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showRestartConfirm, setShowRestartConfirm] = useState(false);
  const [showAchievements, setShowAchievements] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [levelTransition, setLevelTransition] =
    useState<LevelTransitionInfo | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PuzzleEngine | null>(null);
  const activeLevelConfigRef = useRef<LevelConfig | null>(null);
  const screenRef = useRef<GameScreenState>(screen);
  const prevScreenRef = useRef<GameScreenState>('TITLE');
  const progressRef = useRef<PlayerProgress>(progress);
  const restartOpenedFromPausedRef = useRef(false);
  const showRestartConfirmRef = useRef(false);
  const transitionTimerRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const wasSwipeRef = useRef(false);

  useEffect(() => {
    showRestartConfirmRef.current = showRestartConfirm;
  }, [showRestartConfirm]);

  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);

  useEffect(() => {
    progressRef.current = progress;
    soundFX.applyPreferences({
      soundEnabled: progress.soundEnabled,
      sfxEnabled: progress.sfxEnabled ?? true,
      musicEnabled: progress.musicEnabled ?? true,
      soundVolume: progress.soundVolume ?? 0.75,
    });
  }, [progress]);

  // Mount isolated Canvas & Engine once
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const engine = new PuzzleEngine(canvas, {
      onHudChange: (snapshot) => {
        setHud(snapshot);
      },
      onVictory: (summary) => {
        const recorded = recordLevelVictory(
          progressRef.current,
          summary.levelId,
          summary.score,
          summary.moves,
          summary.elapsedSeconds,
          summary.stars,
          summary.heartsRemaining
        );
        const finalProgress =
          summary.levelId === 1
            ? markTutorialCompleted(recorded.next, true)
            : recorded.next;
        progressRef.current = finalProgress;
        setProgress(finalProgress);
        setShowTutorial(false);
        setVictorySummary({
          ...summary,
          isNewBest: recorded.isNewBest,
          newlyUnlockedAchievements: recorded.newlyUnlockedAchievements,
        });
        setScreen('VICTORY');
      },
      onGameOver: (reason, latestHud) => {
        setHud(latestHud);
        setGameOverReason(reason);
        setScreen('GAME_OVER');
      },
      onSessionChange: (session) => {
        const next = saveActiveSession(progressRef.current, session);
        progressRef.current = next;
        setProgress(next);
      },
    });

    engineRef.current = engine;
    // Show Level 2 live workshop preview in ambient mode on Title Screen
    engine.loadLevel(2, true);
    engine.resize(container.clientWidth, container.clientHeight);
    engine.startLoop();

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        engine.resize(width, height);
      }
    });
    resizeObserver.observe(container);

    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = null;
      }
      resizeObserver.disconnect();
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const triggerLevelTransition = useCallback(
    (config: LevelConfig, isRemixed = false) => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
      setLevelTransition({
        key: Date.now(),
        levelId: config.id,
        levelTitle: config.title,
        difficulty: config.difficulty,
        isRemixed,
      });
      transitionTimerRef.current = window.setTimeout(() => {
        transitionTimerRef.current = null;
        setLevelTransition(null);
      }, 520);
    },
    []
  );

  const startLevel = useCallback(
    (levelId: number) => {
      if (!isLevelUnlocked(progressRef.current, levelId)) return;
      soundFX.playClick();
      setShowRestartConfirm(false);
      setVictorySummary(null);
      const updated = updateLastPlayedLevel(progressRef.current, levelId);
      progressRef.current = updated;
      setProgress(updated);
      const config = getLevelById(levelId);
      activeLevelConfigRef.current = config;
      engineRef.current?.loadLevel(config, false);
      setShowTutorial(levelId === 1 && !updated.tutorialCompleted);
      triggerLevelTransition(config, false);
      setScreen('PLAYING');
    },
    [triggerLevelTransition]
  );

  const startGeneratedLevel = useCallback(
    (baseLevelId: number) => {
      if (!isLevelUnlocked(progressRef.current, baseLevelId)) return;
      soundFX.playClick();
      setShowRestartConfirm(false);
      setVictorySummary(null);
      const updated = updateLastPlayedLevel(progressRef.current, baseLevelId);
      progressRef.current = updated;
      setProgress(updated);
      const generated = createGeneratedLevel(baseLevelId);
      activeLevelConfigRef.current = generated;
      engineRef.current?.loadLevel(generated, false);
      setShowTutorial(false);
      triggerLevelTransition(generated, true);
      setScreen('PLAYING');
    },
    [triggerLevelTransition]
  );

  const handleResumeSavedSession = useCallback(() => {
    const saved = progressRef.current.activeSession;
    if (!saved) return;
    soundFX.playClick();
    setShowRestartConfirm(false);
    setVictorySummary(null);
    activeLevelConfigRef.current = saved.levelConfig;
    const restored = engineRef.current?.restoreSession(saved) ?? false;
    if (restored) {
      setShowTutorial(
        saved.levelId === 1 && !progressRef.current.tutorialCompleted
      );
      triggerLevelTransition(saved.levelConfig, false);
      setScreen('PLAYING');
    } else {
      const next = saveActiveSession(progressRef.current, null);
      progressRef.current = next;
      setProgress(next);
      startLevel(saved.levelId);
    }
  }, [startLevel, triggerLevelTransition]);

  const handleToggleSound = useCallback(() => {
    setProgress((prev) => {
      const nextEnabled = !prev.soundEnabled;
      soundFX.applyPreferences({ soundEnabled: nextEnabled });
      if (nextEnabled) {
        soundFX.unlockFromGesture();
        soundFX.playClick();
      }
      const next = { ...prev, soundEnabled: nextEnabled };
      saveProgress(next);
      return next;
    });
  }, []);

  const handleToggleMusic = useCallback(() => {
    setProgress((prev) => {
      const nextMusic = !(prev.musicEnabled ?? true);
      soundFX.applyPreferences({ musicEnabled: nextMusic });
      soundFX.unlockFromGesture();
      soundFX.playClick();
      const next = { ...prev, musicEnabled: nextMusic };
      saveProgress(next);
      return next;
    });
  }, []);

  const handleToggleSfx = useCallback(() => {
    setProgress((prev) => {
      const nextSfx = !(prev.sfxEnabled ?? true);
      soundFX.applyPreferences({ sfxEnabled: nextSfx });
      if (nextSfx) {
        soundFX.unlockFromGesture();
        soundFX.playClick();
      }
      const next = { ...prev, sfxEnabled: nextSfx };
      saveProgress(next);
      return next;
    });
  }, []);

  const handleChangeVolume = useCallback((volume: number) => {
    const clamped = Math.min(1, Math.max(0, Math.round(volume * 100) / 100));
    setProgress((prev) => {
      soundFX.applyPreferences({ soundVolume: clamped });
      soundFX.unlockFromGesture();
      const next = { ...prev, soundVolume: clamped };
      saveProgress(next);
      return next;
    });
  }, []);

  const handleConfirmResetProgress = useCallback(() => {
    const fresh = resetProgress();
    progressRef.current = fresh;
    soundFX.applyPreferences({
      soundEnabled: fresh.soundEnabled,
      sfxEnabled: fresh.sfxEnabled ?? true,
      musicEnabled: fresh.musicEnabled ?? true,
      soundVolume: fresh.soundVolume ?? 0.75,
    });
    soundFX.playClick();
    setProgress(fresh);
    setShowResetConfirm(false);
    setVictorySummary(null);

    // If the user opened Level Select from a paused/locked level (e.g. Level 3), return cleanly to Title
    if (
      screenRef.current === 'LEVEL_SELECT' &&
      (prevScreenRef.current === 'PLAYING' || prevScreenRef.current === 'PAUSED')
    ) {
      prevScreenRef.current = 'TITLE';
      activeLevelConfigRef.current = null;
      engineRef.current?.loadLevel(2, true);
    }
  }, []);

  const handlePause = useCallback(() => {
    if (screenRef.current !== 'PLAYING') return;
    soundFX.playClick();
    engineRef.current?.setPaused(true);
    setScreen('PAUSED');
  }, []);

  const handleResume = useCallback(() => {
    if (screenRef.current !== 'PAUSED') return;
    soundFX.playClick();
    engineRef.current?.setPaused(false);
    setScreen('PLAYING');
  }, []);

  const handleRestartImmediate = useCallback(() => {
    soundFX.playClick();
    setShowRestartConfirm(false);
    setVictorySummary(null);
    const currentConfig =
      activeLevelConfigRef.current ?? getLevelById(hud.levelId);
    engineRef.current?.loadLevel(currentConfig, false);
    setShowTutorial(
      currentConfig.id === 1 && !progressRef.current.tutorialCompleted
    );
    setScreen('PLAYING');
  }, [hud.levelId]);

  const handleRequestRestart = useCallback(() => {
    if (
      screenRef.current !== 'PLAYING' &&
      screenRef.current !== 'PAUSED'
    ) {
      return;
    }
    soundFX.playClick();
    restartOpenedFromPausedRef.current = screenRef.current === 'PAUSED';
    if (screenRef.current === 'PLAYING') {
      engineRef.current?.setPaused(true);
    }
    setShowRestartConfirm(true);
  }, []);

  const handleCancelRestart = useCallback(() => {
    soundFX.playClick();
    setShowRestartConfirm(false);
    if (!restartOpenedFromPausedRef.current && screenRef.current === 'PLAYING') {
      engineRef.current?.setPaused(false);
    }
  }, []);

  const handleFinishTutorial = useCallback(() => {
    soundFX.playClick();
    const next = markTutorialCompleted(progressRef.current, true);
    progressRef.current = next;
    setProgress(next);
    setShowTutorial(false);
  }, []);

  const handleHint = useCallback(() => {
    engineRef.current?.requestHint();
  }, []);

  const handleUndo = useCallback(() => {
    engineRef.current?.undo();
  }, []);

  const handleDeselect = useCallback(() => {
    engineRef.current?.deselectCrate();
  }, []);

  const handleMove = useCallback((dir: Direction) => {
    engineRef.current?.handleMoveInput(dir);
  }, []);

  const handleOpenLevelSelect = useCallback(() => {
    soundFX.playClick();
    prevScreenRef.current = screenRef.current;
    if (screenRef.current === 'PLAYING') {
      engineRef.current?.setPaused(true);
    }
    setScreen('LEVEL_SELECT');
  }, []);

  const handleBackFromLevelSelect = useCallback(() => {
    soundFX.playClick();
    const prev = prevScreenRef.current;
    if (prev === 'PLAYING') {
      engineRef.current?.setPaused(false);
      setScreen('PLAYING');
    } else if (prev === 'PAUSED' || prev === 'VICTORY' || prev === 'GAME_OVER') {
      setScreen(prev);
    } else {
      engineRef.current?.loadLevel(2, true);
      setScreen('TITLE');
    }
  }, []);

  const handleReturnToTitle = useCallback(() => {
    soundFX.playClick();
    if (
      screenRef.current === 'PLAYING' ||
      screenRef.current === 'PAUSED' ||
      screenRef.current === 'LEVEL_SELECT'
    ) {
      const session = engineRef.current?.exportSession() ?? null;
      if (session) {
        const next = saveActiveSession(progressRef.current, session);
        progressRef.current = next;
        setProgress(next);
      }
    }
    setVictorySummary(null);
    engineRef.current?.loadLevel(2, true);
    setScreen('TITLE');
  }, []);

  // Global keyboard controls + blur reset
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key;
      const lower = key.toLowerCase();

      if (
        key === 'ArrowUp' ||
        key === 'ArrowDown' ||
        key === 'ArrowLeft' ||
        key === 'ArrowRight' ||
        key === ' '
      ) {
        e.preventDefault();
      }

      if (screenRef.current === 'TITLE') {
        if (key === 'Enter' || key === ' ') {
          if (progressRef.current.activeSession) {
            handleResumeSavedSession();
          } else {
            startLevel(1);
          }
        } else if (lower === 'm') {
          handleToggleSound();
        }
        return;
      }

      if (showRestartConfirmRef.current) {
        if (key === 'Escape') {
          handleCancelRestart();
        }
        return;
      }

      if (screenRef.current === 'PAUSED') {
        if (key === 'Escape' || lower === 'p') {
          handleResume();
        } else if (lower === 'r') {
          handleRequestRestart();
        } else if (lower === 'm') {
          handleToggleSound();
        }
        return;
      }

      if (screenRef.current !== 'PLAYING') return;

      if (key === 'ArrowUp' || lower === 'w') {
        handleMove('UP');
      } else if (key === 'ArrowDown' || lower === 's') {
        handleMove('DOWN');
      } else if (key === 'ArrowLeft' || lower === 'a') {
        handleMove('LEFT');
      } else if (key === 'ArrowRight' || lower === 'd') {
        handleMove('RIGHT');
      } else if (lower === 'h') {
        handleHint();
      } else if (lower === 'z' || key === 'Backspace') {
        handleUndo();
      } else if (lower === 'r') {
        handleRequestRestart();
      } else if (lower === 'm') {
        handleToggleSound();
      } else if (key === 'Escape' || lower === 'p') {
        handlePause();
      }
    };

    const flushActiveSession = () => {
      if (screenRef.current === 'PLAYING' || screenRef.current === 'PAUSED') {
        const session = engineRef.current?.exportSession() ?? null;
        if (session) {
          const next = saveActiveSession(progressRef.current, session);
          progressRef.current = next;
          setProgress(next);
        }
      }
    };

    const onWindowBlur = () => {
      touchStartRef.current = null;
    };

    const onVisibilityChange = () => {
      soundFX.setHiddenPaused(document.hidden);
      if (document.hidden && screenRef.current === 'PLAYING') {
        flushActiveSession();
        handlePause();
      }
    };

    const onFirstGesture = () => {
      soundFX.unlockFromGesture();
    };

    const onStorageChange = (e: StorageEvent) => {
      if (e.key !== null && e.key !== GAME_CONFIG.storageKey) return;
      const { progress: synced } = parseStoredProgressJson(e.newValue);
      progressRef.current = synced;
      setProgress(synced);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true });
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('beforeunload', flushActiveSession);
    window.addEventListener('pagehide', flushActiveSession);
    window.addEventListener('storage', onStorageChange);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('beforeunload', flushActiveSession);
      window.removeEventListener('pagehide', flushActiveSession);
      window.removeEventListener('storage', onStorageChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [
    handleCancelRestart,
    handleHint,
    handleMove,
    handlePause,
    handleRequestRestart,
    handleResume,
    handleResumeSavedSession,
    handleToggleSound,
    handleUndo,
    startLevel,
  ]);

  // Swipe gestures on canvas for mobile play
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (screen !== 'PLAYING' || e.touches.length === 0) return;
    wasSwipeRef.current = false;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (
      screen !== 'PLAYING' ||
      !touchStartRef.current ||
      e.changedTouches.length === 0
    ) {
      return;
    }
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.hypot(dx, dy) < 24) return;
    wasSwipeRef.current = true;
    if (Math.abs(dx) > Math.abs(dy)) {
      handleMove(dx > 0 ? 'RIGHT' : 'LEFT');
    } else {
      handleMove(dy > 0 ? 'DOWN' : 'UP');
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (screen !== 'PLAYING') {
      if (isCellHovered) setIsCellHovered(false);
      return;
    }
    const interactive =
      engineRef.current?.handlePointerMove(e.clientX, e.clientY) ?? false;
    if (interactive !== isCellHovered) {
      setIsCellHovered(interactive);
    }
  };

  const handleCanvasPointerLeave = () => {
    engineRef.current?.clearPointerHover();
    if (isCellHovered) setIsCellHovered(false);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (screen !== 'PLAYING') return;
    if (wasSwipeRef.current) {
      wasSwipeRef.current = false;
      return;
    }
    engineRef.current?.handlePointerClick(e.clientX, e.clientY);
  };

  const activeLevel =
    engineRef.current?.getCurrentLevel() ?? getLevelById(hud.levelId);
  const currentHint =
    hud.statusMessage ??
    activeLevel.tutorialHints[
      Math.min(hud.tutorialStep, activeLevel.tutorialHints.length - 1)
    ];

  const savedSession = progress.activeSession ?? null;

  return (
    <div className="h-dvh w-screen overflow-hidden flex flex-col bg-[#0D131F] select-none">
      {/* Playing HUD Bar */}
      {(screen === 'PLAYING' ||
        screen === 'PAUSED' ||
        screen === 'VICTORY' ||
        screen === 'GAME_OVER') && (
        <HudBar
          hud={hud}
          highScore={progress.highScore}
          soundEnabled={progress.soundEnabled}
          sfxEnabled={progress.sfxEnabled ?? true}
          musicEnabled={progress.musicEnabled ?? true}
          soundVolume={progress.soundVolume ?? 0.75}
          onHint={handleHint}
          onUndo={handleUndo}
          onRestart={handleRequestRestart}
          onPause={handlePause}
          onLevelSelect={handleOpenLevelSelect}
          onTitle={handleReturnToTitle}
          onToggleSound={handleToggleSound}
          onToggleMusic={handleToggleMusic}
          onToggleSfx={handleToggleSfx}
          onChangeVolume={handleChangeVolume}
        />
      )}

      {/* Main Playfield Container (Isolated Canvas Mount) */}
      <div
        ref={containerRef}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="relative flex-1 min-h-0 w-full"
      >
        <canvas
          ref={canvasRef}
          onPointerMove={handleCanvasPointerMove}
          onPointerLeave={handleCanvasPointerLeave}
          onClick={handleCanvasClick}
          className={`block w-full h-full ${
            isCellHovered ? 'cursor-pointer' : 'cursor-default'
          }`}
          aria-label="Numbered Box Logic Game Board"
        />

        {/* Interactive Beginner Tutorial Overlay (Level 1) */}
        {screen === 'PLAYING' && hud.levelId === 1 && showTutorial && (
          <BeginnerTutorial
            hud={hud}
            onComplete={handleFinishTutorial}
            onDismiss={handleFinishTutorial}
          />
        )}

        {/* Title Screen Overlay */}
        {screen === 'TITLE' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center md:justify-start bg-gradient-to-r from-[#090E18]/96 via-[#0D1524]/88 to-[#0D1524]/45 p-4 sm:p-8 md:pl-14 lg:pl-20 overflow-y-auto">
            {/* Subtle ambient dark gaming radial lights */}
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(245,158,11,0.12),transparent_48%),radial-gradient(ellipse_at_bottom_right,rgba(14,165,233,0.11),transparent_52%)]"
            />

            <div className="relative w-full max-w-xl flex flex-col items-start my-auto animate-hero-in rounded-2xl sm:rounded-3xl bg-[#0F1727]/80 md:bg-transparent backdrop-blur-md md:backdrop-blur-none border border-slate-700/60 md:border-transparent p-5 sm:p-7 md:p-0 shadow-[0_24px_60px_rgba(0,0,0,0.65)] md:shadow-none">
              <Logo />

              <p className="mt-4 sm:mt-5 text-sm sm:text-base md:text-lg text-slate-300 leading-relaxed max-w-lg">
                Push numbered crates into their matching target zones around
                pillars, timed pneumatic gates, and patrolling guard drones.
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-slate-400">
                <span>
                  High Score{' '}
                  <strong className="font-mono text-amber-400 tabular-nums">
                    {progress.highScore.toLocaleString()}
                  </strong>
                </span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span>{getTotalLevels()} Handcrafted Levels</span>
                {savedSession && (
                  <>
                    <span aria-hidden="true" className="text-slate-600">
                      ·
                    </span>
                    <span className="text-emerald-300 font-medium tabular-nums">
                      Saved: Lv.{savedSession.levelId} ({savedSession.moves}{' '}
                      moves · {formatDuration(savedSession.elapsedSeconds)})
                    </span>
                  </>
                )}
              </div>

              <div className="mt-6 w-full flex flex-wrap items-center gap-2.5 sm:gap-3">
                {savedSession && (
                  <button
                    type="button"
                    onClick={handleResumeSavedSession}
                    className="h-12 px-5 sm:px-6 inline-flex items-center justify-center gap-2.5 rounded-xl text-sm sm:text-base font-bold bg-gradient-to-b from-emerald-400 to-emerald-500 text-slate-950 hover:from-emerald-300 hover:to-emerald-400 transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer shadow-[0_10px_28px_-6px_rgba(16,185,129,0.45),inset_0_1px_0_rgba(255,255,255,0.4)] focus-visible:outline-2 focus-visible:outline-white"
                  >
                    <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-slate-950" />
                    <span>Continue Level {savedSession.levelId}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => startLevel(1)}
                  className={
                    savedSession
                      ? 'h-12 px-5 inline-flex items-center justify-center gap-2 rounded-xl text-sm font-bold bg-gradient-to-b from-amber-400 to-amber-500 text-slate-950 hover:from-amber-300 hover:to-amber-400 transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer shadow-[0_10px_28px_-6px_rgba(245,158,11,0.4),inset_0_1px_0_rgba(255,255,255,0.4)] focus-visible:outline-2 focus-visible:outline-white'
                      : 'h-12 px-6 inline-flex items-center justify-center gap-2.5 rounded-xl text-base font-bold bg-gradient-to-b from-amber-400 to-amber-500 text-slate-950 hover:from-amber-300 hover:to-amber-400 transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer shadow-[0_10px_28px_-6px_rgba(245,158,11,0.45),inset_0_1px_0_rgba(255,255,255,0.4)] focus-visible:outline-2 focus-visible:outline-white'
                  }
                >
                  <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-slate-950" />
                  <span>{savedSession ? 'New Game' : 'Start Game'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenLevelSelect}
                  className="h-12 px-4 sm:px-5 inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold bg-slate-800/95 text-slate-100 border border-slate-600/80 hover:bg-slate-700/95 hover:border-slate-500 transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer shadow-[0_6px_18px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] focus-visible:outline-2 focus-visible:outline-amber-400"
                >
                  <Grid2X2 className="w-4 h-4 text-sky-400" />
                  <span>Select Level</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundFX.playClick();
                    setShowAchievements(true);
                  }}
                  aria-label="Achievement Badges"
                  className="h-12 px-4 inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold bg-slate-800/95 text-slate-100 border border-slate-600/80 hover:bg-slate-700/95 hover:border-amber-400/60 transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer shadow-[0_6px_18px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] focus-visible:outline-2 focus-visible:outline-amber-400"
                >
                  <Award className="w-4 h-4 text-amber-400" />
                  <span>Badges</span>
                </button>

                <AudioControlsCluster
                  size="title"
                  soundEnabled={progress.soundEnabled}
                  sfxEnabled={progress.sfxEnabled ?? true}
                  musicEnabled={progress.musicEnabled ?? true}
                  soundVolume={progress.soundVolume ?? 0.75}
                  onToggleSound={handleToggleSound}
                  onToggleMusic={handleToggleMusic}
                  onToggleSfx={handleToggleSfx}
                  onChangeVolume={handleChangeVolume}
                />
              </div>

              <PlayerStatsSection
                progress={progress}
                onResetProgress={() => {
                  soundFX.playClick();
                  setShowResetConfirm(true);
                }}
                onOpenAchievements={() => {
                  soundFX.playClick();
                  setShowAchievements(true);
                }}
                className="w-full mt-5 sm:mt-6"
              />

              <p className="mt-4 text-xs sm:text-sm text-slate-400 font-medium">
                WASD / Arrows Move · H Hint · Z Undo · R Restart · Esc Pause
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Subtle Bottom Contextual Hint & Control Strip during Active Play */}
      {screen === 'PLAYING' && (
        <div className="shrink-0 bg-[#131C2B]/95 border-t border-slate-800/90 px-3 sm:px-6 py-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {hud.selectedCrateId !== null && (
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs sm:text-sm font-bold text-amber-300 tabular-nums whitespace-nowrap">
                  Box {hud.selectedCrateId} Selected
                </span>
                <button
                  type="button"
                  onClick={handleDeselect}
                  className="h-7 px-2.5 inline-flex items-center gap-1 rounded-md text-xs font-semibold bg-slate-800 text-slate-200 border border-slate-600/80 hover:bg-slate-700 hover:text-white transition-all duration-150 active:scale-95 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Deselect</span>
                </button>
              </div>
            )}
            <p
              role={hud.statusMessage ? 'status' : undefined}
              aria-live={hud.statusMessage ? 'polite' : undefined}
              className={`text-xs sm:text-sm truncate ${
                hud.statusMessage
                  ? 'text-amber-200 font-medium'
                  : 'text-slate-300'
              }`}
            >
              {currentHint}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {hud.levelId === 1 && (
              <button
                type="button"
                onClick={() => {
                  soundFX.playClick();
                  setShowTutorial((prev) => !prev);
                }}
                className={`h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md text-xs font-semibold border transition-all duration-150 cursor-pointer whitespace-nowrap ${
                  showTutorial
                    ? 'bg-sky-500/20 text-sky-200 border-sky-400/60 hover:bg-sky-500/30'
                    : 'bg-slate-800 text-slate-200 border-slate-600/80 hover:bg-slate-700 hover:text-white'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 text-sky-400" />
                <span>{showTutorial ? 'Hide Guide' : 'Tutorial'}</span>
              </button>
            )}
            <p className="hidden lg:block text-xs text-slate-400 whitespace-nowrap shrink-0">
              WASD / Arrows / Click Box · H Hint · Z Undo · R Restart · Esc Pause
            </p>
          </div>
        </div>
      )}

      {/* Mobile & Tablet Touch Controls */}
      {screen === 'PLAYING' && <TouchControls onMove={handleMove} />}

      {/* Level Transition Curtain */}
      {levelTransition && (
        <LevelTransitionOverlay transition={levelTransition} />
      )}

      {/* Modals */}
      {screen === 'LEVEL_SELECT' && (
        <LevelSelectModal
          progress={progress}
          onSelectLevel={startLevel}
          onSelectGeneratedLevel={startGeneratedLevel}
          onResetProgress={() => {
            soundFX.playClick();
            setShowResetConfirm(true);
          }}
          onOpenAchievements={() => {
            soundFX.playClick();
            setShowAchievements(true);
          }}
          onBack={handleBackFromLevelSelect}
        />
      )}

      {screen === 'PAUSED' && (
        <PauseModal
          hud={hud}
          soundEnabled={progress.soundEnabled}
          sfxEnabled={progress.sfxEnabled ?? true}
          musicEnabled={progress.musicEnabled ?? true}
          soundVolume={progress.soundVolume ?? 0.75}
          onResume={handleResume}
          onRestart={handleRequestRestart}
          onLevelSelect={handleOpenLevelSelect}
          onTitle={handleReturnToTitle}
          onToggleSound={handleToggleSound}
          onToggleMusic={handleToggleMusic}
          onToggleSfx={handleToggleSfx}
          onChangeVolume={handleChangeVolume}
        />
      )}

      {screen === 'VICTORY' && victorySummary && (
        <VictoryModal
          summary={victorySummary}
          progress={progress}
          onNextLevel={() => {
            const nextId = getNextLevelId(victorySummary.levelId);
            if (nextId !== null) startLevel(nextId);
          }}
          onReplay={handleRestartImmediate}
          onLevelSelect={handleOpenLevelSelect}
          onTitle={handleReturnToTitle}
          onOpenAchievements={() => {
            soundFX.playClick();
            setShowAchievements(true);
          }}
        />
      )}

      {screen === 'GAME_OVER' && (
        <GameOverModal
          reason={gameOverReason}
          hud={hud}
          onRetry={handleRestartImmediate}
          onLevelSelect={handleOpenLevelSelect}
          onTitle={handleReturnToTitle}
        />
      )}

      {showAchievements && (
        <AchievementsModal
          progress={progress}
          onClose={() => {
            soundFX.playClick();
            setShowAchievements(false);
          }}
        />
      )}

      {showRestartConfirm && (
        <RestartConfirmModal
          levelId={hud.levelId}
          levelTitle={hud.levelTitle}
          moves={hud.moves}
          elapsedSeconds={hud.elapsedSeconds}
          onConfirm={handleRestartImmediate}
          onCancel={handleCancelRestart}
        />
      )}

      {showResetConfirm && (
        <ResetProgressModal
          onConfirm={handleConfirmResetProgress}
          onCancel={() => {
            soundFX.playClick();
            setShowResetConfirm(false);
          }}
        />
      )}
    </div>
  );
}
