import { GridPos, LevelConfig, TargetZone } from './types';

export const MIN_BOX_NUMBER = 1;
export const MAX_BOX_NUMBER = 99;

export type RngFn = () => number;

/**
 * Deterministic Mulberry32 PRNG for reliable, reproducible number generation and testing.
 */
export function createSeededRng(seed: number): RngFn {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function isValidBoxNumber(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_BOX_NUMBER &&
    value <= MAX_BOX_NUMBER
  );
}

export interface NumberValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validates that crates and targets follow all Numbered Box Logic numbering rules:
 * - Positive integer IDs in [1..99]
 * - No duplicate crate numbers
 * - No duplicate target numbers
 * - Exact 1-to-1 bijection between crate numbers and target numbers
 * - No duplicate crate coordinates or duplicate target coordinates
 */
export function validatePuzzleNumbers(
  crates: ReadonlyArray<{ id: number; x: number; y: number }>,
  targets: ReadonlyArray<TargetZone>
): NumberValidationResult {
  const errors: string[] = [];

  if (crates.length === 0) {
    errors.push('Puzzle must contain at least one numbered crate.');
  }
  if (targets.length === 0) {
    errors.push('Puzzle must contain at least one target zone.');
  }
  if (crates.length !== targets.length) {
    errors.push(
      `Crate count (${crates.length}) must match target count (${targets.length}).`
    );
  }

  const crateIds = new Set<number>();
  const cratePositions = new Set<string>();
  for (const crate of crates) {
    if (!isValidBoxNumber(crate.id)) {
      errors.push(`Invalid crate number: ${String(crate.id)}.`);
    } else if (crateIds.has(crate.id)) {
      errors.push(`Duplicate crate number detected: ${crate.id}.`);
    } else {
      crateIds.add(crate.id);
    }

    const posKey = `${crate.x},${crate.y}`;
    if (cratePositions.has(posKey)) {
      errors.push(`Overlapping crate position at (${crate.x}, ${crate.y}).`);
    } else {
      cratePositions.add(posKey);
    }
  }

  const targetIds = new Set<number>();
  const targetPositions = new Set<string>();
  for (const target of targets) {
    if (!isValidBoxNumber(target.id)) {
      errors.push(`Invalid target number: ${String(target.id)}.`);
    } else if (targetIds.has(target.id)) {
      errors.push(`Duplicate target number detected: ${target.id}.`);
    } else {
      targetIds.add(target.id);
    }

    const posKey = `${target.x},${target.y}`;
    if (targetPositions.has(posKey)) {
      errors.push(`Overlapping target position at (${target.x}, ${target.y}).`);
    } else {
      targetPositions.add(posKey);
    }
  }

  for (const cid of crateIds) {
    if (!targetIds.has(cid)) {
      errors.push(`Crate ${cid} has no matching target zone.`);
    }
  }
  for (const tid of targetIds) {
    if (!crateIds.has(tid)) {
      errors.push(`Target ${tid} has no matching crate.`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export interface GenerateNumbersOptions {
  min?: number;
  max?: number;
  rng?: RngFn;
  sorted?: boolean;
}

/**
 * Generates `count` unique, valid integer box numbers within [min, max].
 * Throws on invalid counts or insufficient range so violations fail loudly.
 */
export function generateUniqueBoxNumbers(
  count: number,
  options: GenerateNumbersOptions = {}
): number[] {
  const min = options.min ?? MIN_BOX_NUMBER;
  const max = options.max ?? 9;
  const rng = options.rng ?? Math.random;
  const sorted = options.sorted ?? false;

  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError(`Count must be a positive integer, received ${count}.`);
  }
  if (!isValidBoxNumber(min) || !isValidBoxNumber(max) || min > max) {
    throw new RangeError(
      `Invalid number bounds [${min}, ${max}]. Must be integers within [${MIN_BOX_NUMBER}, ${MAX_BOX_NUMBER}] with min <= max.`
    );
  }

  const poolSize = max - min + 1;
  if (count > poolSize) {
    throw new RangeError(
      `Cannot generate ${count} unique numbers from range [${min}, ${max}] (pool size ${poolSize}).`
    );
  }

  const pool: number[] = [];
  for (let n = min; n <= max; n++) {
    pool.push(n);
  }

  // Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  const selected = pool.slice(0, count);
  return sorted ? selected.sort((a, b) => a - b) : selected;
}

/**
 * Generates paired numbered crates and matching target zones for given board positions.
 * Guarantees unique valid numbers, exact 1-to-1 matching, and avoids pre-solved pairs
 * whenever a crate starts on top of a target position (for count >= 2).
 */
export function generateNumberedPairsForPositions(
  cratePositions: ReadonlyArray<GridPos>,
  targetPositions: ReadonlyArray<GridPos>,
  options: GenerateNumbersOptions = {}
): {
  crates: Array<{ id: number; x: number; y: number }>;
  targets: TargetZone[];
} {
  const count = cratePositions.length;
  if (count === 0 || count !== targetPositions.length) {
    throw new Error(
      `Crate positions (${cratePositions.length}) and target positions (${targetPositions.length}) must be non-empty and equal.`
    );
  }

  const rng = options.rng ?? Math.random;
  const numbers = generateUniqueBoxNumbers(count, {
    min: options.min ?? 1,
    max: options.max ?? Math.max(9, count),
    rng,
    sorted: options.sorted,
  });

  const crates = cratePositions.map((pos, idx) => ({
    id: numbers[idx],
    x: pos.x,
    y: pos.y,
  }));

  // Shuffle target numbers while avoiding placing matching ID directly under a starting crate
  const targetIds = [...numbers];
  for (let attempt = 0; attempt < 24; attempt++) {
    for (let i = targetIds.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = targetIds[i];
      targetIds[i] = targetIds[j];
      targetIds[j] = tmp;
    }

    const hasPreSolved =
      count >= 2 &&
      targetPositions.some((tp, idx) =>
        crates.some(
          (c) => c.x === tp.x && c.y === tp.y && c.id === targetIds[idx]
        )
      );
    if (!hasPreSolved) break;
  }

  const targets: TargetZone[] = targetPositions.map((pos, idx) => ({
    id: targetIds[idx],
    x: pos.x,
    y: pos.y,
  }));

  const validation = validatePuzzleNumbers(crates, targets);
  if (!validation.valid) {
    throw new Error(
      `Generated invalid puzzle numbers: ${validation.errors.join(' ')}`
    );
  }

  return { crates, targets };
}

/**
 * Creates a guaranteed-solvable level variant by assigning fresh, valid, duplicate-free
 * box numbers (1-to-1 bijection from base crate/target IDs) to a verified level layout.
 */
export function createRemixedLevel(
  baseLevel: LevelConfig,
  options: GenerateNumbersOptions = {}
): LevelConfig {
  const count = baseLevel.crates.length;
  const freshNumbers = generateUniqueBoxNumbers(count, {
    min: options.min ?? 1,
    max: options.max ?? 9,
    rng: options.rng ?? Math.random,
    sorted: options.sorted ?? true,
  });

  // Avoid trivial identity mapping when possible so remixed puzzles feel fresh
  const baseIds = baseLevel.crates.map((c) => c.id);
  const rng = options.rng ?? Math.random;
  if (
    count >= 2 &&
    freshNumbers.every((n, idx) => n === baseIds[idx]) &&
    (options.max ?? 9) >= count
  ) {
    // Rotate or swap so numbers visibly differ from default [1, 2, ...]
    const swapped = generateUniqueBoxNumbers(count, {
      min: options.min ?? 2,
      max: options.max ?? 9,
      rng,
      sorted: options.sorted ?? true,
    });
    freshNumbers.splice(0, count, ...swapped);
  }

  const idMap = new Map<number, number>();
  baseLevel.crates.forEach((crate, idx) => {
    idMap.set(crate.id, freshNumbers[idx]);
  });

  const crates = baseLevel.crates.map((c) => ({
    id: idMap.get(c.id) ?? c.id,
    x: c.x,
    y: c.y,
  }));

  const targets = baseLevel.targets.map((t) => ({
    id: idMap.get(t.id) ?? t.id,
    x: t.x,
    y: t.y,
  }));

  const validation = validatePuzzleNumbers(crates, targets);
  if (!validation.valid) {
    throw new Error(
      `Remixed level failed validation: ${validation.errors.join(' ')}`
    );
  }

  const numList = freshNumbers.join(', ');
  const firstNum = freshNumbers[0];
  const lastNum = freshNumbers[freshNumbers.length - 1];

  return {
    ...baseLevel,
    title: `${baseLevel.title} (Numbers: ${numList})`,
    crates,
    targets,
    tutorialHints: [
      `Generated unique box numbers: ${numList}. Match each crate to its identical target pad.`,
      `Push Crate ${firstNum} onto Pad ${firstNum} — mismatched pads will warn you and won't lock.`,
      `Complete all ${count} matching pads (${firstNum}–${lastNum}) simultaneously to clear the board!`,
    ],
  };
}
