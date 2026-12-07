import { getCratePalette } from './config';
import { computeBoardMetrics, PushOption } from './grid';
import {
  ActiveHint,
  CrateState,
  Direction,
  DynamicGateState,
  FloatingText,
  GridPos,
  InvalidSelectionFlash,
  LevelConfig,
  MovingObstacleState,
  Particle,
  PatrolHazardState,
  TargetZone,
  TileRingEffect,
} from './types';

export interface RenderFrameState {
  level: LevelConfig;
  player: {
    x: number;
    y: number;
    renderX: number;
    renderY: number;
    facing: Direction;
    squash: number;
    invulnTimer: number;
  };
  crates: CrateState[];
  targets: TargetZone[];
  hazards: PatrolHazardState[];
  gates: DynamicGateState[];
  movingObstacles?: MovingObstacleState[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  rings?: TileRingEffect[];
  shakeOffset: { x: number; y: number };
  time: number;
  isAmbientPreview?: boolean;
  hoveredCell?: GridPos | null;
  selectedCrateId?: number | null;
  pushOptions?: PushOption[];
  invalidFlash?: InvalidSelectionFlash | null;
  activeHint?: ActiveHint | null;
  victoryProgress?: number;
}


function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function renderGameFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderFrameState
): { originX: number; originY: number; tileSize: number } {
  const { level, time, shakeOffset } = state;
  const isExpert = level.theme === 'expert';

  // Clear full canvas with blueprint slate (darker obsidian for Expert Challenge)
  ctx.fillStyle = isExpert ? '#090E18' : '#121A26';
  ctx.fillRect(0, 0, width, height);

  // Subtle background blueprint grid
  ctx.strokeStyle = isExpert
    ? 'rgba(99, 102, 241, 0.065)'
    : 'rgba(148, 163, 184, 0.045)';
  ctx.lineWidth = 1;
  const bgStep = 36;
  ctx.beginPath();
  for (let x = (width % bgStep) / 2; x < width; x += bgStep) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = (height % bgStep) / 2; y < height; y += bgStep) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();

  // Compute responsive board dimensions via shared grid geometry module
  const { tileSize, boardW, boardH, originX, originY } = computeBoardMetrics(
    width,
    height,
    level.cols,
    level.rows,
    shakeOffset
  );

  // Outer board drop shadow & frame
  ctx.save();
  ctx.fillStyle = isExpert
    ? 'rgba(3, 6, 12, 0.78)'
    : 'rgba(6, 10, 18, 0.65)';
  roundRectPath(
    ctx,
    originX - 8,
    originY - 6,
    boardW + 16,
    boardH + 20,
    18
  );
  ctx.fill();

  ctx.fillStyle = isExpert ? '#121B2B' : '#1D293B';
  roundRectPath(
    ctx,
    originX - 6,
    originY - 6,
    boardW + 12,
    boardH + 12,
    16
  );
  ctx.fill();
  ctx.restore();

  // 1. Draw Floor Tiles
  for (let gy = 0; gy < level.rows; gy++) {
    const row = level.grid[gy];
    for (let gx = 0; gx < level.cols; gx++) {
      const ch = row[gx];
      const tx = originX + gx * tileSize;
      const ty = originY + gy * tileSize;

      if (ch !== '#') {
        const isEven = (gx + gy) % 2 === 0;
        ctx.fillStyle = isExpert
          ? isEven
            ? '#152032'
            : '#19263B'
          : isEven
            ? '#223146'
            : '#26374E';
        ctx.fillRect(tx, ty, tileSize, tileSize);

        // Subtle tile bevel line
        ctx.strokeStyle = isExpert
          ? 'rgba(148, 163, 184, 0.045)'
          : 'rgba(255, 255, 255, 0.035)';
        ctx.lineWidth = 1;
        ctx.strokeRect(tx + 0.5, ty + 0.5, tileSize - 1, tileSize - 1);

        // Tiny floor corner rivets
        ctx.fillStyle = isExpert
          ? 'rgba(148, 163, 184, 0.18)'
          : 'rgba(148, 163, 184, 0.14)';
        const rOff = Math.max(3, tileSize * 0.09);
        ctx.fillRect(tx + rOff, ty + rOff, 2, 2);
        ctx.fillRect(tx + tileSize - rOff - 2, ty + tileSize - rOff - 2, 2, 2);
      }
    }
  }

  // 2. Draw Patrol Hazard Tracks (painted on floor)
  for (const h of state.hazards) {
    const sx = originX + (h.start.x + 0.5) * tileSize;
    const sy = originY + (h.start.y + 0.5) * tileSize;
    const ex = originX + (h.end.x + 0.5) * tileSize;
    const ey = originY + (h.end.y + 0.5) * tileSize;

    ctx.save();
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.24)';
    ctx.lineWidth = Math.max(6, tileSize * 0.16);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(248, 113, 113, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.restore();
  }

  // 2b. Draw Intelligent Moving Obstacle Circuit Tracks
  if (state.movingObstacles) {
    for (const obs of state.movingObstacles) {
      if (obs.waypoints.length < 2) continue;
      ctx.save();
      ctx.strokeStyle =
        obs.kind === 'INTERCEPTOR'
          ? 'rgba(244, 63, 94, 0.22)'
          : 'rgba(245, 158, 11, 0.2)';
      ctx.lineWidth = Math.max(4, tileSize * 0.12);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      obs.waypoints.forEach((wp, idx) => {
        const wx = originX + (wp.x + 0.5) * tileSize;
        const wy = originY + (wp.y + 0.5) * tileSize;
        if (idx === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      });
      ctx.stroke();

      // Waypoint floor nodes
      ctx.fillStyle =
        obs.kind === 'INTERCEPTOR'
          ? 'rgba(251, 113, 133, 0.4)'
          : 'rgba(251, 191, 36, 0.35)';
      for (const wp of obs.waypoints) {
        const wx = originX + (wp.x + 0.5) * tileSize;
        const wy = originY + (wp.y + 0.5) * tileSize;
        ctx.beginPath();
        ctx.arc(wx, wy, Math.max(2.5, tileSize * 0.055), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 3. Draw Target Zones
  for (const target of state.targets) {
    const tx = originX + target.x * tileSize;
    const ty = originY + target.y * tileSize;
    const pal = getCratePalette(target.id);

    const crateHere = state.crates.find(
      (c) => c.x === target.x && c.y === target.y
    );
    const isMatched = crateHere?.id === target.id;
    const isMismatched = crateHere !== undefined && crateHere.id !== target.id;
    const isTargetSelected =
      state.selectedCrateId === target.id && !state.isAmbientPreview;

    const pad = Math.max(4, tileSize * 0.1);
    const px = tx + pad;
    const py = ty + pad;
    const ps = tileSize - pad * 2;
    const pulse = 0.5 + 0.5 * Math.sin(time * 3.5 + target.id);

    ctx.save();
    // Recessed floor pad base
    ctx.fillStyle = isMatched
      ? 'rgba(16, 185, 129, 0.22)'
      : isMismatched
        ? 'rgba(239, 68, 68, 0.22)'
        : isTargetSelected
          ? 'rgba(255, 255, 255, 0.14)'
          : 'rgba(15, 23, 42, 0.45)';
    roundRectPath(ctx, px, py, ps, ps, tileSize * 0.16);
    ctx.fill();

    // Dashed target border (with luminous aura in expert theme)
    if (isExpert) {
      ctx.shadowColor = isMatched
        ? '#10B981'
        : isMismatched
          ? '#EF4444'
          : pal.highlight;
      ctx.shadowBlur = isMatched ? 14 : 10;
    }
    ctx.strokeStyle = isMatched
      ? '#10B981'
      : isMismatched
        ? '#EF4444'
        : pal.highlight;
    ctx.globalAlpha = isMatched ? 1 : isTargetSelected ? 0.95 : 0.45 + pulse * 0.45;
    ctx.lineWidth = Math.max(2, tileSize * (isTargetSelected ? 0.068 : 0.055));
    ctx.setLineDash(isMatched ? [] : [tileSize * 0.13, tileSize * 0.09]);
    roundRectPath(ctx, px, py, ps, ps, tileSize * 0.16);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);

    // Outer pulsing ring linking selected crate to its matching target zone
    if (isTargetSelected) {
      const ringPulse = 0.65 + 0.35 * Math.sin(time * 6);
      const outPad = Math.max(2, tileSize * 0.04);
      ctx.globalAlpha = ringPulse;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(2, tileSize * 0.045);
      roundRectPath(
        ctx,
        tx + outPad,
        ty + outPad,
        tileSize - outPad * 2,
        tileSize - outPad * 2,
        tileSize * 0.18
      );
      ctx.stroke();
    }

    // Target corner ticks & number stencil
    ctx.globalAlpha = isTargetSelected ? 1 : 0.85;
    ctx.fillStyle = isMatched ? '#34D399' : pal.highlight;
    ctx.font = `800 ${Math.round(tileSize * 0.42)}px Outfit, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      String(target.id),
      tx + tileSize / 2,
      ty + tileSize / 2 + 1
    );
    ctx.restore();
  }

  // 4. Draw Dynamic Timed Pneumatic Gates (with smooth piston slide & open/close warnings)
  for (const gate of state.gates) {
    const tx = originX + gate.x * tileSize;
    const ty = originY + gate.y * tileSize;
    const pad = Math.max(3, tileSize * 0.06);
    const gx = tx + pad;
    const gy = ty + pad;
    const gs = tileSize - pad * 2;
    const cx = tx + tileSize / 2;
    const cy = ty + tileSize / 2;

    ctx.save();
    const isClosingWarn = gate.warningPhase === 'CLOSING';
    const isOpeningWarn = gate.warningPhase === 'OPENING';
    const blinkFast = Math.floor(time * 10) % 2 === 0;

    // Base recessed grate
    ctx.fillStyle = gate.heldByCrate
      ? 'rgba(16, 185, 129, 0.18)'
      : isClosingWarn
        ? 'rgba(245, 158, 11, 0.22)'
        : isOpeningWarn
          ? 'rgba(56, 189, 248, 0.18)'
          : gate.isOpen
            ? 'rgba(16, 185, 129, 0.13)'
            : 'rgba(15, 23, 42, 0.65)';
    roundRectPath(ctx, gx, gy, gs, gs, tileSize * 0.12);
    ctx.fill();

    // Perimeter safety frame
    ctx.strokeStyle = gate.heldByCrate
      ? '#34D399'
      : isClosingWarn
        ? blinkFast
          ? '#FBBF24'
          : '#EF4444'
        : isOpeningWarn
          ? '#38BDF8'
          : gate.isOpen
            ? '#10B981'
            : '#64748B';
    ctx.lineWidth = Math.max(2, tileSize * (isClosingWarn ? 0.055 : 0.042));
    roundRectPath(ctx, gx, gy, gs, gs, tileSize * 0.12);
    ctx.stroke();

    // Animated sliding pneumatic shutter jaws (0 = retracted, 1 = closed)
    const slide = Math.min(1, Math.max(0, gate.slideProgress));
    const closePreview = isClosingWarn
      ? 0.12 + 0.08 * Math.sin(time * 16)
      : 0;
    const effectiveSlide = Math.max(slide, closePreview);

    if (effectiveSlide > 0.02) {
      const jawW = (gs * 0.5) * effectiveSlide;

      // Left & right shutter jaws
      for (const side of ['LEFT', 'RIGHT'] as const) {
        const jx = side === 'LEFT' ? gx : gx + gs - jawW;
        ctx.save();
        roundRectPath(
          ctx,
          jx,
          gy,
          jawW,
          gs * 0.94,
          tileSize * 0.1
        );
        ctx.fillStyle = gate.isOpen ? '#78350F' : '#334155';
        ctx.fill();
        ctx.clip();

        // Hazard diagonal caution stripes
        ctx.fillStyle = gate.isOpen ? '#F59E0B' : '#EF4444';
        const stripeW = Math.max(5, tileSize * 0.12);
        for (let i = -gs; i < gs * 2; i += stripeW * 2) {
          ctx.beginPath();
          ctx.moveTo(gx + i, gy + gs);
          ctx.lineTo(gx + i + stripeW, gy + gs);
          ctx.lineTo(gx + i + stripeW + gs * 0.7, gy);
          ctx.lineTo(gx + i + gs * 0.7, gy);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // Metallic jaw inner tooth edge
        const edgeX = side === 'LEFT' ? jx + jawW - 2 : jx;
        ctx.fillStyle = '#CBD5E1';
        ctx.fillRect(edgeX, gy + 2, 2, gs * 0.94 - 4);
      }
    }

    if (gate.heldByCrate) {
      // Glowing safety clamps holding gate open under a crate
      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = Math.max(2.5, tileSize * 0.055);
      ctx.beginPath();
      ctx.moveTo(gx - 2, cy - tileSize * 0.16);
      ctx.lineTo(gx - 2, cy + tileSize * 0.16);
      ctx.moveTo(gx + gs + 2, cy - tileSize * 0.16);
      ctx.lineTo(gx + gs + 2, cy + tileSize * 0.16);
      ctx.stroke();
    } else if (gate.isOpen) {
      // Countdown progress arc in center
      const radius = tileSize * 0.21;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = Math.max(3, tileSize * 0.06);
      ctx.stroke();

      const remainingRatio = Math.max(0, 1 - gate.phaseProgress);
      ctx.beginPath();
      ctx.arc(
        cx,
        cy,
        radius,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * remainingRatio
      );
      ctx.strokeStyle = isClosingWarn ? '#FBBF24' : '#34D399';
      ctx.lineWidth = Math.max(3, tileSize * 0.06);
      ctx.lineCap = 'round';
      ctx.stroke();

      if (isClosingWarn && blinkFast) {
        ctx.fillStyle = '#FBBF24';
        ctx.font = `800 ${Math.round(tileSize * 0.25)}px Outfit, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', cx, cy + 1);
      }
    } else {
      // Center lock indicator + arc until open
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(cx, cy - 1, tileSize * 0.21, 0, Math.PI * 2);
      ctx.fill();

      const openRatio = Math.min(1, gate.phaseProgress);
      ctx.beginPath();
      ctx.arc(
        cx,
        cy - 1,
        tileSize * 0.16,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * openRatio
      );
      ctx.strokeStyle = isOpeningWarn ? '#38BDF8' : '#94A3B8';
      ctx.lineWidth = Math.max(2.5, tileSize * 0.055);
      ctx.lineCap = 'round';
      ctx.stroke();

      if (isOpeningWarn && blinkFast) {
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(cx, cy - 1, tileSize * 0.065, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 5. Draw Walls & Static Obstacles
  for (let gy = 0; gy < level.rows; gy++) {
    const row = level.grid[gy];
    for (let gx = 0; gx < level.cols; gx++) {
      const ch = row[gx];
      const tx = originX + gx * tileSize;
      const ty = originY + gy * tileSize;

      if (ch === '#') {
        // Wall shadow on tile below if floor
        if (gy + 1 < level.rows && level.grid[gy + 1][gx] !== '#') {
          ctx.fillStyle = 'rgba(7, 11, 20, 0.4)';
          ctx.fillRect(tx, ty + tileSize, tileSize, Math.max(5, tileSize * 0.13));
        }

        // Wall main body
        ctx.fillStyle = isExpert ? '#1B273B' : '#2B3A4E';
        ctx.fillRect(tx, ty, tileSize, tileSize);

        // Top bevel face
        const inset = Math.max(2, tileSize * 0.07);
        ctx.fillStyle = isExpert ? '#2B3B56' : '#3F5470';
        roundRectPath(
          ctx,
          tx + inset * 0.5,
          ty + inset * 0.5,
          tileSize - inset,
          tileSize * 0.78,
          tileSize * 0.1
        );
        ctx.fill();

        // Top highlight edge
        ctx.fillStyle = isExpert ? '#435B82' : '#577091';
        ctx.fillRect(
          tx + inset,
          ty + inset * 0.6,
          tileSize - inset * 2,
          Math.max(2, tileSize * 0.06)
        );
      } else if (ch === 'O') {
        // Static Obstacle Pillar
        const pad = Math.max(4, tileSize * 0.08);
        const ox = tx + pad;
        const oy = ty + pad;
        const os = tileSize - pad * 2;

        // Shadow
        ctx.fillStyle = 'rgba(7, 11, 20, 0.45)';
        roundRectPath(ctx, ox, oy + 4, os, os, tileSize * 0.18);
        ctx.fill();

        // Pillar base
        ctx.fillStyle = isExpert ? '#212E43' : '#334155';
        roundRectPath(ctx, ox, oy, os, os, tileSize * 0.18);
        ctx.fill();

        // Top metal cap
        ctx.fillStyle = isExpert ? '#334460' : '#475569';
        roundRectPath(
          ctx,
          ox + 3,
          oy + 2,
          os - 6,
          os * 0.78,
          tileSize * 0.14
        );
        ctx.fill();

        // Cross bolt emblem
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = Math.max(2, tileSize * 0.05);
        ctx.lineCap = 'round';
        const cPad = os * 0.3;
        ctx.beginPath();
        ctx.moveTo(ox + cPad, oy + os * 0.42 - os * 0.14);
        ctx.lineTo(ox + os - cPad, oy + os * 0.42 + os * 0.14);
        ctx.moveTo(ox + os - cPad, oy + os * 0.42 - os * 0.14);
        ctx.lineTo(ox + cPad, oy + os * 0.42 + os * 0.14);
        ctx.stroke();
      }
    }
  }

  // 6. Draw Numbered Crates
  for (const crate of state.crates) {
    const pal = getCratePalette(crate.id);
    const targetHere = state.targets.find(
      (t) => t.x === crate.x && t.y === crate.y
    );
    const isMatched = targetHere?.id === crate.id;
    const isMismatched = targetHere !== undefined && targetHere.id !== crate.id;
    const liftAmt = state.isAmbientPreview ? 0 : crate.selectLift;
    const isSelected =
      (state.selectedCrateId === crate.id || liftAmt > 0.02) &&
      !state.isAmbientPreview;
    const wobbleOffset =
      crate.wobble > 0
        ? Math.sin((1 - crate.wobble) * Math.PI * 5) *
          crate.wobble *
          tileSize *
          0.085
        : 0;

    const cx = originX + (crate.renderX + 0.5) * tileSize + wobbleOffset;
    const liftY = -liftAmt * Math.max(2.5, tileSize * 0.055);
    const cy = originY + (crate.renderY + 0.5) * tileSize + liftY;

    const sq = crate.squash;
    const selectScale = 1 + liftAmt * 0.055;
    const scaleX = (1 + sq * 0.14) * selectScale;
    const scaleY = (1 - sq * 0.12) * selectScale;
    const boxSize = tileSize * 0.8;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scaleX, scaleY);

    // Glow if selected, newly matched, or settled on target
    if (isSelected && liftAmt > 0.1) {
      ctx.shadowColor = `rgba(255, 255, 255, ${0.9 * liftAmt})`;
      ctx.shadowBlur = 18 * liftAmt;
    } else if (isMatched || crate.matchGlow > 0.02) {
      ctx.shadowColor = '#10B981';
      ctx.shadowBlur = 14 + crate.matchGlow * 14;
    } else {
      ctx.fillStyle = 'rgba(7, 11, 20, 0.45)';
      roundRectPath(
        ctx,
        -boxSize / 2,
        -boxSize / 2 + 5,
        boxSize,
        boxSize,
        tileSize * 0.16
      );
      ctx.fill();
    }

    // Crate outer trim / base
    ctx.fillStyle = pal.shadow;
    roundRectPath(
      ctx,
      -boxSize / 2,
      -boxSize / 2,
      boxSize,
      boxSize,
      tileSize * 0.16
    );
    ctx.fill();
    ctx.shadowBlur = 0;

    // Crate top face
    const facePad = Math.max(2, boxSize * 0.06);
    ctx.fillStyle = pal.face;
    roundRectPath(
      ctx,
      -boxSize / 2 + facePad,
      -boxSize / 2 + facePad,
      boxSize - facePad * 2,
      boxSize - facePad * 2.4,
      tileSize * 0.12
    );
    ctx.fill();

    // Top highlight bevel
    ctx.fillStyle = pal.highlight;
    roundRectPath(
      ctx,
      -boxSize / 2 + facePad * 1.6,
      -boxSize / 2 + facePad * 1.4,
      boxSize - facePad * 3.2,
      Math.max(3, boxSize * 0.1),
      4
    );
    ctx.fill();

    // Diagonal brace wood/metal lines
    ctx.strokeStyle = pal.trim;
    ctx.lineWidth = Math.max(2, tileSize * 0.04);
    const inner = boxSize * 0.34;
    ctx.beginPath();
    ctx.moveTo(-inner, -inner);
    ctx.lineTo(inner, inner);
    ctx.moveTo(inner, -inner);
    ctx.lineTo(-inner, inner);
    ctx.stroke();

    // Center badge circle for crisp number legibility
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(0, -1, boxSize * 0.27, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isMatched
      ? '#10B981'
      : isMismatched
        ? '#EF4444'
        : pal.highlight;
    ctx.lineWidth = Math.max(2, tileSize * 0.04);
    ctx.stroke();

    // Crate Number
    ctx.fillStyle = pal.text;
    ctx.font = `800 ${Math.round(tileSize * 0.34)}px Outfit, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(crate.id), 0, 0);

    // Status corner indicator (Matched checkmark or Mismatch '!')
    if (isMatched || isMismatched) {
      const bx = boxSize * 0.33;
      const by = -boxSize * 0.33;
      const br = Math.max(7, tileSize * 0.14);
      ctx.fillStyle = isMatched ? '#10B981' : '#EF4444';
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(1.8, tileSize * 0.035);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      if (isMatched) {
        ctx.moveTo(bx - br * 0.42, by + br * 0.05);
        ctx.lineTo(bx - br * 0.08, by + br * 0.38);
        ctx.lineTo(bx + br * 0.45, by - br * 0.34);
      } else {
        ctx.moveTo(bx, by - br * 0.38);
        ctx.lineTo(bx, by + br * 0.1);
        ctx.moveTo(bx, by + br * 0.38);
        ctx.lineTo(bx, by + br * 0.4);
      }
      ctx.stroke();
    }

    // Brief emerald highlight wash on matching target lock
    if (crate.matchGlow > 0.02) {
      ctx.fillStyle = `rgba(52, 211, 153, ${0.32 * crate.matchGlow})`;
      roundRectPath(
        ctx,
        -boxSize / 2 + facePad,
        -boxSize / 2 + facePad,
        boxSize - facePad * 2,
        boxSize - facePad * 2,
        tileSize * 0.12
      );
      ctx.fill();
    }

    // Selection outline, ring & smoothly animated corner brackets
    if (isSelected) {
      const pulse = 0.78 + 0.22 * Math.sin(time * 6);
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.85 * pulse * liftAmt})`;
      ctx.lineWidth = Math.max(2, tileSize * 0.045);
      roundRectPath(
        ctx,
        -boxSize / 2 - 1,
        -boxSize / 2 - 1,
        boxSize + 2,
        boxSize + 2,
        tileSize * 0.17
      );
      ctx.stroke();

      const selPad =
        boxSize / 2 + Math.max(4, tileSize * 0.075) * (1.45 - 0.45 * liftAmt);
      const arm = Math.max(7, tileSize * 0.17);
      ctx.strokeStyle = `rgba(255, 255, 255, ${pulse * liftAmt})`;
      ctx.lineWidth = Math.max(2.5, tileSize * 0.055);
      ctx.lineCap = 'round';
      ctx.beginPath();
      // Top-left bracket
      ctx.moveTo(-selPad, -selPad + arm);
      ctx.lineTo(-selPad, -selPad);
      ctx.lineTo(-selPad + arm, -selPad);
      // Top-right bracket
      ctx.moveTo(selPad - arm, -selPad);
      ctx.lineTo(selPad, -selPad);
      ctx.lineTo(selPad, -selPad + arm);
      // Bottom-right bracket
      ctx.moveTo(selPad, selPad - arm);
      ctx.lineTo(selPad, selPad);
      ctx.lineTo(selPad - arm, selPad);
      // Bottom-left bracket
      ctx.moveTo(-selPad + arm, selPad);
      ctx.lineTo(-selPad, selPad);
      ctx.lineTo(-selPad, selPad - arm);
      ctx.stroke();
    }

    ctx.restore();
  }

  // 6b. Draw Hover Cell Highlight & Directional Push Indicators for Selected Crate
  if (!state.isAmbientPreview) {
    if (state.hoveredCell) {
      const { x: hx, y: hy } = state.hoveredCell;
      if (
        hy >= 0 &&
        hy < level.rows &&
        hx >= 0 &&
        hx < level.cols &&
        level.grid[hy][hx] !== '#' &&
        level.grid[hy][hx] !== 'O'
      ) {
        const tx = originX + hx * tileSize;
        const ty = originY + hy * tileSize;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
        ctx.lineWidth = Math.max(2, tileSize * 0.04);
        roundRectPath(ctx, tx + 3, ty + 3, tileSize - 6, tileSize - 6, tileSize * 0.14);
        ctx.stroke();
        ctx.restore();
      }
    }

    if (state.pushOptions && state.pushOptions.length > 0) {
      const selCrate = state.crates.find(
        (c) => c.id === state.selectedCrateId
      );
      const arrowScale = selCrate ? 0.55 + 0.45 * selCrate.selectLift : 1;
      for (const opt of state.pushOptions) {
        if (!opt.reachable) continue;
        const ax = originX + (opt.pushTo.x + 0.5) * tileSize;
        const ay = originY + (opt.pushTo.y + 0.5) * tileSize;
        const isHovered =
          state.hoveredCell?.x === opt.pushTo.x &&
          state.hoveredCell?.y === opt.pushTo.y;
        const angleMap: Record<Direction, number> = {
          RIGHT: 0,
          DOWN: Math.PI / 2,
          LEFT: Math.PI,
          UP: -Math.PI / 2,
        };
        const r = Math.max(10, tileSize * 0.22) * arrowScale;

        ctx.save();
        ctx.translate(ax, ay);
        ctx.globalAlpha = selCrate ? Math.max(0.2, selCrate.selectLift) : 1;
        ctx.fillStyle = isHovered
          ? 'rgba(16, 185, 129, 0.92)'
          : 'rgba(16, 185, 129, 0.72)';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ECFDF5';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        ctx.rotate(angleMap[opt.dir]);
        ctx.strokeStyle = '#052E16';
        ctx.lineWidth = Math.max(2.2, tileSize * 0.048);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const s = r * 0.45;
        ctx.beginPath();
        ctx.moveTo(-s, 0);
        ctx.lineTo(s, 0);
        ctx.moveTo(s * 0.15, -s * 0.7);
        ctx.lineTo(s, 0);
        ctx.lineTo(s * 0.15, s * 0.7);
        ctx.stroke();
        ctx.restore();
      }
    }

    if (state.invalidFlash && state.invalidFlash.life < state.invalidFlash.maxLife) {
      const flash = state.invalidFlash;
      const fade = Math.max(0, 1 - flash.life / flash.maxLife);
      const fx = originX + flash.x * tileSize;
      const fy = originY + flash.y * tileSize;
      const pad = Math.max(3, tileSize * 0.05);

      ctx.save();
      ctx.fillStyle = `rgba(239, 68, 68, ${0.32 * fade})`;
      roundRectPath(
        ctx,
        fx + pad,
        fy + pad,
        tileSize - pad * 2,
        tileSize - pad * 2,
        tileSize * 0.14
      );
      ctx.fill();

      ctx.strokeStyle = `rgba(248, 113, 113, ${0.95 * fade})`;
      ctx.lineWidth = Math.max(2.5, tileSize * 0.055);
      roundRectPath(
        ctx,
        fx + pad,
        fy + pad,
        tileSize - pad * 2,
        tileSize - pad * 2,
        tileSize * 0.14
      );
      ctx.stroke();

      const cx = fx + tileSize / 2;
      const cy = fy + tileSize / 2;
      const xSize = tileSize * 0.18;
      ctx.strokeStyle = `rgba(254, 226, 226, ${0.95 * fade})`;
      ctx.lineWidth = Math.max(2.5, tileSize * 0.06);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - xSize, cy - xSize);
      ctx.lineTo(cx + xSize, cy + xSize);
      ctx.moveTo(cx + xSize, cy - xSize);
      ctx.lineTo(cx - xSize, cy + xSize);
      ctx.stroke();
      ctx.restore();
    }

    if (
      state.activeHint &&
      state.activeHint.life < state.activeHint.maxLife
    ) {
      const hint = state.activeHint;
      const hintCrate = state.crates.find((c) => c.id === hint.crateId);
      const pulse = 0.65 + 0.35 * Math.sin(time * 6.5);
      const isRecovery = hint.kind === 'RECOVERY';
      const strokeColor = isRecovery ? '#FB7185' : '#FBBF24';

      if (hintCrate) {
        const hx = originX + hintCrate.renderX * tileSize;
        const hy = originY + hintCrate.renderY * tileSize;
        const hPad = Math.max(2, tileSize * 0.04);

        ctx.save();
        ctx.strokeStyle = strokeColor;
        ctx.globalAlpha = pulse;
        ctx.lineWidth = Math.max(2.5, tileSize * 0.055);
        ctx.setLineDash([tileSize * 0.14, tileSize * 0.08]);
        roundRectPath(
          ctx,
          hx + hPad,
          hy + hPad,
          tileSize - hPad * 2,
          tileSize - hPad * 2,
          tileSize * 0.18
        );
        ctx.stroke();
        ctx.restore();
      }

      // Show standing spot if player isn't already standing there
      if (
        hint.kind === 'NEXT_PUSH' &&
        hint.standAt &&
        (state.player.x !== hint.standAt.x || state.player.y !== hint.standAt.y)
      ) {
        const sx = originX + (hint.standAt.x + 0.5) * tileSize;
        const sy = originY + (hint.standAt.y + 0.5) * tileSize;
        ctx.save();
        ctx.globalAlpha = 0.85 * pulse;
        ctx.strokeStyle = '#FBBF24';
        ctx.fillStyle = 'rgba(251, 191, 36, 0.18)';
        ctx.lineWidth = Math.max(2, tileSize * 0.045);
        ctx.beginPath();
        ctx.arc(sx, sy, tileSize * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Show single push direction indicator on next push destination cell
      if (hint.kind === 'NEXT_PUSH' && hint.pushTo && hint.dir) {
        const ax = originX + (hint.pushTo.x + 0.5) * tileSize;
        const ay = originY + (hint.pushTo.y + 0.5) * tileSize;
        const angleMap: Record<Direction, number> = {
          RIGHT: 0,
          DOWN: Math.PI / 2,
          LEFT: Math.PI,
          UP: -Math.PI / 2,
        };
        const r = Math.max(11, tileSize * 0.23);

        ctx.save();
        ctx.translate(ax, ay);
        ctx.globalAlpha = 0.9 * pulse;
        ctx.fillStyle = 'rgba(245, 158, 11, 0.88)';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FEF3C7';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.rotate(angleMap[hint.dir]);
        ctx.strokeStyle = '#451A03';
        ctx.lineWidth = Math.max(2.4, tileSize * 0.052);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const s = r * 0.46;
        ctx.beginPath();
        ctx.moveTo(-s, 0);
        ctx.lineTo(s, 0);
        ctx.moveTo(s * 0.15, -s * 0.72);
        ctx.lineTo(s, 0);
        ctx.lineTo(s * 0.15, s * 0.72);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // 7. Draw Moving Patrol Guard Drones (with pre-step danger reticle & alert radar scan)
  for (const h of state.hazards) {
    // Pre-step target landing reticle warning animation
    if (!state.isAmbientPreview && h.nextStepPos && h.warningRatio > 0.05) {
      const nx = originX + h.nextStepPos.x * tileSize;
      const ny = originY + h.nextStepPos.y * tileSize;
      const pad = Math.max(4, tileSize * 0.1);
      const pulse = 0.55 + 0.45 * Math.sin(time * 22);
      ctx.save();
      ctx.globalAlpha = h.warningRatio * 0.85 * pulse;
      ctx.fillStyle = h.isAlert
        ? 'rgba(239, 68, 68, 0.22)'
        : 'rgba(245, 158, 11, 0.18)';
      roundRectPath(
        ctx,
        nx + pad,
        ny + pad,
        tileSize - pad * 2,
        tileSize - pad * 2,
        tileSize * 0.14
      );
      ctx.fill();
      ctx.strokeStyle = h.isAlert ? '#F87171' : '#FBBF24';
      ctx.lineWidth = Math.max(1.8, tileSize * 0.042);
      ctx.setLineDash([4, 4]);
      roundRectPath(
        ctx,
        nx + pad,
        ny + pad,
        tileSize - pad * 2,
        tileSize - pad * 2,
        tileSize * 0.14
      );
      ctx.stroke();
      ctx.restore();
    }

    const hx = originX + (h.renderX + 0.5) * tileSize;
    const hy = originY + (h.renderY + 0.5) * tileSize;
    const rad = tileSize * 0.34;
    const dirAngle =
      h.axis === 'x'
        ? h.dir > 0
          ? 0
          : Math.PI
        : h.dir > 0
          ? Math.PI / 2
          : -Math.PI / 2;

    ctx.save();
    ctx.translate(hx, hy);

    // Subtle corridor radar scan cone
    if (!h.isPinned) {
      ctx.save();
      ctx.rotate(dirAngle);
      const coneLen = tileSize * (h.isAlert ? 1.55 : 1.05);
      const grad = ctx.createRadialGradient(0, 0, rad * 0.4, 0, 0, coneLen);
      grad.addColorStop(
        0,
        h.isAlert ? 'rgba(239, 68, 68, 0.38)' : 'rgba(248, 113, 113, 0.14)'
      );
      grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, coneLen, -0.36, 0.36);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Alert outer pulse ring
    if (h.alertLevel > 0.08) {
      const haloPulse = 1 + 0.14 * Math.sin(time * 16);
      ctx.strokeStyle = `rgba(251, 191, 36, ${0.85 * h.alertLevel})`;
      ctx.lineWidth = Math.max(2, tileSize * 0.045);
      ctx.beginPath();
      ctx.arc(0, 0, rad * 1.26 * haloPulse, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.arc(0, 4, rad, 0, Math.PI * 2);
    ctx.fill();

    // Spinning outer saw teeth
    ctx.save();
    ctx.rotate(h.spinAngle);
    ctx.fillStyle = h.isAlert ? '#7F1D1D' : '#991B1B';
    const teeth = 8;
    ctx.beginPath();
    for (let i = 0; i < teeth * 2; i++) {
      const ang = (i * Math.PI) / teeth;
      const r = i % 2 === 0 ? rad * 1.12 : rad * 0.82;
      const px = Math.cos(ang) * r;
      const py = Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Guard core body
    ctx.fillStyle = h.isAlert ? '#DC2626' : '#EF4444';
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.76, 0, Math.PI * 2);
    ctx.fill();

    // Glowing eye/core
    const pulse = 0.7 + 0.3 * Math.sin(time * (h.isAlert ? 18 : 8));
    ctx.fillStyle = h.isAlert
      ? `rgba(254, 240, 138, ${pulse})`
      : `rgba(254, 226, 226, ${pulse})`;
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.34, 0, Math.PI * 2);
    ctx.fill();

    // Direction telegraph chevron
    ctx.save();
    ctx.rotate(dirAngle);
    ctx.translate(rad * 1.18, 0);
    ctx.fillStyle = h.isTurning ? '#FBBF24' : '#FCA5A5';
    ctx.beginPath();
    ctx.moveTo(tileSize * 0.1, 0);
    ctx.lineTo(-tileSize * 0.05, -tileSize * 0.08);
    ctx.lineTo(-tileSize * 0.05, tileSize * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  // 7b. Draw Intelligent Moving Obstacles (Sentinels & Interceptors) with Pre-Move Danger Telegraph
  if (state.movingObstacles) {
    for (const obs of state.movingObstacles) {
      const isWarning = obs.phase === 'WARNING' && obs.intendedNext !== null;
      const isInterceptor = obs.kind === 'INTERCEPTOR';

      // Draw danger trajectory & landing reticle before dangerous shift
      if (isWarning && obs.intendedNext) {
        const sx = originX + (obs.renderX + 0.5) * tileSize;
        const sy = originY + (obs.renderY + 0.5) * tileSize;
        const dx = originX + (obs.intendedNext.x + 0.5) * tileSize;
        const dy = originY + (obs.intendedNext.y + 0.5) * tileSize;
        const tx = originX + obs.intendedNext.x * tileSize;
        const ty = originY + obs.intendedNext.y * tileSize;
        const pad = Math.max(4, tileSize * 0.09);
        const blink = 0.6 + 0.4 * Math.sin(time * 24);

        ctx.save();
        // Danger trajectory laser
        ctx.strokeStyle = `rgba(248, 113, 113, ${0.45 + 0.45 * obs.warningProgress})`;
        ctx.lineWidth = Math.max(2.5, tileSize * 0.06);
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(dx, dy);
        ctx.stroke();
        ctx.setLineDash([]);

        // Target tile pulsing danger fill & outline
        ctx.fillStyle = `rgba(239, 68, 68, ${(0.18 + 0.24 * obs.warningProgress) * blink})`;
        roundRectPath(
          ctx,
          tx + pad,
          ty + pad,
          tileSize - pad * 2,
          tileSize - pad * 2,
          tileSize * 0.14
        );
        ctx.fill();

        ctx.strokeStyle = `rgba(252, 165, 165, ${0.7 + 0.3 * blink})`;
        ctx.lineWidth = Math.max(2, tileSize * 0.05);
        roundRectPath(
          ctx,
          tx + pad,
          ty + pad,
          tileSize - pad * 2,
          tileSize - pad * 2,
          tileSize * 0.14
        );
        ctx.stroke();

        // Expanding inner warning ring
        ctx.strokeStyle = '#FBBF24';
        ctx.lineWidth = Math.max(1.8, tileSize * 0.04);
        ctx.beginPath();
        ctx.arc(
          dx,
          dy,
          tileSize * (0.12 + 0.16 * obs.warningProgress),
          0,
          Math.PI * 2
        );
        ctx.stroke();
        ctx.restore();
      }

      const jitter = isWarning
        ? Math.sin(time * 55) * tileSize * 0.03 * obs.warningProgress
        : obs.bumpTimer > 0
          ? Math.sin(time * 42) * tileSize * 0.045 * obs.bumpTimer
          : 0;
      const ox = originX + (obs.renderX + 0.5) * tileSize + jitter;
      const oy = originY + (obs.renderY + 0.5) * tileSize;
      const size = tileSize * 0.78;

      ctx.save();
      ctx.translate(ox, oy);

      // Shadow
      ctx.fillStyle = 'rgba(5, 8, 16, 0.55)';
      roundRectPath(
        ctx,
        -size / 2,
        -size / 2 + 4,
        size,
        size,
        tileSize * 0.18
      );
      ctx.fill();

      // Warning / Alert aura
      if (isWarning || obs.alertLevel > 0.1) {
        ctx.shadowColor = isWarning
          ? '#EF4444'
          : isInterceptor
            ? '#F43F5E'
            : '#F59E0B';
        ctx.shadowBlur = isWarning ? 16 : 10 * obs.alertLevel;
      }

      // Armored steel chassis
      ctx.fillStyle = isInterceptor ? '#31102F' : '#1E293B';
      roundRectPath(ctx, -size / 2, -size / 2, size, size, tileSize * 0.18);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Perimeter caution border (flashes amber/red during WARNING)
      ctx.strokeStyle = isWarning
        ? Math.floor(time * 14) % 2 === 0
          ? '#F87171'
          : '#FBBF24'
        : isInterceptor
          ? '#F43F5E'
          : '#F59E0B';
      ctx.lineWidth = Math.max(2.2, tileSize * (isWarning ? 0.065 : 0.048));
      roundRectPath(ctx, -size / 2, -size / 2, size, size, tileSize * 0.18);
      ctx.stroke();

      // Inner armored plate
      const innerPad = Math.max(4, size * 0.14);
      ctx.fillStyle = isInterceptor ? '#4C1D3D' : '#334155';
      roundRectPath(
        ctx,
        -size / 2 + innerPad,
        -size / 2 + innerPad,
        size - innerPad * 2,
        size - innerPad * 2,
        tileSize * 0.11
      );
      ctx.fill();

      // Directional sensor visor
      const faceAngles: Record<Direction, number> = {
        RIGHT: 0,
        DOWN: Math.PI / 2,
        LEFT: Math.PI,
        UP: -Math.PI / 2,
      };
      ctx.save();
      ctx.rotate(faceAngles[obs.facing]);
      ctx.fillStyle = '#0F172A';
      roundRectPath(
        ctx,
        size * 0.06,
        -size * 0.22,
        size * 0.28,
        size * 0.44,
        4
      );
      ctx.fill();

      ctx.fillStyle = isWarning
        ? '#FEF08A'
        : isInterceptor
          ? '#FB7185'
          : '#FBBF24';
      ctx.beginPath();
      ctx.arc(size * 0.2, -size * 0.09, Math.max(2, tileSize * 0.042), 0, Math.PI * 2);
      ctx.arc(size * 0.2, size * 0.09, Math.max(2, tileSize * 0.042), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();
    }
  }

  // 8. Draw Player Character ("CrateBuddy")
  {
    const p = state.player;
    const blinkHide =
      p.invulnTimer > 0 && Math.floor(p.invulnTimer * 14) % 2 === 0;

    if (!blinkHide) {
      const px = originX + (p.renderX + 0.5) * tileSize;
      const py = originY + (p.renderY + 0.5) * tileSize;
      const idleBob = Math.sin(time * 4.5) * (tileSize * 0.025);
      const sq = p.squash;
      const scaleX = 1 + sq * 0.18;
      const scaleY = 1 - sq * 0.15;

      const facingAngles: Record<Direction, number> = {
        RIGHT: 0,
        DOWN: Math.PI / 2,
        LEFT: Math.PI,
        UP: -Math.PI / 2,
      };
      const angle = facingAngles[p.facing];
      const rad = tileSize * 0.33;

      ctx.save();
      ctx.translate(px, py + idleBob);
      ctx.scale(scaleX, scaleY);

      // Ground shadow
      ctx.fillStyle = 'rgba(7, 11, 20, 0.45)';
      ctx.beginPath();
      ctx.ellipse(0, rad * 0.85, rad * 0.88, rad * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();

      // Rotate hands & visor to facing direction
      ctx.save();
      ctx.rotate(angle);

      // Pushing gloved hands
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = Math.max(1.5, tileSize * 0.03);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(rad * 0.82, side * rad * 0.58, rad * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Suit torso/shoulders
      ctx.fillStyle = '#10B981';
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.92, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#065F46';
      ctx.lineWidth = Math.max(2, tileSize * 0.045);
      ctx.stroke();

      // Hard hat / helmet dome
      ctx.fillStyle = '#FBBF24';
      ctx.beginPath();
      ctx.arc(-rad * 0.08, 0, rad * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#B45309';
      ctx.lineWidth = Math.max(1.8, tileSize * 0.035);
      ctx.stroke();

      // Visor + directional eyes
      ctx.fillStyle = '#0F172A';
      roundRectPath(ctx, rad * 0.12, -rad * 0.44, rad * 0.46, rad * 0.88, 6);
      ctx.fill();

      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(rad * 0.36, -rad * 0.2, rad * 0.11, 0, Math.PI * 2);
      ctx.arc(rad * 0.36, rad * 0.2, rad * 0.11, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      ctx.restore();
    }
  }

  // 9. Draw Lightweight Tile Ripples & Particles
  if (state.rings) {
    for (const ring of state.rings) {
      const progress = Math.min(1, Math.max(0, ring.life / ring.maxLife));
      const eased = 1 - Math.pow(1 - progress, 3);
      const radius = tileSize * (0.28 + eased * ring.maxRadiusScale);
      const rx = originX + ring.x * tileSize;
      const ry = originY + ring.y * tileSize;
      ctx.save();
      ctx.globalAlpha = (1 - progress) * 0.85;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = Math.max(1.8, tileSize * 0.055 * (1 - progress * 0.5));
      ctx.beginPath();
      ctx.arc(rx, ry, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  for (const pt of state.particles) {
    const px = originX + pt.x * tileSize;
    const py = originY + pt.y * tileSize;
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.alpha);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(px, py, pt.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 10. Draw Floating Texts
  for (const ft of state.floatingTexts) {
    const fx = originX + ft.x * tileSize;
    const fy = originY + ft.y * tileSize;
    const alpha = Math.max(0, 1 - ft.life / ft.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `700 ${Math.max(13, Math.round(tileSize * 0.24))}px Outfit, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 4;
    ctx.strokeText(ft.text, fx, fy);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, fx, fy);
    ctx.restore();
  }

  // 11. Draw Level Completion Celebration Glow & Shockwave Ring
  const victoryProgress = state.victoryProgress ?? 0;
  if (victoryProgress > 0) {
    const p = Math.min(1, Math.max(0, victoryProgress));
    const envelope = Math.sin(p * Math.PI);
    const centerX = originX + boardW / 2;
    const centerY = originY + boardH / 2;
    const maxDim = Math.max(boardW, boardH);
    const accentHex = isExpert ? '#FBBF24' : '#34D399';
    const accentRgb = isExpert ? '251, 191, 36' : '52, 211, 153';

    ctx.save();
    // Soft radial celebration glow over the board
    const glowGrad = ctx.createRadialGradient(
      centerX,
      centerY,
      tileSize * 0.3,
      centerX,
      centerY,
      maxDim * 0.72
    );
    glowGrad.addColorStop(0, `rgba(${accentRgb}, ${0.26 * envelope})`);
    glowGrad.addColorStop(1, `rgba(${accentRgb}, 0)`);
    ctx.fillStyle = glowGrad;
    ctx.fillRect(originX - 24, originY - 24, boardW + 48, boardH + 48);

    // Expanding celebratory shockwave ring
    const waveR = tileSize * 0.5 + p * maxDim * 0.65;
    ctx.strokeStyle = `rgba(${accentRgb}, ${(1 - p) * 0.85})`;
    ctx.lineWidth = Math.max(2.5, tileSize * 0.08 * (1 - p * 0.45));
    ctx.beginPath();
    ctx.arc(centerX, centerY, waveR, 0, Math.PI * 2);
    ctx.stroke();

    // Glowing board perimeter highlight
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 20 * envelope;
    ctx.strokeStyle = `rgba(${accentRgb}, ${0.85 * envelope})`;
    ctx.lineWidth = Math.max(3, tileSize * 0.07);
    roundRectPath(ctx, originX - 4, originY - 4, boardW + 8, boardH + 8, 16);
    ctx.stroke();
    ctx.restore();
  }

  return { originX, originY, tileSize };
}
