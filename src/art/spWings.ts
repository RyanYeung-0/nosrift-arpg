/**
 * NosRift: Time-Space Chronicles — Specialist Card +1 to +15 Wing Renderer
 *
 * Pure procedural HTML5 Canvas 2D renderer inspired by classic NosTale SP wings.
 * Stateless and deterministic (driven by `time`) so it works identically in live
 * 60fps combat, character-select previews, and SP upgrade UI modals.
 */

export type WingStyle = 'angel' | 'demon' | 'fire' | 'ice';

interface WingPalette {
  outer: string;
  mid: string;
  inner: string;
  core: string;
  rim: string;
  glow: string;
  glowOuter: string;
  ink: string;
  particleA: string;
  particleB: string;
}

const WING_PALETTES: Record<WingStyle, WingPalette> = {
  angel: {
    outer: '#E2E8F0',
    mid: '#FFFBEB',
    inner: '#FEF08A',
    core: '#FFFFFF',
    rim: '#FDE047',
    glow: 'rgba(255, 232, 130, 0.55)',
    glowOuter: 'rgba(255, 250, 220, 0.0)',
    ink: '#332948',
    particleA: '#FFFFFF',
    particleB: '#FDE047',
  },
  demon: {
    outer: '#1A0B24',
    mid: '#5B1046',
    inner: '#DC143C',
    core: '#FF5CA8',
    rim: '#FF2E93',
    glow: 'rgba(225, 29, 72, 0.55)',
    glowOuter: 'rgba(91, 16, 70, 0.0)',
    ink: '#12071A',
    particleA: '#FF2E93',
    particleB: '#DC143C',
  },
  fire: {
    outer: '#C81E1E',
    mid: '#FF5400',
    inner: '#FFB703',
    core: '#FFF9DB',
    rim: '#FFE066',
    glow: 'rgba(255, 110, 20, 0.58)',
    glowOuter: 'rgba(255, 69, 0, 0.0)',
    ink: '#3A110C',
    particleA: '#FFE066',
    particleB: '#FF5400',
  },
  ice: {
    outer: '#0284C7',
    mid: '#38BDF8',
    inner: '#BAE6FD',
    core: '#FFFFFF',
    rim: '#E0F2FE',
    glow: 'rgba(56, 189, 248, 0.55)',
    glowOuter: 'rgba(2, 132, 199, 0.0)',
    ink: '#0F2942',
    particleA: '#FFFFFF',
    particleB: '#7DD3FC',
  },
};

/**
 * Maps a Hero class id to its classic default SP wing style.
 */
export function getDefaultWingStyle(classId: string): WingStyle {
  if (classId === 'swordsman') return 'fire';
  if (classId === 'archer') return 'ice';
  return 'angel';
}

/**
 * Helper: deterministic pseudo-random in [0, 1) from an integer seed.
 */
function hash01(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Helper: draws a crisp 4-point anime sparkle star.
 */
function drawSparkleStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot = 0
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.18, -r * 0.18, r, 0);
  ctx.quadraticCurveTo(r * 0.18, r * 0.18, 0, r);
  ctx.quadraticCurveTo(-r * 0.18, r * 0.18, -r, 0);
  ctx.quadraticCurveTo(-r * 0.18, -r * 0.18, 0, -r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Helper: draws a single curved Angel feather plume.
 */
function drawAngelFeather(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  length: number,
  width: number,
  angle: number,
  fill: string,
  stroke: string | null,
  rimColor: string | null
): void {
  ctx.save();
  ctx.translate(x0, y0);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(
    length * 0.28,
    -width * 0.95,
    length * 0.78,
    -width * 0.75,
    length,
    -width * 0.08
  );
  ctx.bezierCurveTo(
    length * 0.82,
    width * 0.58,
    length * 0.3,
    width * 0.55,
    0,
    width * 0.16
  );
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.35;
    ctx.stroke();
  }
  if (rimColor) {
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(length * 0.15, -width * 0.12);
    ctx.quadraticCurveTo(length * 0.58, -width * 0.45, length * 0.92, -width * 0.08);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Helper: draws a single animated Fire flame-plume with dancing tip.
 */
function drawFirePlume(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  length: number,
  width: number,
  angle: number,
  time: number,
  phase: number,
  fill: string,
  stroke: string | null
): void {
  const flicker = Math.sin(time * 10.5 + phase) * width * 0.45;
  const tipWave = Math.cos(time * 13.0 + phase * 1.4) * length * 0.06;
  ctx.save();
  ctx.translate(x0, y0);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(
    length * 0.26,
    -width * 1.05 + flicker * 0.35,
    length * 0.68,
    -width * 0.55 - flicker * 0.5,
    length + tipWave,
    -width * 0.2 + flicker
  );
  ctx.bezierCurveTo(
    length * 0.76,
    width * 0.48 + flicker * 0.35,
    length * 0.32,
    width * 0.65,
    0,
    width * 0.22
  );
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.25;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Helper: draws a faceted Glacial Ice crystal shard with specular ridge.
 */
function drawIceShard(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  length: number,
  width: number,
  angle: number,
  fill: string,
  stroke: string | null,
  highlight: string
): void {
  ctx.save();
  ctx.translate(x0, y0);
  ctx.rotate(angle);

  // Faceted diamond crystal polygon
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(length * 0.32, -width * 0.85);
  ctx.lineTo(length, -width * 0.05);
  ctx.lineTo(length * 0.52, width * 0.62);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();

  // Bright upper facet split for crisp prismatic crystal look
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(length * 0.32, -width * 0.85);
  ctx.lineTo(length, -width * 0.05);
  ctx.lineTo(length * 0.44, -width * 0.08);
  ctx.closePath();
  ctx.fillStyle = highlight;
  ctx.globalAlpha *= 0.42;
  ctx.fill();
  ctx.globalAlpha = Math.min(1, ctx.globalAlpha / 0.42);

  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(length * 0.32, -width * 0.85);
    ctx.lineTo(length, -width * 0.05);
    ctx.lineTo(length * 0.52, width * 0.62);
    ctx.closePath();
    ctx.stroke();
  }

  // Crisp white specular ridge
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.moveTo(length * 0.12, -width * 0.04);
  ctx.lineTo(length * 0.86, -width * 0.05);
  ctx.stroke();

  ctx.restore();
}

/**
 * Helper: draws a single side of Demon jagged bat/seraphic wing.
 */
function drawDemonSide(
  ctx: CanvasRenderingContext2D,
  span: number,
  level: number,
  pal: WingPalette,
  time: number
): void {
  const height = span * 0.66;
  const ribCount = level >= 13 ? 4 : level >= 9 ? 3 : level >= 5 ? 3 : 2;

  // Main jagged webbed wing silhouette
  ctx.beginPath();
  ctx.moveTo(4, 2);
  // Sweeping arched upper bone-arm with hooked claw spur
  ctx.quadraticCurveTo(span * 0.42, -height * 0.95, span * 0.96, -height * 0.52);
  // Sharp outer tip
  ctx.lineTo(span * 1.04, -height * 0.62);
  ctx.quadraticCurveTo(span * 0.88, -height * 0.16, span * 0.88, height * 0.02);
  // Scalloped bat-web notches along trailing edge
  ctx.quadraticCurveTo(span * 0.66, -height * 0.02, span * 0.64, height * 0.22);
  ctx.quadraticCurveTo(span * 0.44, height * 0.1, span * 0.4, height * 0.34);
  ctx.quadraticCurveTo(span * 0.22, height * 0.16, 4, height * 0.18);
  ctx.closePath();

  const grad = ctx.createLinearGradient(4, -height * 0.5, span, height * 0.25);
  grad.addColorStop(0, pal.outer);
  grad.addColorStop(0.55, pal.mid);
  grad.addColorStop(1, level >= 7 ? pal.inner : pal.mid);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = 1.65;
  ctx.stroke();

  // Inner glowing crimson/magenta energy layer for +5+
  if (level >= 5) {
    ctx.beginPath();
    ctx.moveTo(6, 1);
    ctx.quadraticCurveTo(span * 0.36, -height * 0.62, span * 0.78, -height * 0.34);
    ctx.quadraticCurveTo(span * 0.58, -height * 0.02, span * 0.52, height * 0.12);
    ctx.quadraticCurveTo(span * 0.3, height * 0.05, 6, height * 0.1);
    ctx.closePath();
    ctx.fillStyle = level >= 11 ? pal.inner : `${pal.inner}AA`;
    ctx.fill();
  }

  // Luminous glowing magenta spine ribs & veins
  ctx.strokeStyle = level >= 7 ? pal.rim : pal.inner;
  ctx.lineWidth = level >= 11 ? 1.8 : 1.3;
  // Upper leading edge vein
  ctx.beginPath();
  ctx.moveTo(5, 0);
  ctx.quadraticCurveTo(span * 0.42, -height * 0.86, span * 0.98, -height * 0.56);
  ctx.stroke();

  // Secondary radiating ribs
  const ribTargets: [number, number][] = [
    [span * 0.86, -height * 0.02],
    [span * 0.62, height * 0.18],
    [span * 0.38, height * 0.3],
    [span * 0.74, -height * 0.28],
  ];
  for (let i = 0; i < ribCount; i++) {
    const [tx, ty] = ribTargets[i];
    ctx.beginPath();
    ctx.moveTo(span * 0.26, -height * 0.22);
    ctx.quadraticCurveTo((span * 0.26 + tx) * 0.5, (ty - height * 0.22) * 0.35, tx, ty);
    ctx.stroke();
  }

  // +11..+15 white-hot magenta core & elongated crimson flame tips
  if (level >= 11) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = pal.core;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.quadraticCurveTo(span * 0.28, -height * 0.36, span * 0.52, -height * 0.18);
    ctx.quadraticCurveTo(span * 0.28, height * 0.04, 6, height * 0.06);
    ctx.closePath();
    ctx.fill();

    // Elongated jagged energy-flame tips for +13..+15
    if (level >= 13) {
      const pulse = Math.sin(time * 9) * 3;
      ctx.strokeStyle = pal.rim;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(span * 0.92, -height * 0.52);
      ctx.lineTo(span * 1.18, -height * 0.72 + pulse);
      ctx.moveTo(span * 0.84, 0);
      ctx.lineTo(span * 1.08, height * 0.08 - pulse * 0.7);
      ctx.stroke();
    }
    ctx.restore();
  }

  // +9..+15 lower secondary demon pinions
  if (level >= 9) {
    const lowScale = level >= 15 ? 0.66 : level >= 13 ? 0.56 : 0.44;
    const ls = span * lowScale;
    const lh = height * lowScale;
    ctx.save();
    ctx.translate(4, 6);
    ctx.rotate(0.45);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(ls * 0.5, -lh * 0.25, ls, lh * 0.15);
    ctx.quadraticCurveTo(ls * 0.65, lh * 0.42, ls * 0.52, lh * 0.62);
    ctx.quadraticCurveTo(ls * 0.26, lh * 0.34, 0, lh * 0.22);
    ctx.closePath();
    ctx.fillStyle = pal.mid;
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.strokeStyle = pal.rim;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(2, 2);
    ctx.quadraticCurveTo(ls * 0.5, -lh * 0.1, ls * 0.94, lh * 0.14);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Helper: draws a single side of Angel feathered wings.
 */
function drawAngelSide(
  ctx: CanvasRenderingContext2D,
  span: number,
  level: number,
  pal: WingPalette,
  time: number
): void {
  const rim = level >= 7 ? pal.rim : null;
  const stroke = level >= 3 ? pal.ink : null;

  // Tier 1 (+1..+2): small delicate 2-feather translucent bud
  if (level <= 2) {
    drawAngelFeather(ctx, 4, 0, span, span * 0.28, -0.45, pal.mid, null, pal.rim);
    drawAngelFeather(ctx, 4, 3, span * 0.76, span * 0.24, -0.1, pal.inner, null, null);
    return;
  }

  // Outer primary feather fan (scales from 3 feathers at +3 to 7 sweeping feathers at +15)
  const outerCount =
    level >= 15 ? 7 : level >= 13 ? 6 : level >= 9 ? 5 : level >= 5 ? 4 : 3;

  for (let i = 0; i < outerCount; i++) {
    const t = outerCount > 1 ? i / (outerCount - 1) : 0;
    const angle = -0.68 + t * 0.96;
    const lenFactor = 1.0 - t * 0.34 + (i === 0 && level >= 13 ? 0.14 : 0);
    const fLen = span * lenFactor;
    const fWid = span * (0.19 - t * 0.03);
    const fill = i === 0 && level >= 13 ? pal.core : i % 2 === 0 ? pal.mid : pal.outer;
    drawAngelFeather(ctx, 4, -2 + t * 8, fLen, fWid, angle, fill, stroke, rim);
  }

  // Layer 2 (+5+): golden-ivory inner plumage
  if (level >= 5) {
    const midCount = level >= 13 ? 5 : level >= 9 ? 4 : 3;
    for (let i = 0; i < midCount; i++) {
      const t = midCount > 1 ? i / (midCount - 1) : 0;
      const angle = -0.52 + t * 0.8;
      const fLen = span * (0.72 - t * 0.24);
      const fWid = span * 0.15;
      drawAngelFeather(ctx, 5, 0 + t * 6, fLen, fWid, angle, pal.inner, null, pal.core);
    }
  }

  // Layer 3 (+11+): luminous white-hot radiant core plumage
  if (level >= 11) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.72;
    const coreCount = level >= 15 ? 4 : 3;
    for (let i = 0; i < coreCount; i++) {
      const t = coreCount > 1 ? i / (coreCount - 1) : 0;
      const angle = -0.42 + t * 0.65;
      drawAngelFeather(
        ctx,
        5,
        1 + t * 4,
        span * (0.48 - t * 0.12),
        span * 0.12,
        angle,
        pal.core,
        null,
        null
      );
    }
    ctx.restore();
  }

  // Lower secondary seraph pinions (+9..+15)
  if (level >= 9) {
    const lowCount = level >= 15 ? 4 : level >= 13 ? 3 : 2;
    const lowSpan = span * (level >= 15 ? 0.64 : level >= 13 ? 0.54 : 0.44);
    for (let i = 0; i < lowCount; i++) {
      const t = lowCount > 1 ? i / (lowCount - 1) : 0;
      const angle = 0.48 + t * 0.52;
      const fLen = lowSpan * (1 - t * 0.24);
      drawAngelFeather(
        ctx,
        4,
        6 + t * 4,
        fLen,
        lowSpan * 0.2,
        angle,
        i === 0 ? pal.mid : pal.inner,
        stroke,
        rim
      );
    }
  }

  // +15 elongated golden-white celestial wingtip streamers
  if (level >= 15) {
    const sway = Math.sin(time * 6) * 2.5;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = pal.rim;
    ctx.lineWidth = 2.2;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(span * 0.82, -span * 0.52);
    ctx.quadraticCurveTo(span * 1.02, -span * 0.64 + sway, span * 1.18, -span * 0.56 + sway);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Helper: draws a single side of blazing Fire flame wings.
 */
function drawFireSide(
  ctx: CanvasRenderingContext2D,
  span: number,
  level: number,
  pal: WingPalette,
  time: number
): void {
  const stroke = level >= 3 ? pal.ink : null;

  if (level <= 2) {
    drawFirePlume(ctx, 4, 0, span, span * 0.28, -0.45, time, 0.4, pal.mid, null);
    drawFirePlume(ctx, 4, 3, span * 0.72, span * 0.22, -0.05, time, 1.8, pal.inner, null);
    return;
  }

  // Outer blazing crimson-orange flame feathers
  const outerCount =
    level >= 15 ? 7 : level >= 13 ? 6 : level >= 9 ? 5 : level >= 5 ? 4 : 3;
  for (let i = 0; i < outerCount; i++) {
    const t = outerCount > 1 ? i / (outerCount - 1) : 0;
    const angle = -0.72 + t * 1.02;
    const fLen = span * (1.02 - t * 0.34 + (i === 0 && level >= 13 ? 0.14 : 0));
    const fWid = span * (0.21 - t * 0.03);
    drawFirePlume(
      ctx,
      4,
      -2 + t * 8,
      fLen,
      fWid,
      angle,
      time,
      i * 1.15,
      i % 2 === 0 ? pal.outer : pal.mid,
      stroke
    );
  }

  // Layer 2 (+5+): solar-gold dancing inner flame layer
  if (level >= 5) {
    const midCount = level >= 13 ? 5 : level >= 9 ? 4 : 3;
    for (let i = 0; i < midCount; i++) {
      const t = midCount > 1 ? i / (midCount - 1) : 0;
      const angle = -0.56 + t * 0.84;
      drawFirePlume(
        ctx,
        5,
        0 + t * 6,
        span * (0.76 - t * 0.22),
        span * 0.16,
        angle,
        time * 1.15,
        i * 1.7 + 2.1,
        i === 0 ? pal.inner : pal.mid,
        null
      );
    }
  }

  // Layer 3 (+11+): incandescent white-hot flame core
  if (level >= 11) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.82;
    const coreCount = level >= 15 ? 4 : 3;
    for (let i = 0; i < coreCount; i++) {
      const t = coreCount > 1 ? i / (coreCount - 1) : 0;
      const angle = -0.44 + t * 0.66;
      drawFirePlume(
        ctx,
        5,
        1 + t * 4,
        span * (0.5 - t * 0.12),
        span * 0.13,
        angle,
        time * 1.3,
        i * 2.2,
        pal.core,
        null
      );
    }
    ctx.restore();
  }

  // Lower secondary fire-tail plumes (+9..+15)
  if (level >= 9) {
    const lowCount = level >= 15 ? 4 : level >= 13 ? 3 : 2;
    const lowSpan = span * (level >= 15 ? 0.65 : level >= 13 ? 0.54 : 0.44);
    for (let i = 0; i < lowCount; i++) {
      const t = lowCount > 1 ? i / (lowCount - 1) : 0;
      const angle = 0.46 + t * 0.52;
      drawFirePlume(
        ctx,
        4,
        6 + t * 4,
        lowSpan * (1 - t * 0.24),
        lowSpan * 0.21,
        angle,
        time,
        i * 1.5 + 4.0,
        i === 0 ? pal.mid : pal.inner,
        stroke
      );
    }
  }
}

/**
 * Helper: draws a single side of faceted Glacial Ice crystal wings.
 */
function drawIceSide(
  ctx: CanvasRenderingContext2D,
  span: number,
  level: number,
  pal: WingPalette,
  time: number
): void {
  const stroke = level >= 3 ? pal.ink : null;

  if (level <= 2) {
    drawIceShard(ctx, 4, 0, span, span * 0.24, -0.42, pal.mid, null, pal.core);
    drawIceShard(ctx, 4, 3, span * 0.74, span * 0.2, -0.05, pal.inner, null, pal.core);
    return;
  }

  // Outer crystal pinion fan
  const outerCount =
    level >= 15 ? 7 : level >= 13 ? 6 : level >= 9 ? 5 : level >= 5 ? 4 : 3;
  for (let i = 0; i < outerCount; i++) {
    const t = outerCount > 1 ? i / (outerCount - 1) : 0;
    const angle = -0.68 + t * 0.96;
    const fLen = span * (1.02 - t * 0.32 + (i === 0 && level >= 13 ? 0.14 : 0));
    const fWid = span * (0.17 - t * 0.025);
    drawIceShard(
      ctx,
      4,
      -2 + t * 8,
      fLen,
      fWid,
      angle,
      i % 2 === 0 ? pal.outer : pal.mid,
      stroke,
      pal.core
    );
  }

  // Layer 2 (+5+): frost-aqua inner crystal layer
  if (level >= 5) {
    const midCount = level >= 13 ? 5 : level >= 9 ? 4 : 3;
    for (let i = 0; i < midCount; i++) {
      const t = midCount > 1 ? i / (midCount - 1) : 0;
      const angle = -0.52 + t * 0.78;
      drawIceShard(
        ctx,
        5,
        0 + t * 6,
        span * (0.7 - t * 0.2),
        span * 0.14,
        angle,
        pal.inner,
        null,
        pal.core
      );
    }
  }

  // Layer 3 (+11+): prismatic white-cyan core crystals + floating detached tip shards
  if (level >= 11) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.75;
    for (let i = 0; i < 3; i++) {
      const t = i / 2;
      drawIceShard(
        ctx,
        5,
        1 + t * 4,
        span * (0.46 - t * 0.1),
        span * 0.11,
        -0.4 + t * 0.62,
        pal.core,
        null,
        pal.core
      );
    }
    ctx.restore();

    // Floating detached diamond crystal tips for +13..+15
    if (level >= 13) {
      const floatOff = Math.sin(time * 5.2) * 2.5;
      const tipCount = level >= 15 ? 3 : 2;
      for (let i = 0; i < tipCount; i++) {
        const ang = -0.62 + i * 0.38;
        const dist = span * (1.06 - i * 0.1);
        const cx = Math.cos(ang) * dist + floatOff * 0.4;
        const cy = Math.sin(ang) * dist - 2 + floatOff;
        drawIceShard(ctx, cx, cy, 11, 3.6, ang, pal.core, pal.outer, pal.core);
      }
    }
  }

  // Lower secondary icicle pinions (+9..+15)
  if (level >= 9) {
    const lowCount = level >= 15 ? 4 : level >= 13 ? 3 : 2;
    const lowSpan = span * (level >= 15 ? 0.64 : level >= 13 ? 0.52 : 0.42);
    for (let i = 0; i < lowCount; i++) {
      const t = lowCount > 1 ? i / (lowCount - 1) : 0;
      const angle = 0.48 + t * 0.5;
      drawIceShard(
        ctx,
        4,
        6 + t * 4,
        lowSpan * (1 - t * 0.24),
        lowSpan * 0.18,
        angle,
        i === 0 ? pal.mid : pal.inner,
        stroke,
        pal.core
      );
    }
  }
}

/**
 * Draws the high-tier dorsal halo / crest ring behind the wings (+13..+15).
 */
function drawDorsalHalo(
  ctx: CanvasRenderingContext2D,
  level: number,
  style: WingStyle,
  pal: WingPalette,
  time: number
): void {
  const isLegend = level >= 15;
  const radius = isLegend ? 32 : level >= 14 ? 26 : 22;

  ctx.save();
  ctx.translate(0, -6);
  ctx.globalCompositeOperation = 'lighter';

  // Outer rotating ring
  ctx.save();
  ctx.rotate(time * (isLegend ? 1.15 : 0.8));
  ctx.strokeStyle = pal.rim;
  ctx.lineWidth = isLegend ? 2.4 : 1.7;
  ctx.globalAlpha = isLegend ? 0.82 : 0.58;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  if (style === 'angel') {
    // Celestial 4-point star nodes around golden halo
    const nodes = isLegend ? 8 : 4;
    ctx.fillStyle = pal.core;
    for (let i = 0; i < nodes; i++) {
      const a = (i * Math.PI * 2) / nodes;
      drawSparkleStar(
        ctx,
        Math.cos(a) * radius,
        Math.sin(a) * radius,
        i % 2 === 0 ? (isLegend ? 5.5 : 4.2) : 3.2,
        a
      );
    }
  } else if (style === 'demon') {
    // Jagged dark-crimson arcane sigil spikes
    const spikes = isLegend ? 8 : 6;
    ctx.strokeStyle = pal.rim;
    ctx.fillStyle = pal.inner;
    for (let i = 0; i < spikes; i++) {
      const a = (i * Math.PI * 2) / spikes;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(radius - 2, -2.6);
      ctx.lineTo(radius + (isLegend ? 9 : 6), 0);
      ctx.lineTo(radius - 2, 2.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (style === 'fire') {
    // Solar corona flame rays
    const rays = isLegend ? 12 : 8;
    ctx.fillStyle = pal.inner;
    for (let i = 0; i < rays; i++) {
      const a = (i * Math.PI * 2) / rays;
      const pulse = 1 + Math.sin(time * 8 + i) * 0.22;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(radius - 1, -2.5);
      ctx.lineTo(radius + (isLegend ? 10 : 7) * pulse, 0);
      ctx.lineTo(radius - 1, 2.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else {
    // 6-point crystalline snowflake halo
    const arms = 6;
    ctx.strokeStyle = pal.core;
    ctx.lineWidth = isLegend ? 1.8 : 1.4;
    for (let i = 0; i < arms; i++) {
      const a = (i * Math.PI * 2) / arms;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(radius * 0.62, 0);
      ctx.lineTo(radius + (isLegend ? 9 : 6), 0);
      // Tiny crystal chevron
      ctx.moveTo(radius + 1, 0);
      ctx.lineTo(radius + 4, -3.5);
      ctx.moveTo(radius + 1, 0);
      ctx.lineTo(radius + 4, 3.5);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();

  // +15 counter-rotating inner ornate crest ring
  if (isLegend) {
    ctx.save();
    ctx.rotate(-time * 1.65);
    ctx.strokeStyle = pal.core;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.72;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Draws deterministic orbiting wisps (+11..+15) and rising motes/feathers/sparks (+7..+15).
 */
function drawWingParticles(
  ctx: CanvasRenderingContext2D,
  level: number,
  style: WingStyle,
  pal: WingPalette,
  span: number,
  time: number
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Orbiting rune/starlight wisps (+11..+15)
  if (level >= 11) {
    const orbitCount = level >= 15 ? 6 : level >= 13 ? 4 : 3;
    const rx = span * 0.85;
    const ry = span * 0.42;
    for (let i = 0; i < orbitCount; i++) {
      const a = time * (level >= 15 ? 2.4 : 1.9) + (i * Math.PI * 2) / orbitCount;
      const ox = Math.cos(a) * rx;
      const oy = Math.sin(a) * ry - 6;
      const r = level >= 15 ? 3.8 : 2.8;
      ctx.fillStyle = i % 2 === 0 ? pal.particleA : pal.particleB;
      ctx.globalAlpha = 0.72 + Math.sin(time * 7 + i) * 0.22;
      if (style === 'angel' || style === 'ice') {
        drawSparkleStar(ctx, ox, oy, r * 1.35, time * 2 + i);
      } else {
        ctx.beginPath();
        ctx.arc(ox, oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Rising drifting motes / feathers / cinders / frost (+7..+15)
  if (level >= 7) {
    const count =
      level >= 15 ? 16 : level >= 13 ? 11 : level >= 11 ? 8 : level >= 9 ? 6 : 4;
    const speed = style === 'fire' ? 0.85 : style === 'demon' ? 0.72 : 0.52;

    for (let i = 0; i < count; i++) {
      const seed = i + 1;
      const cycle = (time * speed + hash01(seed * 3.1)) % 1;
      const side = i % 2 === 0 ? 1 : -1;
      const spreadX = (0.2 + hash01(seed * 7.3) * 0.9) * span * side;
      const driftX = Math.sin(time * 3.2 + seed * 2.1) * 7;
      const px = spreadX + driftX;
      const py = 14 - cycle * (span * 0.95 + 18) + (hash01(seed * 5.7) - 0.5) * 14;
      const alpha = Math.sin(cycle * Math.PI) * (level >= 13 ? 0.92 : 0.72);
      const size = (level >= 15 ? 3.6 : 2.6) * (1 - cycle * 0.4);

      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillStyle = i % 2 === 0 ? pal.particleA : pal.particleB;

      if (style === 'angel') {
        // Drifting miniature light feather
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(Math.sin(time * 2.5 + seed) * 0.6 + side * 0.4);
        ctx.beginPath();
        ctx.ellipse(0, 0, size * 1.5, size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (style === 'ice') {
        // Twinkling frost diamond
        drawSparkleStar(ctx, px, py, size * 1.25, time * 1.8 + seed);
      } else if (style === 'demon') {
        // Sharp crimson-magenta ember shard
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(side * 0.35 + cycle * 1.2);
        ctx.beginPath();
        ctx.moveTo(0, -size * 1.4);
        ctx.lineTo(size * 0.65, 0);
        ctx.lineTo(0, size * 1.4);
        ctx.lineTo(-size * 0.65, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        // Blazing rising cinder spark
        ctx.beginPath();
        ctx.arc(px, py, size * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

/**
 * Draws +1 to +15 Specialist Card Wings behind a chibi character.
 *
 * @param ctx    Canvas 2D rendering context
 * @param x      Center X anchor behind hero's back
 * @param y      Center Y anchor behind hero's shoulders
 * @param level  SP upgrade level `0..15` (`0` draws nothing)
 * @param style  Classic wing style (`'angel' | 'demon' | 'fire' | 'ice'`)
 * @param time   Elapsed animation time in seconds
 * @param scale  Optional uniform scale multiplier (default `1`)
 */
export function drawSpWings(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  level: number,
  style: WingStyle,
  time: number,
  scale = 1
): void {
  const lv = Math.max(0, Math.min(15, Math.floor(level)));
  if (lv <= 0 || scale <= 0) return;

  const pal = WING_PALETTES[style] ?? WING_PALETTES.angel;

  // Progressive wingspan per side (px): +1 = 21px -> +8 = 51px -> +15 = 86px
  const span =
    lv === 15
      ? 86
      : 18 + lv * 4.2 + (lv >= 9 ? 3 : 0) + (lv >= 13 ? 4 : 0);

  // Flap amplitude and speed grow subtly more majestic at high tiers
  const flapSpeed = lv >= 11 ? 6.2 : lv >= 5 ? 7.0 : 8.0;
  const flapAmp = lv >= 15 ? 0.24 : lv >= 11 ? 0.21 : lv >= 5 ? 0.17 : 0.12;
  const flap = Math.sin(time * flapSpeed) * flapAmp;
  const hover = Math.sin(time * 4.5) * (lv >= 9 ? 2.0 : 1.2);

  // Base wing alpha: +1..+2 are delicate translucent wisps
  const baseAlpha = lv === 1 ? 0.68 : lv === 2 ? 0.8 : 1.0;

  ctx.save();
  ctx.translate(x, y + hover);
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 1. Soft radiant back aura bloom (scales with upgrade level)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glowR = span * (lv >= 15 ? 1.15 : lv >= 9 ? 0.96 : 0.82);
  const auraGrad = ctx.createRadialGradient(0, -4, 3, 0, -4, glowR);
  auraGrad.addColorStop(0, lv >= 11 ? pal.core : pal.glow);
  auraGrad.addColorStop(0.45, pal.glow);
  auraGrad.addColorStop(1, pal.glowOuter);
  ctx.globalAlpha = lv <= 2 ? 0.35 : lv >= 15 ? 0.82 : 0.42 + lv * 0.025;
  ctx.fillStyle = auraGrad;
  ctx.beginPath();
  ctx.arc(0, -4, glowR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. High-tier dorsal halo / crest ring (+13..+15)
  if (lv >= 13) {
    drawDorsalHalo(ctx, lv, style, pal, time);
  }

  // 3. Left & Right mirrored wings
  ctx.save();
  ctx.globalAlpha = baseAlpha;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.rotate(-0.14 + flap);

    if (style === 'angel') {
      drawAngelSide(ctx, span, lv, pal, time);
    } else if (style === 'demon') {
      drawDemonSide(ctx, span, lv, pal, time);
    } else if (style === 'fire') {
      drawFireSide(ctx, span, lv, pal, time);
    } else {
      drawIceSide(ctx, span, lv, pal, time);
    }

    ctx.restore();
  }
  ctx.restore();

  // 4. Luminous dorsal core burst (+11..+15)
  if (lv >= 11) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const corePulse = 1 + Math.sin(time * 8) * 0.14;
    const coreR = (lv >= 15 ? 13 : lv >= 13 ? 10 : 7.5) * corePulse;
    const cGrad = ctx.createRadialGradient(0, -2, 1, 0, -2, coreR);
    cGrad.addColorStop(0, '#FFFFFF');
    cGrad.addColorStop(0.5, pal.rim);
    cGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.arc(0, -2, coreR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 5. Orbiting wisps & rising elemental particles (+7..+15)
  if (lv >= 7) {
    drawWingParticles(ctx, lv, style, pal, span, time);
  }

  ctx.restore();
}
