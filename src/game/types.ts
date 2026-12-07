import { TimerStatus } from './timer';

export type GameScreenState =
  | 'TITLE'
  | 'LEVEL_SELECT'
  | 'PLAYING'
  | 'PAUSED'
  | 'VICTORY'
  | 'GAME_OVER';

export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export type TileKind = 'FLOOR' | 'WALL' | 'OBSTACLE';

export interface GridPos {
  x: number;
  y: number;
}

export interface CrateState {
  id: number; // Number displayed on crate (1, 2, 3...)
  x: number;
  y: number;
  // Visual interpolation coordinates
  renderX: number;
  renderY: number;
  squash: number; // 0..1 animation factor on impact/match
  selectLift: number; // 0..1 smooth selection lift & bracket expansion
  wobble: number; // 0..1 damped horizontal shake on incorrect move/selection
  matchGlow: number; // 0..1 brief highlight flash on matching target lock
}

export interface TargetZone {
  id: number; // Matching crate number
  x: number;
  y: number;
}

export interface PatrolHazardConfig {
  id: string;
  axis: 'x' | 'y';
  start: GridPos;
  end: GridPos;
  stepInterval: number; // seconds per tile
  initialPhase?: number;
  detectRange?: number; // corridor sight distance to enter alert pursuit
  alertSpeedMultiplier?: number; // speed boost along track when player is spotted
}

export interface PatrolHazardState extends PatrolHazardConfig {
  x: number;
  y: number;
  dir: 1 | -1;
  renderX: number;
  renderY: number;
  stepTimer: number;
  spinAngle: number;
  isAlert: boolean;
  alertLevel: number; // 0..1 intensity
  warningRatio: number; // 0..1 pre-step telegraph progress
  nextStepPos: GridPos | null;
  isTurning: boolean;
  isPinned: boolean;
}

export interface DynamicGateConfig {
  id: string;
  x: number;
  y: number;
  cycleDuration: number; // total cycle in seconds
  openDuration: number; // seconds gate stays open
  phaseOffset: number; // seconds offset
  warningSeconds?: number; // optional custom closing warning window
}

export type GateWarningPhase = 'NONE' | 'CLOSING' | 'OPENING';

export interface DynamicGateState extends DynamicGateConfig {
  isOpen: boolean;
  isWarning: boolean; // closing soon telegraph
  warningPhase: GateWarningPhase;
  phaseProgress: number; // 0..1 within current open/closed state
  slideProgress: number; // 0 (open) .. 1 (closed) smooth piston animation
  heldByCrate: boolean;
}

export type MovingObstacleKind = 'SENTINEL' | 'INTERCEPTOR';
export type MovingObstaclePhase = 'PATROL' | 'WARNING' | 'COOLDOWN';

export interface MovingObstacleConfig {
  id: string;
  kind: MovingObstacleKind;
  waypoints: GridPos[];
  stepInterval: number; // base seconds between patrol steps
  warningDuration: number; // telegraph duration before executing a move
  detectRange: number; // manhattan range to spot player and accelerate/intercept
  speedMultiplierOnAlert?: number;
  initialWaypointIndex?: number;
}

export interface MovingObstacleState extends MovingObstacleConfig {
  x: number;
  y: number;
  renderX: number;
  renderY: number;
  waypointIndex: number;
  waypointDir: 1 | -1;
  phase: MovingObstaclePhase;
  phaseTimer: number;
  warningProgress: number; // 0..1 during WARNING
  intendedNext: GridPos | null;
  facing: Direction;
  alertLevel: number; // 0..1 visual glow intensity
  bumpTimer: number; // 0..1 brief shake when rerouted by crate
}

export interface LevelConfig {
  id: number;
  title: string;
  subtitle: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced' | 'Hard' | 'Expert';
  theme?: 'standard' | 'expert';
  description: string;
  cols: number;
  rows: number;
  grid: string[]; // '#' wall, 'O' obstacle, '.' floor
  playerStart: GridPos;
  crates: Array<{ id: number; x: number; y: number }>;
  targets: TargetZone[];
  hazards: PatrolHazardConfig[];
  gates: DynamicGateConfig[];
  movingObstacles?: MovingObstacleConfig[];
  maxHearts: number;
  parMoves: number;
  parTimeSeconds: number;
  tutorialHints: string[];
  mechanics?: string[];
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface InvalidSelectionFlash {
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

export interface TileRingEffect {
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
  maxRadiusScale: number;
}

export interface ActiveHint {
  kind: 'NEXT_PUSH' | 'RECOVERY';
  crateId: number;
  dir: Direction | null;
  standAt: GridPos | null;
  pushTo: GridPos | null;
  message: string;
  boardKey: string;
  life: number;
  maxLife: number;
}

export interface MoveSnapshot {
  player: GridPos;
  facing: Direction;
  crates: Array<{ id: number; x: number; y: number }>;
  moves: number;
}

export interface HudSnapshot {
  levelId: number;
  levelTitle: string;
  difficulty: LevelConfig['difficulty'];
  score: number;
  moves: number;
  elapsedSeconds: number;
  timerStatus: TimerStatus;
  matchedCount: number;
  totalCrates: number;
  hearts: number;
  maxHearts: number;
  hasHazards: boolean;
  canUndo: boolean;
  hintsRemaining: number;
  maxHints: number;
  hasActiveHint: boolean;
  selectedCrateId: number | null;
  statusMessage: string | null;
  tutorialStep: number;
}

export interface LevelRecord {
  completed: boolean;
  bestScore: number;
  bestMoves: number | null;
  bestTimeSeconds: number | null;
  bestStars?: number;
}

export interface SavedLevelSession {
  levelId: number;
  levelConfig: LevelConfig;
  player: { x: number; y: number; facing: Direction };
  crates: Array<{ id: number; x: number; y: number }>;
  moves: number;
  hearts: number;
  elapsedSeconds: number;
  hintsRemaining: number;
  history: MoveSnapshot[];
  savedAt: number;
}

export type AchievementId =
  | 'first_shift'
  | 'efficiency_expert'
  | 'speed_solver'
  | 'untouchable'
  | 'three_star_ace'
  | 'score_hunter'
  | 'expert_champion'
  | 'master_architect';

export interface AchievementUnlockRecord {
  unlockedAt: number;
  levelId?: number;
}

export interface ScoreBreakdown {
  levelCompletionPoints: number;
  matchedCratesPoints: number;
  fewerMovesBonus: number;
  movesSaved: number;
  timeBonus: number;
  secondsSaved: number;
  heartBonus: number;
  total: number;
}

export interface PlayerProgress {
  highScore: number;
  completedGames: number;
  totalScore: number;
  bestScore: number;
  soundEnabled: boolean;
  sfxEnabled?: boolean;
  musicEnabled?: boolean;
  soundVolume?: number;
  lastPlayedLevelId?: number;
  levels: Record<number, LevelRecord>;
  unlockedLevels?: Record<number, boolean>;
  achievements?: Partial<Record<AchievementId, AchievementUnlockRecord>>;
  activeSession?: SavedLevelSession | null;
  tutorialCompleted?: boolean;
}

export interface PlayerStatsSummary {
  completedGames: number;
  totalScore: number;
  bestScore: number;
  levelsCompleted: number;
  totalLevels: number;
}

export interface VictorySummary {
  levelId: number;
  levelTitle: string;
  difficulty: LevelConfig['difficulty'];
  score: number;
  scoreBreakdown?: ScoreBreakdown;
  moves: number;
  parMoves: number;
  elapsedSeconds: number;
  parTimeSeconds: number;
  heartsRemaining: number;
  maxHearts: number;
  stars: 1 | 2 | 3;
  isExpertLevel: boolean;
  expertChampionEarned: boolean;
  isNewBest: boolean;
  hasNextLevel: boolean;
  newlyUnlockedAchievements?: AchievementId[];
}
