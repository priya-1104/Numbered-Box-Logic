import { createRemixedLevel, createSeededRng } from './numberGenerator';
import { LevelConfig } from './types';

export const LEVELS: LevelConfig[] = [
  {
    id: 1,
    title: 'First Shift',
    subtitle: 'Level 1 · Beginner Challenge',
    difficulty: 'Beginner',
    description:
      'Learn how to route numbered crates around pillars into their matching floor pads. Crates can only be pushed, never pulled.',
    cols: 9,
    rows: 7,
    grid: [
      '#########',
      '#...O...#',
      '#.......#',
      '#..O.O..#',
      '#.......#',
      '#.......#',
      '#########',
    ],
    playerStart: { x: 1, y: 2 },
    crates: [
      { id: 1, x: 2, y: 2 },
      { id: 2, x: 2, y: 4 },
    ],
    targets: [
      { id: 1, x: 6, y: 4 },
      { id: 2, x: 6, y: 2 },
    ],
    hazards: [],
    gates: [],
    maxHearts: 3,
    parMoves: 34,
    parTimeSeconds: 45,
    tutorialHints: [
      'Step 1: Push Crate 1 right across the upper lane, then loop above it to push it down onto Pad 1.',
      'Tip: If Crate 1 passes Pad 2, keep going—only matching numbers lock in!',
      'Step 2: Route Crate 2 around the center pillars and up onto Pad 2. Use Undo (Z) anytime.',
    ],
  },
  {
    id: 2,
    title: 'Twin Circuit Hazard',
    subtitle: 'Level 2 · Advanced Challenge',
    difficulty: 'Advanced',
    description:
      'Navigate timed pneumatic gates and patrolling guard drones to lock all three numbered crates onto their matching targets simultaneously.',
    cols: 11,
    rows: 8,
    grid: [
      '###########',
      '#...#.....#',
      '#......O..#',
      '#...#.....#',
      '##.##.O...#',
      '#.........#',
      '#.........#',
      '###########',
    ],
    playerStart: { x: 1, y: 1 },
    crates: [
      { id: 1, x: 2, y: 2 },
      { id: 2, x: 2, y: 5 },
      { id: 3, x: 8, y: 5 },
    ],
    targets: [
      { id: 1, x: 5, y: 5 },
      { id: 2, x: 8, y: 6 },
      { id: 3, x: 9, y: 1 },
    ],
    hazards: [
      {
        id: 'drone-center',
        axis: 'x',
        start: { x: 5, y: 3 },
        end: { x: 8, y: 3 },
        stepInterval: 0.55,
        initialPhase: 0,
        detectRange: 3,
        alertSpeedMultiplier: 1.18,
      },
      {
        id: 'drone-east',
        axis: 'y',
        start: { x: 9, y: 2 },
        end: { x: 9, y: 6 },
        stepInterval: 0.65,
        initialPhase: 1,
        detectRange: 3,
        alertSpeedMultiplier: 1.18,
      },
    ],
    gates: [
      {
        id: 'gate-east',
        x: 4,
        y: 2,
        cycleDuration: 4.4,
        openDuration: 2.5,
        phaseOffset: 0,
        warningSeconds: 0.85,
      },
      {
        id: 'gate-south',
        x: 2,
        y: 4,
        cycleDuration: 4.4,
        openDuration: 2.5,
        phaseOffset: 2.2,
        warningSeconds: 0.85,
      },
    ],
    movingObstacles: [
      {
        id: 'sentinel-south',
        kind: 'SENTINEL',
        waypoints: [
          { x: 3, y: 6 },
          { x: 4, y: 6 },
          { x: 4, y: 5 },
          { x: 3, y: 5 },
        ],
        stepInterval: 1.05,
        warningDuration: 0.65,
        detectRange: 2,
        speedMultiplierOnAlert: 1.25,
        initialWaypointIndex: 0,
      },
    ],
    maxHearts: 3,
    parMoves: 58,
    parTimeSeconds: 95,
    tutorialHints: [
      'Watch floor reticles and glowing tracks—drones accelerate on sight and moving sentinels flash red before shifting.',
      'Timed pneumatic gates flash amber before closing and cyan before opening. Push Crate 2 out of the South lane first!',
      'Sentinels block crates and reroute around them—push Crate 3 north to Pad 3, then settle Crates 2 and 1.',
    ],
  },
  {
    id: 3,
    title: 'Expert Challenge',
    subtitle: 'Level 3 · Expert Challenge',
    difficulty: 'Hard',
    theme: 'expert',
    description:
      'Master a multi-lane vault with three patrolling guard drones, a timed bridge gate, and a strict north tunnel where crate order decides everything.',
    cols: 13,
    rows: 9,
    grid: [
      '#############',
      '#...O.......#',
      '#.#...#.#####',
      '#.....G.....#',
      '#.#.O...O.#.#',
      '#...........#',
      '#.#.#...#.#.#',
      '#.....O.....#',
      '#############',
    ],
    playerStart: { x: 1, y: 3 },
    crates: [
      { id: 1, x: 3, y: 3 },
      { id: 2, x: 3, y: 5 },
      { id: 3, x: 7, y: 5 },
    ],
    targets: [
      { id: 1, x: 11, y: 7 },
      { id: 2, x: 9, y: 1 },
      { id: 3, x: 11, y: 1 },
    ],
    hazards: [
      {
        id: 'drone-west-bridge',
        axis: 'y',
        start: { x: 5, y: 1 },
        end: { x: 5, y: 5 },
        stepInterval: 0.48,
        initialPhase: 0,
        detectRange: 4,
        alertSpeedMultiplier: 1.35,
      },
      {
        id: 'drone-east-vault',
        axis: 'x',
        start: { x: 8, y: 3 },
        end: { x: 11, y: 3 },
        stepInterval: 0.45,
        initialPhase: 1,
        detectRange: 4,
        alertSpeedMultiplier: 1.35,
      },
      {
        id: 'drone-south-lane',
        axis: 'x',
        start: { x: 7, y: 7 },
        end: { x: 10, y: 7 },
        stepInterval: 0.52,
        initialPhase: 0,
        detectRange: 4,
        alertSpeedMultiplier: 1.3,
      },
    ],
    gates: [
      {
        id: 'gate-vault-bridge',
        x: 6,
        y: 3,
        cycleDuration: 4.0,
        openDuration: 2.2,
        phaseOffset: 0,
        warningSeconds: 0.65,
      },
    ],
    movingObstacles: [
      {
        id: 'sentinel-northwest',
        kind: 'SENTINEL',
        waypoints: [
          { x: 1, y: 1 },
          { x: 2, y: 1 },
          { x: 3, y: 1 },
          { x: 3, y: 2 },
        ],
        stepInterval: 0.9,
        warningDuration: 0.55,
        detectRange: 3,
        speedMultiplierOnAlert: 1.35,
        initialWaypointIndex: 0,
      },
      {
        id: 'interceptor-east',
        kind: 'INTERCEPTOR',
        waypoints: [
          { x: 11, y: 4 },
          { x: 11, y: 5 },
          { x: 10, y: 5 },
          { x: 9, y: 5 },
          { x: 9, y: 4 },
        ],
        stepInterval: 0.82,
        warningDuration: 0.48,
        detectRange: 4,
        speedMultiplierOnAlert: 1.45,
        initialWaypointIndex: 0,
      },
    ],
    maxHearts: 3,
    parMoves: 115,
    parTimeSeconds: 160,
    tutorialHints: [
      'Plan the north tunnel order carefully: Crate 3 must reach Pad 3 before Crate 2 enters Pad 2.',
      'Expert gates cycle fast and Interceptor Sentinels track nearby movement—watch their red target reticle before dashing.',
      'Crates hold gates safely open and deflect patrolling drones—guide Crate 1 south into Pad 1 to win.',
    ],
  },
];

export function getLevelById(id: number): LevelConfig {
  return LEVELS.find((lvl) => lvl.id === id) ?? LEVELS[0];
}

export function getNextLevelId(currentId: number): number | null {
  const idx = LEVELS.findIndex((lvl) => lvl.id === currentId);
  if (idx === -1 || idx + 1 >= LEVELS.length) return null;
  return LEVELS[idx + 1].id;
}

export function hasNextLevel(currentId: number): boolean {
  return getNextLevelId(currentId) !== null;
}

export function getTotalLevels(): number {
  return LEVELS.length;
}

export function createGeneratedLevel(
  baseLevelId: number,
  seed?: number
): LevelConfig {
  const base = getLevelById(baseLevelId);
  const rng =
    seed !== undefined ? createSeededRng(seed) : Math.random;
  return createRemixedLevel(base, { min: 1, max: 9, rng, sorted: true });
}

