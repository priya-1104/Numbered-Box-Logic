export interface CratePalette {
  face: string;
  highlight: string;
  trim: string;
  shadow: string;
  glow: string;
  text: string;
}

export const GAME_CONFIG = {
  storageKey: 'numbered_box_logic_progress_v1',
  maxDeltaSeconds: 0.05,
  maxUndoHistory: 250,
  stepCooldownSeconds: 0.075,
  pushCooldownSeconds: 0.09,
  bumpCooldownSeconds: 0.065,
  invulnerabilitySeconds: 1.4,
  gateWarningSeconds: 0.85,
  gateOpenWarningSeconds: 0.55,
  droneWarningLeadRatio: 0.38,
  victoryDelayMs: 280,
  visualLerpSpeed: 24,
  hazardLerpSpeed: 16,
  obstacleLerpSpeed: 18,
  maxTileSizePx: 82,
  scoring: {
    basePerLevel: 1000,
    perMatchedCrate: 250,
    perMoveSaved: 25,
    perSecondSaved: 12,
    perHeartRemaining: 150,
  },
  hintLimitsByDifficulty: {
    Beginner: 3,
    Intermediate: 3,
    Advanced: 2,
    Hard: 1,
    Expert: 1,
  },
} as const;

export const CRATE_PALETTES: Record<number, CratePalette> = {
  1: {
    face: '#F59E0B',
    highlight: '#FCD34D',
    trim: '#D97706',
    shadow: '#92400E',
    glow: 'rgba(245, 158, 11, 0.35)',
    text: '#FFFBEB',
  },
  2: {
    face: '#0EA5E9',
    highlight: '#7DD3FC',
    trim: '#0284C7',
    shadow: '#075985',
    glow: 'rgba(14, 165, 233, 0.35)',
    text: '#F0F9FF',
  },
  3: {
    face: '#F43F5E',
    highlight: '#FDA4AF',
    trim: '#E11D48',
    shadow: '#9F1239',
    glow: 'rgba(244, 63, 94, 0.35)',
    text: '#FFF1F2',
  },
  4: {
    face: '#8B5CF6',
    highlight: '#C4B5FD',
    trim: '#7C3AED',
    shadow: '#5B21B6',
    glow: 'rgba(139, 92, 246, 0.35)',
    text: '#F5F3FF',
  },
  5: {
    face: '#14B8A6',
    highlight: '#5EEAD4',
    trim: '#0D9488',
    shadow: '#115E59',
    glow: 'rgba(20, 184, 166, 0.35)',
    text: '#F0FDFA',
  },
  6: {
    face: '#EC4899',
    highlight: '#F9A8D4',
    trim: '#DB2777',
    shadow: '#9D174D',
    glow: 'rgba(236, 72, 153, 0.35)',
    text: '#FDF2F8',
  },
};

export function getCratePalette(crateId: number): CratePalette {
  const paletteCount = Object.keys(CRATE_PALETTES).length;
  const wrappedId = ((crateId - 1) % paletteCount) + 1;
  return CRATE_PALETTES[crateId] ?? CRATE_PALETTES[wrappedId] ?? CRATE_PALETTES[1];
}
