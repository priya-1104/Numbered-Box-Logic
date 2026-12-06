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
      },
      {
        id: 'drone-east',
        axis: 'y',
        start: { x: 9, y: 2 },
        end: { x: 9, y: 6 },
        stepInterval: 0.65,
        initialPhase: 1,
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
      },
      {
        id: 'gate-south',
        x: 2,
        y: 4,
        cycleDuration: 4.4,
        openDuration: 2.5,
        phaseOffset: 2.2,
      },
    ],
    maxHearts: 3,
    parMoves: 58,
    parTimeSeconds: 95,
    tutorialHints: [
      'Watch the glowing floor tracks—guard drones bounce off crates and walls, but cost 1 Heart on contact.',
      'Timed pneumatic gates flash amber before closing. Clear Crate 2 out of the South lane first!',
      'Push Crate 3 north past the drone lane to Pad 3, then settle Crates 2 and 1 cleanly.',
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

