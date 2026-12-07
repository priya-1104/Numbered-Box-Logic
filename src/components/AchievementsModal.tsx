import React from 'react';
import {
  Award,
  CheckCircle2,
  Crown,
  Flag,
  Gem,
  Lock,
  Shield,
  Star,
  Timer,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import {
  ACHIEVEMENTS,
  AchievementDefinition,
  AchievementRarity,
  getAchievementProgressSummary,
} from '../game/achievements';
import { PlayerProgress } from '../game/types';

export function AchievementBadgeIcon({
  icon,
  className = 'w-5 h-5',
}: {
  icon: AchievementDefinition['icon'];
  className?: string;
}) {
  switch (icon) {
    case 'flag':
      return <Flag className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'timer':
      return <Timer className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'star':
      return <Star className={className} />;
    case 'gem':
      return <Gem className={className} />;
    case 'crown':
      return <Crown className={className} />;
    case 'trophy':
      return <Trophy className={className} />;
  }
}

export function getRarityStyle(rarity: AchievementRarity, unlocked: boolean) {
  if (!unlocked) {
    return {
      card: 'bg-[#111927]/90 border-slate-800/90 opacity-75',
      iconWrap: 'bg-slate-800/80 border-slate-700/70 text-slate-500',
      rarityText: 'text-slate-500',
    };
  }
  switch (rarity) {
    case 'Legendary':
      return {
        card: 'bg-gradient-to-br from-amber-500/12 via-[#1D293E] to-[#172235] border-amber-400/60 shadow-[0_10px_28px_-10px_rgba(245,158,11,0.3)]',
        iconWrap: 'bg-amber-500/20 border-amber-400/50 text-amber-300',
        rarityText: 'text-amber-300',
      };
    case 'Epic':
      return {
        card: 'bg-gradient-to-br from-purple-500/12 via-[#1D293E] to-[#172235] border-purple-400/55 shadow-[0_10px_28px_-10px_rgba(168,85,247,0.28)]',
        iconWrap: 'bg-purple-500/20 border-purple-400/50 text-purple-300',
        rarityText: 'text-purple-300',
      };
    case 'Rare':
      return {
        card: 'bg-gradient-to-br from-sky-500/12 via-[#1D293E] to-[#172235] border-sky-400/50 shadow-[0_10px_28px_-10px_rgba(14,165,233,0.25)]',
        iconWrap: 'bg-sky-500/20 border-sky-400/45 text-sky-300',
        rarityText: 'text-sky-300',
      };
    case 'Common':
    default:
      return {
        card: 'bg-gradient-to-br from-emerald-500/10 via-[#1D293E] to-[#172235] border-emerald-400/45 shadow-[0_10px_24px_-10px_rgba(16,185,129,0.22)]',
        iconWrap: 'bg-emerald-500/20 border-emerald-400/45 text-emerald-300',
        rarityText: 'text-emerald-300',
      };
  }
}

interface AchievementsModalProps {
  progress: PlayerProgress;
  onClose: () => void;
}

export const AchievementsModal: React.FC<AchievementsModalProps> = ({
  progress,
  onClose,
}) => {
  const summary = getAchievementProgressSummary(progress);
  const pct = Math.round((summary.unlockedCount / summary.totalCount) * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="achievements-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090E18]/90 backdrop-blur-sm p-3.5 sm:p-6 overflow-y-auto animate-backdrop-in"
    >
      <div className="w-full max-w-3xl bg-[#151F31] border border-slate-700/85 rounded-2xl p-5 sm:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.05)] my-auto animate-modal-in">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-700/70">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-400/45 flex items-center justify-center shrink-0">
              <Award className="w-6 h-6 text-amber-400" />
            </div>
            <div>
              <h2
                id="achievements-modal-title"
                className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight"
              >
                Achievement Badges
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-0.5 tabular-nums">
                {summary.unlockedCount} of {summary.totalCount} unlocked ({pct}%)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Achievements"
            className="h-9 px-3 inline-flex items-center gap-1.5 rounded-lg text-sm font-medium bg-slate-800/95 text-slate-200 border border-slate-700 hover:bg-slate-700 hover:border-slate-500 active:scale-95 transition-all duration-150 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Close</span>
          </button>
        </div>

        {/* Completion Progress Bar */}
        <div className="mt-4">
          <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden border border-slate-700/70">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 via-sky-400 to-emerald-400 transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Badge Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-5">
          {ACHIEVEMENTS.map((badge) => {
            const record = progress.achievements?.[badge.id];
            const unlocked = Boolean(record);
            const styles = getRarityStyle(badge.rarity, unlocked);

            return (
              <div
                key={badge.id}
                className={`rounded-xl p-4 border transition-all duration-150 ${styles.card}`}
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${styles.iconWrap}`}
                  >
                    <AchievementBadgeIcon
                      icon={badge.icon}
                      className="w-5 h-5"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] font-bold uppercase tracking-wider ${styles.rarityText}`}
                      >
                        {badge.rarity}
                      </span>
                      {unlocked ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Unlocked</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                          <Lock className="w-3 h-3" />
                          <span>Locked</span>
                        </span>
                      )}
                    </div>

                    <h3 className="font-display text-base font-bold text-white mt-0.5">
                      {badge.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-300 leading-snug mt-1">
                      {badge.description}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
