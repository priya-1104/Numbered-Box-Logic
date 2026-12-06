# Numbered Box Logic – Brain Challenge: Official Game Rules

This document defines the complete gameplay rules, action validation, move classification, and cross-level consistency guarantees enforced by the Numbered Box Logic engine (`src/game/rules.ts`, `src/game/grid.ts`, `src/game/numberGenerator.ts`, and `src/game/engine.ts`).

---

## 1. Core Objective
- Every level is a 2D top-down grid containing one player character, $N$ **numbered boxes (crates)**, and $N$ matching **numbered target zones (pads)**.
- A level is **completed** when **every numbered box rests simultaneously on its matching numbered target pad** (`crate.id === target.id` at the same `(x, y)` coordinates).
- All levels enforce the exact same movement, collision, selection, push, and victory rules.

---

## 2. Player Movement & Action Validation
Every player input is validated before state changes are applied (`validatePlayerAction` in `src/game/rules.ts`):

| Action | Allowed When | Validation Enforced |
| --- | --- | --- |
| **Move / Push** (`WASD`, Arrow Keys, D-Pad, Swipe, Auto-Path) | `PLAYING` (not paused) | Valid direction (`UP`, `DOWN`, `LEFT`, `RIGHT`) and destination passes `evaluateStep`. |
| **Select / Deselect Box** (Click / Tap on board) | `PLAYING` (not paused) | Enforces `validateCrateSelection`; walls, pillars, closed gates, unreachable tiles, and unpushable boxes are rejected. |
| **Deselect Box** (`Deselect` button, re-clicking box, or clicking walkable tile) | `PLAYING` with active selection | Clears `selectedCrateId`, plays click feedback, and emits `crate:deselected`. |
| **Hint** (`H`, HUD Hint button) | `PLAYING` with `hintsRemaining > 0` (or refreshing current active hint) | Highlights at most the single immediate next push or deadlock recovery tip without revealing the full solution. |
| **Undo** (`Z`, `Backspace`, HUD Undo) | `PLAYING` with `history.length > 0` | Restores exact prior player position, facing, crate coordinates, and move count. |
| **Pause / Resume** (`Esc`, `P`, Pause/Resume buttons) | `PAUSE` during active play; `RESUME` while paused | Freezes simulation timers, hazards, gates, and movement until resumed. |
| **Restart** (`R`, Restart button) | Any time during gameplay/end modals | Resets board, crates, hazards, gates, hearts, move counter, hints, and timer cleanly. |

---

## 3. Box-Pushing & Collision Rules
All directional movement and pushing follows strict Sokoban-style box logic via `evaluateStep`:
1. **Four-Way Grid Movement**: The player moves 1 tile at a time (`UP`, `DOWN`, `LEFT`, `RIGHT`). Diagonal movement is not allowed.
2. **Push Only (Never Pull)**: Walking into an adjacent numbered box pushes it **1 tile forward** in the player's movement direction, provided the tile behind the box is open. Boxes cannot be pulled.
3. **Single-Box Push Limit**: A player can push at most **one box at a time**. Pushing a box into another box is blocked (`CRATE_BLOCKED`).
4. **Impassable Static Geometry**: Neither the player nor any box can pass through board boundaries, perimeter/interior walls (`#`), or static pillars (`O`).
5. **Timed Pneumatic Gates (`G`)**:
   - When **open**, both the player and boxes may pass through.
   - When **closed**, the gate behaves as an impassable barrier for movement, pathfinding, and pushing.
   - **Safety Hold**: If a box rests directly on a gate tile, the gate is held open so the box cannot be crushed.
   - If a gate closes while the player stands on it, the player is nudged to a safe adjacent tile and loses `1` heart.

---

## 4. Box Selection & Deselection Rules
When interacting via pointer or touch (`validateCrateSelection` in `src/game/grid.ts`):
- **Valid Selection**: A numbered box can only be selected if there is **at least one reachable, unblocked push direction** where:
  1. The destination tile ahead of the box is clear (not `#`, `O`, closed `G`, or another box).
  2. The push stance tile behind the box is clear and reachable by the player via BFS shortest path (`findPlayerPath`).
- **Deselection**: Clicking/tapping the currently selected box, clicking the **Deselect** button, clicking a walkable floor tile, or pressing **Undo** clears the selection.
- **Invalid Selection Prevention**:
  - Selecting a box locked on its matching pad (`LOCKED_ON_TARGET`), trapped against walls (`CRATE_BLOCKED`), or cut off by closed gates/boxes (`NO_REACHABLE_PUSH`) is rejected with a red flash, blocked sound, and reason message.
  - Selecting walls (`#`), pillars (`O`), closed gates (`G`), or unreachable floor tiles is likewise rejected with clear feedback.

---

## 5. Correct vs. Incorrect Move Detection
Every directional step returns an explicit `MoveClassification` (`CORRECT`, `INCORRECT`, or `NEUTRAL`):

- **Correct Move (`CORRECT`)**:
  - Pushing box `N` onto its matching target pad `N`.
  - Triggers match chimes, burst particles, `"Pad N Locked!"` text, +250 live points, and `crate:matched`.
- **Incorrect Move (`INCORRECT`)**:
  1. **Blocked / Illegal Step (`BLOCKED`)**: Attempting to walk or push into a wall, pillar, closed gate, boundary, or another box. Rejected immediately without incrementing moves; flashes the blocked cell and emits `action:blocked`.
  2. **Wrong Target Placement (`crate:mismatched`)**: Pushing box `N` onto target pad `M` where `N !== M`. Does not lock or count toward victory; plays mismatch audio, shows `"Wrong Pad (N ≠ M)"` and a red `!` indicator on the box, requiring the player to push it off or press Undo (`Z`).
  3. **Corner Trap Deadlock (`crate:deadlocked`)**: Pushing a box onto a non-target tile where perpendicular static walls/pillars (`#` / `O`) permanently block both axes (`isCrateCornerDeadlocked`). Triggers a warning sound, `"Corner Trap! (Z)"` indicator, and guidance to Undo or Restart.
- **Neutral Move (`NEUTRAL`)**:
  - Moving across open floor or pushing a box onto an open non-deadlocked floor tile.

---

## 6. Patrol Hazards & Hearts
- **Patrol Guard Drones** follow deterministic linear tracks (`x` or `y` axis) and reverse direction when reaching track ends, walls, gates, or boxes.
- Pushing a box onto a drone's tile deflects the drone backward along its track.
- Touching a drone costs `1` heart (with brief post-hit invulnerability and knockback to the last safe tile). Losing all hearts (`0 / maxHearts`) triggers **Game Over**.
- Level 1 has `0` hazards; Level 2 introduces `2` drones and `2` timed gates; Level 3 – Expert Challenge introduces `3` drones, `1` timed gate, and an ordered north-tunnel layout.

---

## 7. Number Generation & Cross-Level Consistency
Every handcrafted level (`LEVELS` 1–3) and `"New Numbers"` remixed variant must pass `validateLevelRules` (`src/game/rules.ts`) and `validatePuzzleNumbers` (`src/game/numberGenerator.ts`):
- Box IDs and target IDs must all be positive integers with **no duplicates** (`1..N` bijection).
- Box counts and target counts must match (`crates.length === targets.length`).
- Player start, boxes, targets, gates, and hazard endpoints must sit on walkable non-wall/non-obstacle tiles with no overlapping initial positions.

---

## 8. Scoring, Stars & Progression
- **Live Score**: `matchedBoxes × 250`.
- **Victory Score**:
  $$\text{Score} = (1000 \times \text{levelId}) + (250 \times \text{boxes}) + \max(0, \text{parMoves} - \text{moves}) \times 25 + \max(0, \text{parTime} - \text{time}) \times 12 + (\text{heartsRemaining} \times 150)$$
- **Three-Star Rating (`computeStarRating`)**:
  - **3 Stars**: Completed at or under `parMoves`, at or under `parTimeSeconds`, and with at least `maxHearts - 1` hearts remaining.
  - **2 Stars**: Completed within `135%` of `parMoves` and `parTimeSeconds`.
  - **1 Star**: Any completed run exceeding 2-star thresholds.
- **Level Unlocking**:
  - Levels `1` and `2` are playable anytime.
  - Level `3 – Expert Challenge` unlocks automatically upon completing Level `2`, persists in `localStorage`, and awards the **Expert Champion Badge** upon completion.

---

## 9. Move Validation & State Consistency (`src/game/moveValidator.ts`)
Every directional step, path destination, and undo restoration goes through a transactional validator before modifying live state:
1. **Pre-Move Check**: Verifies gameplay is active and unpaused, and confirms `validateBoardStateConsistency` holds (player and boxes in bounds, on open tiles, with unique box IDs and zero overlaps).
2. **Rule Evaluation**: Delegates movement/push checks to `evaluateStep` and produces clear user-facing rejection feedback (`Wall!`, `Pillar!`, `Gate Closed!`, `2 Boxes!`, `Boundary!`).
3. **Post-Move Simulation & Rollback**: Simulates the resulting player, box, and gate-hold state before committing. The engine also verifies post-commit consistency and rolls back from the undo snapshot if any invariant fails.
4. **Undo & Knockback Safety**: `validateUndoSnapshot` prevents restoring a player onto a currently closed pneumatic gate, and hazard knockback checks `validateBoardStateConsistency` before relocating the player.

---

## 10. Hint System & Difficulty Limits (`src/game/hints.ts`)
- **Single-Move Guidance Only**: Pressing **Hint (`H`)** highlights only the **single immediate next push** (the target numbered box, where to stand beside it, and the push direction arrow), or points out a trapped box to **Undo (`Z`)** / **Restart (`R`)**. It never displays or auto-plays the remaining puzzle solution.
- **Difficulty-Based Hint Limits**:
  - **Beginner / Intermediate**: `3` hints per level attempt.
  - **Advanced**: `2` hints per level attempt.
  - **Hard / Expert**: `1` hint per level attempt.
- **No Double-Charge**: Re-pressing Hint before pushing a box refreshes the current on-board cue without spending an additional hint. Restarting a level restores the difficulty's full hint allowance.

---

## 11. Verifying Rules & Tests
Run the automated rule, move-validation, timer, hint, and number-generator verification suites from the project root:

```bash
npx tsx src/game/hints.test.ts
npx tsx src/game/timer.test.ts
npx tsx src/game/moveValidator.test.ts
npx tsx src/game/rules.test.ts
npx tsx src/game/numberGenerator.test.ts
```
