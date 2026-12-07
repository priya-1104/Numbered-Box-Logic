import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Hand,
  Lightbulb,
  Target,
  X,
} from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface BeginnerTutorialProps {
  hud: HudSnapshot;
  onComplete: () => void;
  onDismiss: () => void;
}

interface TutorialStepSpec {
  id: number;
  title: string;
  body: string;
  goalLabel: string;
  icon: 'compass' | 'hand' | 'target' | 'lightbulb';
}

const TUTORIAL_STEPS: TutorialStepSpec[] = [
  {
    id: 0,
    title: 'Step 1 · Move CrateBuddy',
    body: 'Use WASD / Arrow keys, swipe, use the D-pad, or click any open floor tile to walk.',
    goalLabel: 'Make your first move',
    icon: 'compass',
  },
  {
    id: 1,
    title: 'Step 2 · Push or Select a Box',
    body: 'Walk into a numbered box to push it forward, or click/tap a box next to you to see valid push arrows.',
    goalLabel: 'Select or push a numbered box',
    icon: 'hand',
  },
  {
    id: 2,
    title: 'Step 3 · Match Box # to Pad #',
    body: 'Guide Box 1 onto Target Pad 1. Boxes only lock in when their number matches the pad.',
    goalLabel: 'Lock 1 crate onto its matching target',
    icon: 'target',
  },
  {
    id: 3,
    title: 'Step 4 · Clear the Level',
    body: 'Match the remaining crate to win! Stuck? Press H (or Hint) for your next push, or Z to Undo a move.',
    goalLabel: 'Match all boxes to finish Level 1',
    icon: 'lightbulb',
  },
];

function StepIcon({
  icon,
  done,
}: {
  icon: TutorialStepSpec['icon'];
  done: boolean;
}) {
  if (done) {
    return <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />;
  }
  switch (icon) {
    case 'compass':
      return <Compass className="w-4 h-4 text-sky-400 shrink-0" />;
    case 'hand':
      return <Hand className="w-4 h-4 text-amber-400 shrink-0" />;
    case 'target':
      return <Target className="w-4 h-4 text-emerald-400 shrink-0" />;
    case 'lightbulb':
      return <Lightbulb className="w-4 h-4 text-amber-300 shrink-0" />;
  }
}

export const BeginnerTutorial: React.FC<BeginnerTutorialProps> = ({
  hud,
  onComplete,
  onDismiss,
}) => {
  const [stepIndex, setStepIndex] = useState(0);

  // Auto-advance interactively as the player performs real beginner actions on Level 1
  useEffect(() => {
    setStepIndex((current) => {
      if (hud.matchedCount >= 1 && current < 3) {
        return 3;
      }
      if (
        (hud.selectedCrateId !== null || hud.moves >= 3 || hud.matchedCount >= 1) &&
        current < 2
      ) {
        return 2;
      }
      if (hud.moves >= 1 && current < 1) {
        return 1;
      }
      return current;
    });
  }, [hud.moves, hud.selectedCrateId, hud.matchedCount]);

  const active = TUTORIAL_STEPS[stepIndex] ?? TUTORIAL_STEPS[0];
  const isLastStep = stepIndex === TUTORIAL_STEPS.length - 1;
  const progressPct = ((stepIndex + 1) / TUTORIAL_STEPS.length) * 100;

  return (
    <div
      role="region"
      aria-label="Interactive Beginner Tutorial"
      className="pointer-events-none absolute inset-x-0 top-2 sm:top-3 z-20 flex justify-center sm:justify-end px-3 sm:px-5"
    >
      <div className="pointer-events-auto w-full max-w-sm rounded-2xl border border-sky-400/45 bg-[#121C2E]/94 backdrop-blur-md p-3.5 sm:p-4 shadow-[0_16px_40px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.06)] animate-modal-in">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <StepIcon icon={active.icon} done={false} />
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                Beginner Tutorial · {stepIndex + 1}/{TUTORIAL_STEPS.length}
              </div>
              <h3 className="font-display text-sm sm:text-base font-bold text-white leading-snug">
                {active.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            title="Skip Tutorial"
            aria-label="Skip Tutorial"
            className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-2 text-xs sm:text-[13px] text-slate-200 leading-relaxed">
          {active.body}
        </p>

        {/* Step Progress Bar */}
        <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-emerald-300 truncate">
            Goal: {active.goalLabel}
          </span>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onDismiss}
              className="h-7 px-2.5 rounded-lg text-[11px] font-semibold text-slate-300 bg-slate-800/90 border border-slate-700 hover:text-white hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={() => {
                if (isLastStep) {
                  onComplete();
                } else {
                  setStepIndex((prev) =>
                    Math.min(TUTORIAL_STEPS.length - 1, prev + 1)
                  );
                }
              }}
              className="h-7 px-2.5 inline-flex items-center gap-1 rounded-lg text-[11px] font-bold bg-gradient-to-b from-sky-400 to-sky-500 text-slate-950 hover:from-sky-300 hover:to-sky-400 transition-all cursor-pointer"
            >
              <span>{isLastStep ? 'Got It' : 'Next'}</span>
              {!isLastStep && <ArrowRight className="w-3 h-3" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
