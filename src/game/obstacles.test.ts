import { getLevelById, LEVELS } from './levels';
import { validateAndPlanMove, validateBoardStateConsistency } from './moveValidator';
import {
  createDynamicGateStates,
  createMovingObstacleStates,
  createPatrolHazardStates,
  detectObstaclePlayerCollision,
  getObstacleDifficultyProfile,
  updateMovingObstaclesState,
  updatePatrolDronesState,
  updateTimedGatesState,
} from './obstacles';
import { evaluateStep, validateLevelRules } from './rules';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Obstacle test failed: ${message}`);
  }
}

// 1. Cross-level obstacle validation & progressive difficulty across Levels 1..3
{
  for (const lvl of LEVELS) {
    const report = validateLevelRules(lvl);
    assert(
      report.valid,
      `Level ${lvl.id} failed validateLevelRules: ${report.errors.join(', ')}`
    );
  }

  const lvl1 = getLevelById(1);
  const lvl2 = getLevelById(2);
  const lvl3 = getLevelById(3);

  const p1 = getObstacleDifficultyProfile(lvl1);
  const p2 = getObstacleDifficultyProfile(lvl2);
  const p3 = getObstacleDifficultyProfile(lvl3);

  assert(p1.tier === 1 && p1.label === 'Static', 'Level 1 profile should be Static tier 1');
  assert(p2.tier === 2 && p2.label === 'Tactical', 'Level 2 profile should be Tactical tier 2');
  assert(p3.tier === 3 && p3.label === 'Expert', 'Level 3 profile should be Expert tier 3');

  assert(
    lvl1.gates.length === 0 && lvl1.hazards.length === 0 && (lvl1.movingObstacles?.length ?? 0) === 0,
    'Level 1 should remain static-only'
  );
  assert(
    lvl2.gates.length === 2 && lvl2.hazards.length === 2 && (lvl2.movingObstacles?.length ?? 0) === 1,
    'Level 2 should have 2 gates, 2 drones, and 1 moving sentinel'
  );
  assert(
    lvl3.gates.length >= 1 && lvl3.hazards.length === 3 && (lvl3.movingObstacles?.length ?? 0) === 2,
    'Level 3 should have 3 drones and 2 moving obstacles'
  );
  assert(
    p3.droneAlertBoost > p2.droneAlertBoost &&
      p3.sentinelAlertBoost > p2.sentinelAlertBoost &&
      p3.gateWarningSeconds < p2.gateWarningSeconds,
    'Obstacle speed boost and gate reaction window must scale in difficulty from Level 2 to Level 3'
  );
}

// 2. Timed Pneumatic Gates: CLOSING / OPENING warnings, slide animation, crate hold, and pinch detection
{
  const lvl2 = getLevelById(2);
  const profile2 = getObstacleDifficultyProfile(lvl2);
  const gates = createDynamicGateStates(lvl2);
  const gateEast = gates.find((g) => g.id === 'gate-east')!;
  const noCrates: Array<{ x: number; y: number }> = [];

  // Just before openDuration (2.5s), warningSeconds = 0.85 -> 2.0s should emit CLOSING warning
  const warnReport = updateTimedGatesState(
    gates,
    noCrates,
    lvl2.playerStart,
    2.0,
    0.05,
    true,
    [],
    profile2
  );
  assert(
    gateEast.isOpen &&
      gateEast.isWarning &&
      gateEast.warningPhase === 'CLOSING' &&
      warnReport.warningStartedGates.some((g) => g.id === 'gate-east'),
    'Gate should trigger CLOSING warning before shutting'
  );

  // At elapsed = 2.6s (> openDuration 2.5s), gate closes; if player stands on it, pinch is detected
  const pinchReport = updateTimedGatesState(
    gates,
    noCrates,
    { x: gateEast.x, y: gateEast.y },
    2.6,
    0.05,
    true,
    [],
    profile2
  );
  assert(
    !gateEast.isOpen &&
      gateEast.slideProgress > 0 &&
      pinchReport.pinchedPlayerGate?.id === 'gate-east',
    'Gate closing onto player must flag pinchedPlayerGate and advance slideProgress'
  );

  // Near end of closed phase (cycleDuration 4.4s -> 4.1s), gate enters OPENING telegraph
  updateTimedGatesState(
    gates,
    noCrates,
    lvl2.playerStart,
    4.1,
    0.05,
    true,
    [],
    profile2
  );
  assert(
    !gateEast.isOpen && gateEast.warningPhase === 'OPENING',
    'Closed gate shortly before reopening should enter OPENING warning phase'
  );

  // Crate parked on gate forces safety hold open even during closed cycle window (2.9s)
  updateTimedGatesState(
    gates,
    [{ x: gateEast.x, y: gateEast.y }],
    lvl2.playerStart,
    2.9,
    0.1,
    true,
    [],
    profile2
  );
  assert(
    gateEast.isOpen && gateEast.heldByCrate && gateEast.warningPhase === 'NONE',
    'Crate on pneumatic gate must hold gate open safely'
  );
}

// 3. Patrol Guard Drones: corridor sightline alert, orientation, warningRatio, and crate blocking
{
  const lvl2 = getLevelById(2);
  const profile2 = getObstacleDifficultyProfile(lvl2);
  const gates = createDynamicGateStates(lvl2);
  const hazards = createPatrolHazardStates(lvl2);
  const centerDrone = hazards.find((h) => h.id === 'drone-center')!; // starts at (5,3), axis x, end (8,3), dir +1

  // Place player behind drone? Let's advance drone to (6,3) first, then spot player at (5,3)
  centerDrone.x = 6;
  centerDrone.y = 3;
  centerDrone.dir = 1;

  // Player stands at (5,3) in unobstructed sightline -> drone turns alert & orients toward player (-1)
  const alertReport = updatePatrolDronesState(
    lvl2,
    [centerDrone],
    [],
    gates,
    [],
    { x: 5, y: 3 },
    0.35,
    true,
    profile2
  );
  assert(
    centerDrone.isAlert &&
      alertReport.newlyAlertedIds.includes('drone-center') &&
      (centerDrone.dir as number) === -1 &&
      centerDrone.warningRatio > 0 &&
      centerDrone.nextStepPos?.x === 5 &&
      centerDrone.nextStepPos?.y === 3,
    'Guard drone should spot player on track, orient toward them, and telegraph nextStepPos'
  );

  // Crate blocking line-of-sight prevents alert
  centerDrone.x = 5;
  centerDrone.dir = 1;
  centerDrone.isAlert = false;
  updatePatrolDronesState(
    lvl2,
    [centerDrone],
    [{ x: 6, y: 3 }],
    gates,
    [],
    { x: 7, y: 3 },
    0.05,
    true,
    profile2
  );
  assert(
    !centerDrone.isAlert && centerDrone.isPinned,
    'Crate directly in front of drone at track boundary should block sight and mark drone pinned'
  );
}

// 4. Intelligent Moving Obstacles: PATROL -> WARNING -> step, alert pursuit, crate rerouting, and player hit
{
  const lvl2 = getLevelById(2);
  const profile2 = getObstacleDifficultyProfile(lvl2);
  const gates = createDynamicGateStates(lvl2);
  const sentinels = createMovingObstacleStates(lvl2);
  const sentinel = sentinels[0]; // (3,6)->(4,6)->(4,5)->(3,5)

  assert(sentinel.phase === 'PATROL', 'Sentinel should initialize in PATROL phase');

  // Step past stepInterval (1.05s) while player is far away -> transitions into WARNING
  const warnStart = updateMovingObstaclesState(
    lvl2,
    sentinels,
    lvl2.crates,
    gates,
    lvl2.playerStart,
    1.1,
    true,
    profile2
  );
  assert(
    sentinel.phase === 'WARNING' &&
      sentinel.intendedNext !== null &&
      warnStart.warningStartedIds.includes(sentinel.id),
    'Sentinel must lock intendedNext and enter WARNING before moving'
  );

  // If a crate moves onto intendedNext mid-WARNING, sentinel cancels & reroutes cleanly
  const blockedTile = sentinel.intendedNext!;
  const rerouteReport = updateMovingObstaclesState(
    lvl2,
    sentinels,
    [{ id: 1, x: blockedTile.x, y: blockedTile.y }],
    gates,
    lvl2.playerStart,
    0.1,
    true,
    profile2
  );
  assert(
    sentinel.phase === 'PATROL' &&
      sentinel.intendedNext === null &&
      sentinel.bumpTimer === 1 &&
      rerouteReport.reroutedIds.includes(sentinel.id),
    'Sentinel must cancel WARNING and reroute when a crate occupies intendedNext'
  );

  // Alert pursuit & stepping onto player tile
  const lvl3 = getLevelById(3);
  const profile3 = getObstacleDifficultyProfile(lvl3);
  const lvl3Gates = createDynamicGateStates(lvl3);
  const lvl3Obstacles = createMovingObstacleStates(lvl3);
  const interceptor = lvl3Obstacles.find((o) => o.kind === 'INTERCEPTOR')!;
  // Waypoints: [(11,4), (11,5), (10,5), (9,5), (9,4)] -> starts at (11,4)
  // Place player at (9,4) (adjacent backward along circuit, within detectRange 4)
  const playerAtPrevWaypoint = { x: 9, y: 4 };
  updateMovingObstaclesState(
    lvl3,
    [interceptor],
    lvl3.crates,
    lvl3Gates,
    playerAtPrevWaypoint,
    0.9,
    true,
    profile3
  );
  assert(
    interceptor.phase === 'WARNING' &&
      interceptor.intendedNext?.x === 9 &&
      interceptor.intendedNext?.y === 4,
    'Alerted Interceptor should choose adjacent waypoint closest to player'
  );

  // Finish warningDuration -> moves onto (9,4) and reports hitPlayerIds
  const hitReport = updateMovingObstaclesState(
    lvl3,
    [interceptor],
    lvl3.crates,
    lvl3Gates,
    playerAtPrevWaypoint,
    0.55,
    true,
    profile3
  );
  assert(
    interceptor.x === 9 &&
      interceptor.y === 4 &&
      interceptor.phase === 'COOLDOWN' &&
      hitReport.hitPlayerIds.includes(interceptor.id),
    'Completing WARNING should move obstacle, enter COOLDOWN, and detect player impact'
  );
}

// 5. Collision & Move Validation against Moving Obstacles + Unified Knockback
{
  const lvl2 = getLevelById(2);
  const gates = createDynamicGateStates(lvl2);
  const sentinels = createMovingObstacleStates(lvl2);
  const sentinel = sentinels[0]; // at (3,6)

  // Player step onto sentinel tile is blocked with MOVING_OBSTACLE / 'Sentinel!'
  const playerStep = evaluateStep(
    lvl2,
    { x: 2, y: 6 },
    lvl2.crates,
    gates,
    'RIGHT',
    sentinels
  );
  assert(
    playerStep.kind === 'BLOCKED' &&
      playerStep.reason === 'MOVING_OBSTACLE' &&
      playerStep.blockedBy === 'MOVING_OBSTACLE',
    'Player cannot walk onto a Moving Sentinel tile'
  );

  const planRejected = validateAndPlanMove({
    level: lvl2,
    playerPos: { x: 2, y: 6 },
    crates: lvl2.crates,
    gates,
    movingObstacles: sentinels,
    dir: 'RIGHT',
    isPlaying: true,
    isPaused: false,
  });
  assert(
    !planRejected.valid && planRejected.floatLabel === 'Sentinel!',
    'validateAndPlanMove must reject moving into sentinel with "Sentinel!" feedback'
  );

  // Pushing crate onto sentinel tile is also blocked
  const pushBlocked = evaluateStep(
    lvl2,
    { x: 1, y: 6 },
    [{ id: 2, x: 2, y: 6 }],
    gates,
    'RIGHT',
    sentinels
  );
  assert(
    pushBlocked.kind === 'BLOCKED' &&
      pushBlocked.reason === 'CRATE_BLOCKED' &&
      pushBlocked.blockedBy === 'MOVING_OBSTACLE',
    'Crate cannot be pushed onto a Moving Sentinel tile'
  );

  // Unified collision detection & safe knockback
  const hazards = createPatrolHazardStates(lvl2);
  const sentinelHit = detectObstaclePlayerCollision(
    lvl2,
    { x: sentinel.x, y: sentinel.y },
    { x: 2, y: 6 },
    hazards,
    sentinels,
    lvl2.crates,
    gates
  );
  assert(
    sentinelHit !== null &&
      sentinelHit.sourceKind === 'SENTINEL' &&
      validateBoardStateConsistency(
        lvl2,
        sentinelHit.knockbackPos,
        lvl2.crates,
        gates,
        sentinels
      ).consistent,
    'detectObstaclePlayerCollision must catch sentinel overlap and yield a consistent knockback tile'
  );

  const drone = hazards[0];
  const droneHit = detectObstaclePlayerCollision(
    lvl2,
    { x: drone.x, y: drone.y },
    { x: 5, y: 2 },
    hazards,
    sentinels,
    lvl2.crates,
    gates
  );
  assert(
    droneHit !== null &&
      droneHit.sourceKind === 'DRONE' &&
      validateBoardStateConsistency(
        lvl2,
        droneHit.knockbackPos,
        lvl2.crates,
        gates,
        sentinels
      ).consistent,
    'detectObstaclePlayerCollision must catch drone overlap and yield a consistent knockback tile'
  );
}

console.log('All advanced obstacle, gate, drone, and collision tests passed.');
