import { createGeneratedLevel, LEVELS } from './levels';
import {
  createRemixedLevel,
  createSeededRng,
  generateNumberedPairsForPositions,
  generateUniqueBoxNumbers,
  isValidBoxNumber,
  validatePuzzleNumbers,
} from './numberGenerator';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function assertThrows(fn: () => void, message: string): void {
  let threw = false;
  try {
    fn();
  } catch {
    threw = true;
  }
  assert(threw, `Expected function to throw: ${message}`);
}

export function runNumberGeneratorTests(): { passed: number } {
  let passed = 0;

  // 1. Seeded RNG determinism
  const rngA = createSeededRng(12345);
  const rngB = createSeededRng(12345);
  const seqA = generateUniqueBoxNumbers(5, { min: 1, max: 20, rng: rngA });
  const seqB = generateUniqueBoxNumbers(5, { min: 1, max: 20, rng: rngB });
  assert(
    JSON.stringify(seqA) === JSON.stringify(seqB),
    'Same seed must produce identical number sequences'
  );
  passed++;

  // 2. Uniqueness and bounds across 200 iterations
  for (let i = 0; i < 200; i++) {
    const rng = createSeededRng(i + 1);
    const nums = generateUniqueBoxNumbers(4, { min: 1, max: 9, rng });
    assert(nums.length === 4, 'Expected 4 numbers');
    assert(new Set(nums).size === 4, 'Generated numbers must have no duplicates');
    assert(
      nums.every((n) => isValidBoxNumber(n) && n >= 1 && n <= 9),
      'All numbers must be valid integers in [1, 9]'
    );
  }
  passed++;

  // 3. Invalid inputs fail loudly
  assertThrows(
    () => generateUniqueBoxNumbers(0),
    'Count 0 must throw'
  );
  assertThrows(
    () => generateUniqueBoxNumbers(-2),
    'Negative count must throw'
  );
  assertThrows(
    () => generateUniqueBoxNumbers(1.5),
    'Non-integer count must throw'
  );
  assertThrows(
    () => generateUniqueBoxNumbers(5, { min: 1, max: 4 }),
    'Count exceeding pool size must throw'
  );
  assertThrows(
    () => generateUniqueBoxNumbers(2, { min: 0, max: 5 }),
    'Min below 1 must throw'
  );
  assertThrows(
    () => generateUniqueBoxNumbers(2, { min: 5, max: 3 }),
    'min > max must throw'
  );
  passed++;

  // 4. Rule validation catches duplicates, invalid IDs, and mismatches
  const validRes = validatePuzzleNumbers(
    [
      { id: 1, x: 1, y: 1 },
      { id: 2, x: 2, y: 1 },
    ],
    [
      { id: 2, x: 4, y: 4 },
      { id: 1, x: 5, y: 4 },
    ]
  );
  assert(validRes.valid, 'Valid 1-to-1 pair should pass');

  const dupCrateRes = validatePuzzleNumbers(
    [
      { id: 3, x: 1, y: 1 },
      { id: 3, x: 2, y: 1 },
    ],
    [
      { id: 3, x: 4, y: 4 },
      { id: 4, x: 5, y: 4 },
    ]
  );
  assert(!dupCrateRes.valid, 'Duplicate crate numbers must be rejected');

  const zeroIdRes = validatePuzzleNumbers(
    [{ id: 0, x: 1, y: 1 }],
    [{ id: 0, x: 2, y: 2 }]
  );
  assert(!zeroIdRes.valid, 'Zero box number must be rejected');

  const mismatchRes = validatePuzzleNumbers(
    [
      { id: 1, x: 1, y: 1 },
      { id: 2, x: 2, y: 1 },
    ],
    [
      { id: 1, x: 4, y: 4 },
      { id: 3, x: 5, y: 4 },
    ]
  );
  assert(!mismatchRes.valid, 'Mismatched crate/target sets must be rejected');
  passed++;

  // 5. Pair generator avoids pre-solved crates when positions overlap
  const overlapPositions = [
    { x: 2, y: 2 },
    { x: 4, y: 4 },
    { x: 6, y: 6 },
  ];
  for (let s = 1; s <= 50; s++) {
    const pairs = generateNumberedPairsForPositions(
      overlapPositions,
      overlapPositions,
      { min: 1, max: 9, rng: createSeededRng(s * 97) }
    );
    const check = validatePuzzleNumbers(pairs.crates, pairs.targets);
    assert(check.valid, 'Generated pairs must pass puzzle validation');
    const preSolved = pairs.crates.some((c) =>
      pairs.targets.some((t) => t.x === c.x && t.y === c.y && t.id === c.id)
    );
    assert(!preSolved, 'Overlapping positions must not start pre-solved');
  }
  passed++;

  // 6. Built-in levels and remixed generated levels validate across 50 seeds
  for (const lvl of LEVELS) {
    const baseCheck = validatePuzzleNumbers(lvl.crates, lvl.targets);
    assert(baseCheck.valid, `Built-in Level ${lvl.id} must be valid`);

    for (let s = 1; s <= 25; s++) {
      const remixed = createGeneratedLevel(lvl.id, s * 31);
      const remixCheck = validatePuzzleNumbers(remixed.crates, remixed.targets);
      assert(
        remixCheck.valid,
        `Generated Level ${lvl.id} (seed ${s * 31}) must be valid`
      );
      assert(
        remixed.crates.length === lvl.crates.length,
        'Generated level must preserve crate count'
      );
    }

    // Explicit test of createRemixedLevel direct API
    const customRemix = createRemixedLevel(lvl, {
      min: 10,
      max: 25,
      rng: createSeededRng(777),
      sorted: true,
    });
    assert(
      validatePuzzleNumbers(customRemix.crates, customRemix.targets).valid,
      'Custom range remix must validate'
    );
  }
  passed++;

  return { passed };
}

// Allow direct execution via `npx tsx src/game/numberGenerator.test.ts`
const result = runNumberGeneratorTests();
console.log(`All ${result.passed} number generator test suites passed.`);
