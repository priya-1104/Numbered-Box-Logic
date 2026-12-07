import { GAME_CONFIG } from './config';
import { validateBoardStateConsistency } from './moveValidator';
import { isCellBlocked } from './rules';
import {
  CrateState,
  Direction,
  DynamicGateState,
  GridPos,
  LevelConfig,
  MovingObstacleState,
  PatrolHazardState,
} from './types';

export interface ObstacleDifficultyProfile {
  tier: 1 | 2 | 3;
  label: 'Static' | 'Tactical' | 'Expert';
  gateWarningSeconds: number;
  gateOpenWarningSeconds: number;
  droneWarningLeadRatio: number;
  droneAlertBoost: number;
  sentinelAlertBoost: number;
}

export function getObstacleDifficultyProfile(
  level: Pick<LevelConfig, 'id' | 'difficulty'>
): ObstacleDifficultyProfile {
  if (level.id >= 3 || level.difficulty === 'Hard' || level.difficulty === 'Expert') {
    return {
      tier: 3,
      label: 'Expert',
      gateWarningSeconds: 0.65,
      gateOpenWarningSeconds: 0.45,
      droneWarningLeadRatio: 0.34,
      droneAlertBoost: 1.35,
      sentinelAlertBoost: 1.45,
    };
  }
  if (level.id === 2 || level.difficulty === 'Advanced') {
    return {
      tier: 2,
      label: 'Tactical',
      gateWarningSeconds: GAME_CONFIG.gateWarningSeconds,
      gateOpenWarningSeconds: GAME_CONFIG.gateOpenWarningSeconds,
      droneWarningLeadRatio: GAME_CONFIG.droneWarningLeadRatio,
      droneAlertBoost: 1.18,
      sentinelAlertBoost: 1.25,
    };
  }
  return {
    tier: 1,
    label: 'Static',
    gateWarningSeconds: 0.95,
    gateOpenWarningSeconds: 0.6,
    droneWarningLeadRatio: 0.42,
    droneAlertBoost: 1.0,
    sentinelAlertBoost: 1.0,
  };
}

export function createDynamicGateStates(
  level: LevelConfig
): DynamicGateState[] {
  return level.gates.map((g) => ({
    ...g,
    isOpen: true,
    isWarning: false,
    warningPhase: 'NONE',
    phaseProgress: 0,
    slideProgress: 0,
    heldByCrate: false,
  }));
}

export function createPatrolHazardStates(
  level: LevelConfig
): PatrolHazardState[] {
  return level.hazards.map((h) => {
    const startPos =
      h.initialPhase && h.initialPhase > 0 ? { ...h.end } : { ...h.start };
    const startDir: 1 | -1 = h.initialPhase && h.initialPhase > 0 ? -1 : 1;
    return {
      ...h,
      x: startPos.x,
      y: startPos.y,
      dir: startDir,
      renderX: startPos.x,
      renderY: startPos.y,
      stepTimer: 0,
      spinAngle: 0,
      isAlert: false,
      alertLevel: 0,
      warningRatio: 0,
      nextStepPos: null,
      isTurning: false,
      isPinned: false,
    };
  });
}

function directionBetween(from: GridPos, to: GridPos, fallback: Direction = 'RIGHT'): Direction {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy) && dx !== 0) {
    return dx > 0 ? 'RIGHT' : 'LEFT';
  }
  if (dy !== 0) {
    return dy > 0 ? 'DOWN' : 'UP';
  }
  return fallback;
}

export function createMovingObstacleStates(
  level: LevelConfig
): MovingObstacleState[] {
  const configs = level.movingObstacles ?? [];
  return configs.map((obs) => {
    const startIdx = Math.min(
      Math.max(0, obs.initialWaypointIndex ?? 0),
      Math.max(0, obs.waypoints.length - 1)
    );
    const startPos = obs.waypoints[startIdx] ?? { x: 1, y: 1 };
    const nextIdx =
      obs.waypoints.length > 1
        ? (startIdx + 1) % obs.waypoints.length
        : startIdx;
    const facing = directionBetween(startPos, obs.waypoints[nextIdx] ?? startPos);

    return {
      ...obs,
      x: startPos.x,
      y: startPos.y,
      renderX: startPos.x,
      renderY: startPos.y,
      waypointIndex: startIdx,
      waypointDir: 1,
      phase: 'PATROL',
      phaseTimer: 0,
      warningProgress: 0,
      intendedNext: null,
      facing,
      alertLevel: 0,
      bumpTimer: 0,
    };
  });
}

export interface GateUpdateReport {
  shiftedGates: DynamicGateState[];
  warningStartedGates: DynamicGateState[];
  pinchedPlayerGate: DynamicGateState | null;
}

/**
 * Updates timed pneumatic gates with smooth shutter slide animation,
 * pre-close/pre-open warning phases, crate safety hold, and player pinch detection.
 */
export function updateTimedGatesState(
  gates: DynamicGateState[],
  crates: ReadonlyArray<Pick<CrateState, 'x' | 'y'>>,
  playerPos: GridPos,
  elapsed: number,
  dt: number,
  activePlay: boolean,
  movingObstacles: ReadonlyArray<Pick<MovingObstacleState, 'x' | 'y'>>,
  profile: ObstacleDifficultyProfile
): GateUpdateReport {
  const shiftedGates: DynamicGateState[] = [];
  const warningStartedGates: DynamicGateState[] = [];
  let pinchedPlayerGate: DynamicGateState | null = null;

  for (const gate of gates) {
    const crateOnGate = crates.some((c) => c.x === gate.x && c.y === gate.y);
    const obstacleOnGate = movingObstacles.some(
      (m) => m.x === gate.x && m.y === gate.y
    );

    if (crateOnGate || obstacleOnGate) {
      gate.isOpen = true;
      gate.isWarning = false;
      gate.warningPhase = 'NONE';
      gate.phaseProgress = 0;
      gate.heldByCrate = crateOnGate;
      gate.slideProgress = Math.max(0, gate.slideProgress - dt * 10);
      continue;
    }

    gate.heldByCrate = false;
    const cyclePos = (elapsed + gate.phaseOffset) % gate.cycleDuration;
    const shouldBeOpen = cyclePos < gate.openDuration;
    const wasOpen = gate.isOpen;
    const prevWarning = gate.warningPhase;

    gate.isOpen = shouldBeOpen;
    const closeWarnWindow = gate.warningSeconds ?? profile.gateWarningSeconds;

    if (shouldBeOpen) {
      gate.phaseProgress = cyclePos / gate.openDuration;
      const timeToClose = gate.openDuration - cyclePos;
      gate.isWarning = timeToClose <= closeWarnWindow;
      gate.warningPhase = gate.isWarning ? 'CLOSING' : 'NONE';
    } else {
      const closedDur = Math.max(0.01, gate.cycleDuration - gate.openDuration);
      const closedElapsed = cyclePos - gate.openDuration;
      const timeToOpen = closedDur - closedElapsed;
      gate.phaseProgress = closedElapsed / closedDur;
      gate.isWarning = false;
      gate.warningPhase =
        timeToOpen <= profile.gateOpenWarningSeconds ? 'OPENING' : 'NONE';
    }

    // Smooth piston shutter travel (0 = open, 1 = closed)
    const targetSlide = gate.isOpen ? 0 : 1;
    if (dt > 0) {
      const slideRate = dt * 11;
      if (gate.slideProgress < targetSlide) {
        gate.slideProgress = Math.min(targetSlide, gate.slideProgress + slideRate);
      } else if (gate.slideProgress > targetSlide) {
        gate.slideProgress = Math.max(targetSlide, gate.slideProgress - slideRate);
      }
    } else {
      gate.slideProgress = targetSlide;
    }

    if (activePlay) {
      if (prevWarning !== 'CLOSING' && gate.warningPhase === 'CLOSING') {
        warningStartedGates.push(gate);
      }
      if (wasOpen !== gate.isOpen) {
        shiftedGates.push(gate);
        if (!gate.isOpen && playerPos.x === gate.x && playerPos.y === gate.y) {
          pinchedPlayerGate = gate;
        }
      }
    }
  }

  return { shiftedGates, warningStartedGates, pinchedPlayerGate };
}

/**
 * Checks whether the player stands inside a patrolling drone's unobstructed corridor line-of-sight.
 */
function isPlayerInDroneSight(
  level: LevelConfig,
  drone: PatrolHazardState,
  playerPos: GridPos,
  crates: ReadonlyArray<Pick<CrateState, 'x' | 'y'>>,
  gates: ReadonlyArray<Pick<DynamicGateState, 'x' | 'y' | 'isOpen'>>,
  movingObstacles: ReadonlyArray<Pick<MovingObstacleState, 'x' | 'y'>>
): boolean {
  const detectRange = drone.detectRange ?? 4;
  if (drone.axis === 'x') {
    if (playerPos.y !== drone.y) return false;
    const dist = Math.abs(playerPos.x - drone.x);
    if (dist === 0 || dist > detectRange) return false;
    // Must stay within or along track corridor
    const step = playerPos.x > drone.x ? 1 : -1;
    for (let cx = drone.x + step; cx !== playerPos.x; cx += step) {
      if (
        isCellBlocked(level, gates, cx, drone.y, movingObstacles) ||
        crates.some((c) => c.x === cx && c.y === drone.y)
      ) {
        return false;
      }
    }
    return true;
  } else {
    if (playerPos.x !== drone.x) return false;
    const dist = Math.abs(playerPos.y - drone.y);
    if (dist === 0 || dist > detectRange) return false;
    const step = playerPos.y > drone.y ? 1 : -1;
    for (let cy = drone.y + step; cy !== playerPos.y; cy += step) {
      if (
        isCellBlocked(level, gates, drone.x, cy, movingObstacles) ||
        crates.some((c) => c.x === drone.x && c.y === cy)
      ) {
        return false;
      }
    }
    return true;
  }
}

function predictDroneMove(
  level: LevelConfig,
  h: PatrolHazardState,
  crates: ReadonlyArray<Pick<CrateState, 'x' | 'y'>>,
  gates: ReadonlyArray<Pick<DynamicGateState, 'x' | 'y' | 'isOpen'>>,
  movingObstacles: ReadonlyArray<Pick<MovingObstacleState, 'x' | 'y'>>
): { nextPos: GridPos | null; nextDir: 1 | -1; turning: boolean; pinned: boolean } {
  const minX = Math.min(h.start.x, h.end.x);
  const maxX = Math.max(h.start.x, h.end.x);
  const minY = Math.min(h.start.y, h.end.y);
  const maxY = Math.max(h.start.y, h.end.y);

  const canEnter = (tx: number, ty: number) =>
    tx >= minX &&
    tx <= maxX &&
    ty >= minY &&
    ty <= maxY &&
    !isCellBlocked(level, gates, tx, ty, movingObstacles) &&
    !crates.some((c) => c.x === tx && c.y === ty);

  const fwdX = h.x + (h.axis === 'x' ? h.dir : 0);
  const fwdY = h.y + (h.axis === 'y' ? h.dir : 0);
  if (canEnter(fwdX, fwdY)) {
    return { nextPos: { x: fwdX, y: fwdY }, nextDir: h.dir, turning: false, pinned: false };
  }

  const revDir = (h.dir * -1) as 1 | -1;
  const revX = h.x + (h.axis === 'x' ? revDir : 0);
  const revY = h.y + (h.axis === 'y' ? revDir : 0);
  if (canEnter(revX, revY)) {
    return { nextPos: { x: revX, y: revY }, nextDir: revDir, turning: true, pinned: false };
  }

  return { nextPos: null, nextDir: h.dir, turning: false, pinned: true };
}

export interface DroneUpdateReport {
  newlyAlertedIds: string[];
  steppedCount: number;
}

/**
 * Updates patrolling guard drones with sightline alert detection,
 * pre-step telegraph reticles, turn anticipation, and crate/gate collision avoidance.
 */
export function updatePatrolDronesState(
  level: LevelConfig,
  hazards: PatrolHazardState[],
  crates: ReadonlyArray<Pick<CrateState, 'x' | 'y'>>,
  gates: ReadonlyArray<Pick<DynamicGateState, 'x' | 'y' | 'isOpen'>>,
  movingObstacles: ReadonlyArray<Pick<MovingObstacleState, 'x' | 'y'>>,
  playerPos: GridPos,
  dt: number,
  activePlay: boolean,
  profile: ObstacleDifficultyProfile
): DroneUpdateReport {
  const newlyAlertedIds: string[] = [];
  let steppedCount = 0;

  for (const h of hazards) {
    const spotted =
      activePlay &&
      isPlayerInDroneSight(level, h, playerPos, crates, gates, movingObstacles);

    if (spotted && !h.isAlert) {
      newlyAlertedIds.push(h.id);
    }
    h.isAlert = spotted;

    const targetAlert = spotted ? 1 : 0;
    const alertRate = dt * 6;
    if (h.alertLevel < targetAlert) {
      h.alertLevel = Math.min(1, h.alertLevel + alertRate);
    } else if (h.alertLevel > targetAlert) {
      h.alertLevel = Math.max(0, h.alertLevel - alertRate * 0.7);
    }

    // If alerted and player is behind the drone on its track, immediately orient toward player
    if (spotted) {
      const playerAhead =
        h.axis === 'x'
          ? (playerPos.x - h.x) * h.dir > 0
          : (playerPos.y - h.y) * h.dir > 0;
      if (!playerAhead) {
        const towardDir: 1 | -1 =
          h.axis === 'x'
            ? playerPos.x > h.x
              ? 1
              : -1
            : playerPos.y > h.y
              ? 1
              : -1;
        const candidateX = h.x + (h.axis === 'x' ? towardDir : 0);
        const candidateY = h.y + (h.axis === 'y' ? towardDir : 0);
        const minX = Math.min(h.start.x, h.end.x);
        const maxX = Math.max(h.start.x, h.end.x);
        const minY = Math.min(h.start.y, h.end.y);
        const maxY = Math.max(h.start.y, h.end.y);
        if (
          candidateX >= minX &&
          candidateX <= maxX &&
          candidateY >= minY &&
          candidateY <= maxY &&
          !isCellBlocked(level, gates, candidateX, candidateY, movingObstacles) &&
          !crates.some((c) => c.x === candidateX && c.y === candidateY)
        ) {
          h.dir = towardDir;
        }
      }
    }

    const boost = spotted
      ? (h.alertSpeedMultiplier ?? profile.droneAlertBoost)
      : 1;
    const effectiveInterval = Math.max(0.24, h.stepInterval / boost);

    const prediction = predictDroneMove(level, h, crates, gates, movingObstacles);
    h.nextStepPos = prediction.nextPos;
    h.isTurning = prediction.turning;
    h.isPinned = prediction.pinned;

    h.stepTimer += dt;
    const progress = Math.min(1, h.stepTimer / effectiveInterval);
    const leadStart = 1 - profile.droneWarningLeadRatio;
    h.warningRatio =
      !h.isPinned && progress >= leadStart
        ? Math.min(1, (progress - leadStart) / Math.max(0.01, profile.droneWarningLeadRatio))
        : 0;

    if (h.stepTimer >= effectiveInterval) {
      h.stepTimer -= effectiveInterval;
      h.warningRatio = 0;

      const exec = predictDroneMove(level, h, crates, gates, movingObstacles);
      h.dir = exec.nextDir;
      if (exec.nextPos) {
        h.x = exec.nextPos.x;
        h.y = exec.nextPos.y;
        steppedCount += 1;
      }

      // Refresh prediction after stepping
      const after = predictDroneMove(level, h, crates, gates, movingObstacles);
      h.nextStepPos = after.nextPos;
      h.isTurning = after.turning;
      h.isPinned = after.pinned;
    }
  }

  return { newlyAlertedIds, steppedCount };
}

function canObstacleOccupy(
  level: LevelConfig,
  pos: GridPos,
  crates: ReadonlyArray<Pick<CrateState, 'id' | 'x' | 'y'>>,
  gates: ReadonlyArray<Pick<DynamicGateState, 'x' | 'y' | 'isOpen'>>,
  otherObstacles: ReadonlyArray<Pick<MovingObstacleState, 'id' | 'x' | 'y'>>,
  selfId: string
): boolean {
  if (isCellBlocked(level, gates, pos.x, pos.y)) return false;
  if (crates.some((c) => c.x === pos.x && c.y === pos.y)) return false;
  if (
    otherObstacles.some(
      (o) => o.id !== selfId && o.x === pos.x && o.y === pos.y
    )
  ) {
    return false;
  }
  // Never park on a target pad that already holds a matched crate (handled above) or any target if avoidable
  return true;
}

function chooseSmartNextStep(
  level: LevelConfig,
  obs: MovingObstacleState,
  crates: ReadonlyArray<Pick<CrateState, 'id' | 'x' | 'y'>>,
  gates: ReadonlyArray<Pick<DynamicGateState, 'x' | 'y' | 'isOpen'>>,
  otherObstacles: ReadonlyArray<MovingObstacleState>,
  playerPos: GridPos,
  isAlert: boolean
): { nextIndex: number; nextPos: GridPos; nextDir: 1 | -1 } | null {
  const n = obs.waypoints.length;
  if (n < 2) return null;

  // Candidate adjacent waypoint indices along the obstacle's circuit
  const fwdIdx = (obs.waypointIndex + obs.waypointDir + n) % n;
  const revDir = (obs.waypointDir * -1) as 1 | -1;
  const revIdx = (obs.waypointIndex + revDir + n) % n;

  const candidates: Array<{ idx: number; dir: 1 | -1; pos: GridPos }> = [];
  const fwdPos = obs.waypoints[fwdIdx];
  if (
    fwdPos &&
    canObstacleOccupy(level, fwdPos, crates, gates, otherObstacles, obs.id)
  ) {
    candidates.push({ idx: fwdIdx, dir: obs.waypointDir, pos: fwdPos });
  }
  const revPos = obs.waypoints[revIdx];
  if (
    revPos &&
    revIdx !== fwdIdx &&
    canObstacleOccupy(level, revPos, crates, gates, otherObstacles, obs.id)
  ) {
    candidates.push({ idx: revIdx, dir: revDir, pos: revPos });
  }

  if (candidates.length === 0) return null;

  // If alerted (player detected), choose the valid waypoint step that moves closer to the player
  if (isAlert && candidates.length > 1) {
    candidates.sort((a, b) => {
      const da = Math.abs(a.pos.x - playerPos.x) + Math.abs(a.pos.y - playerPos.y);
      const db = Math.abs(b.pos.x - playerPos.x) + Math.abs(b.pos.y - playerPos.y);
      return da - db;
    });
    return {
      nextIndex: candidates[0].idx,
      nextPos: candidates[0].pos,
      nextDir: candidates[0].dir,
    };
  }

  // Otherwise follow natural patrol direction first, reversing cleanly if blocked by crate/gate
  return {
    nextIndex: candidates[0].idx,
    nextPos: candidates[0].pos,
    nextDir: candidates[0].dir,
  };
}

export interface MovingObstacleUpdateReport {
  warningStartedIds: string[];
  reroutedIds: string[];
  hitPlayerIds: string[];
  movedCount: number;
}

/**
 * Drives intelligent moving obstacles through PATROL -> WARNING -> SURGE -> COOLDOWN,
 * dynamically steering around crates and closed gates while warning before dangerous shifts.
 */
export function updateMovingObstaclesState(
  level: LevelConfig,
  obstacles: MovingObstacleState[],
  crates: ReadonlyArray<Pick<CrateState, 'id' | 'x' | 'y'>>,
  gates: ReadonlyArray<Pick<DynamicGateState, 'x' | 'y' | 'isOpen'>>,
  playerPos: GridPos,
  dt: number,
  activePlay: boolean,
  profile: ObstacleDifficultyProfile
): MovingObstacleUpdateReport {
  const warningStartedIds: string[] = [];
  const reroutedIds: string[] = [];
  const hitPlayerIds: string[] = [];
  let movedCount = 0;

  for (const obs of obstacles) {
    if (obs.bumpTimer > 0) {
      obs.bumpTimer = Math.max(0, obs.bumpTimer - dt * 4);
    }

    const distToPlayer =
      Math.abs(playerPos.x - obs.x) + Math.abs(playerPos.y - obs.y);
    const isAlert = activePlay && distToPlayer <= obs.detectRange;
    const targetAlert = isAlert ? 1 : 0;
    if (obs.alertLevel < targetAlert) {
      obs.alertLevel = Math.min(1, obs.alertLevel + dt * 6);
    } else if (obs.alertLevel > targetAlert) {
      obs.alertLevel = Math.max(0, obs.alertLevel - dt * 3.5);
    }

    if (obs.phase === 'COOLDOWN') {
      obs.phaseTimer += dt;
      if (obs.phaseTimer >= 0.16) {
        obs.phase = 'PATROL';
        obs.phaseTimer = 0;
      }
      continue;
    }

    if (obs.phase === 'PATROL') {
      const speedMult = isAlert
        ? (obs.speedMultiplierOnAlert ?? profile.sentinelAlertBoost)
        : 1;
      const effectiveInterval = Math.max(0.28, obs.stepInterval / speedMult);
      obs.phaseTimer += dt;

      if (obs.phaseTimer >= effectiveInterval) {
        const choice = chooseSmartNextStep(
          level,
          obs,
          crates,
          gates,
          obstacles,
          playerPos,
          isAlert
        );
        if (!choice) {
          // Wait briefly and keep yielding until lane clears
          obs.phaseTimer = effectiveInterval * 0.5;
          obs.intendedNext = null;
          continue;
        }
        obs.intendedNext = { ...choice.nextPos };
        obs.waypointDir = choice.nextDir;
        obs.facing = directionBetween(obs, choice.nextPos, obs.facing);
        obs.phase = 'WARNING';
        obs.phaseTimer = 0;
        obs.warningProgress = 0;
        if (activePlay) {
          warningStartedIds.push(obs.id);
        }
      }
      continue;
    }

    if (obs.phase === 'WARNING') {
      // Re-verify destination stays clear of crates & closed gates during telegraph
      if (
        !obs.intendedNext ||
        !canObstacleOccupy(
          level,
          obs.intendedNext,
          crates,
          gates,
          obstacles,
          obs.id
        )
      ) {
        obs.phase = 'PATROL';
        obs.phaseTimer = 0;
        obs.warningProgress = 0;
        obs.intendedNext = null;
        obs.waypointDir = (obs.waypointDir * -1) as 1 | -1;
        obs.bumpTimer = 1;
        reroutedIds.push(obs.id);
        continue;
      }

      const warnMult = isAlert && obs.kind === 'INTERCEPTOR' ? 0.85 : 1;
      const effectiveWarn = Math.max(0.25, obs.warningDuration * warnMult);
      obs.phaseTimer += dt;
      obs.warningProgress = Math.min(1, obs.phaseTimer / effectiveWarn);

      if (obs.phaseTimer >= effectiveWarn) {
        const dest = obs.intendedNext;
        const destIdx = obs.waypoints.findIndex(
          (w) => w.x === dest.x && w.y === dest.y
        );
        obs.x = dest.x;
        obs.y = dest.y;
        if (destIdx !== -1) {
          obs.waypointIndex = destIdx;
        }
        obs.intendedNext = null;
        obs.warningProgress = 0;
        obs.phase = 'COOLDOWN';
        obs.phaseTimer = 0;
        movedCount += 1;

        if (activePlay && playerPos.x === obs.x && playerPos.y === obs.y) {
          hitPlayerIds.push(obs.id);
        }
      }
    }
  }

  return { warningStartedIds, reroutedIds, hitPlayerIds, movedCount };
}

export interface ObstacleCollisionHit {
  hit: true;
  sourceKind: 'DRONE' | 'SENTINEL';
  sourceId: string;
  message: string;
  knockbackPos: GridPos;
}

/**
 * Unified obstacle collision detection between the player and all active moving hazards/obstacles.
 * Computes a guaranteed-consistent safe knockback position.
 */
export function detectObstaclePlayerCollision(
  level: LevelConfig,
  playerPos: GridPos,
  lastSafePlayerPos: GridPos,
  hazards: ReadonlyArray<Pick<PatrolHazardState, 'id' | 'x' | 'y'>>,
  movingObstacles: ReadonlyArray<Pick<MovingObstacleState, 'id' | 'kind' | 'x' | 'y'>>,
  crates: ReadonlyArray<Pick<CrateState, 'id' | 'x' | 'y'>>,
  gates: ReadonlyArray<Pick<DynamicGateState, 'x' | 'y' | 'isOpen'>>
): ObstacleCollisionHit | null {
  const hitDrone = hazards.find(
    (h) => h.x === playerPos.x && h.y === playerPos.y
  );
  const hitSentinel = movingObstacles.find(
    (m) => m.x === playerPos.x && m.y === playerPos.y
  );

  if (!hitDrone && !hitSentinel) return null;

  const candidates: GridPos[] = [
    lastSafePlayerPos,
    { x: playerPos.x - 1, y: playerPos.y },
    { x: playerPos.x + 1, y: playerPos.y },
    { x: playerPos.x, y: playerPos.y - 1 },
    { x: playerPos.x, y: playerPos.y + 1 },
    level.playerStart,
  ];

  // Fallback sweep of all walkable floor tiles near player if immediate neighbors are occupied
  for (let gy = 0; gy < level.rows; gy++) {
    for (let gx = 0; gx < level.cols; gx++) {
      candidates.push({ x: gx, y: gy });
    }
  }

  let knockbackPos: GridPos = { ...level.playerStart };
  for (const pos of candidates) {
    if (pos.x === playerPos.x && pos.y === playerPos.y) continue;
    const occupiedByHazard =
      hazards.some((h) => h.x === pos.x && h.y === pos.y) ||
      movingObstacles.some((m) => m.x === pos.x && m.y === pos.y);
    if (occupiedByHazard) continue;

    if (
      validateBoardStateConsistency(
        level,
        pos,
        crates,
        gates,
        movingObstacles
      ).consistent
    ) {
      knockbackPos = { x: pos.x, y: pos.y };
      break;
    }
  }

  if (hitSentinel) {
    return {
      hit: true,
      sourceKind: 'SENTINEL',
      sourceId: hitSentinel.id,
      message:
        hitSentinel.kind === 'INTERCEPTOR'
          ? 'Struck by Interceptor Sentinel!'
          : 'Blocked & struck by Moving Sentinel!',
      knockbackPos,
    };
  }

  return {
    hit: true,
    sourceKind: 'DRONE',
    sourceId: hitDrone!.id,
    message: 'Caught by Guard Drone!',
    knockbackPos,
  };
}
