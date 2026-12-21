import type {
  ClassId,
  EnemyState,
  PetState,
  PlayerState,
  SpriteRenderState,
} from '../types';
import { CLASSES, ELEMENT_COLORS, ENEMIES, UNIT_PX } from '../game/data';
import { assetRegistry } from './assetRegistry';
import {
  drawSpWings as drawTieredSpWings,
  getDefaultWingStyle,
  type WingStyle,
} from './spWings';

export type { WingStyle } from './spWings';

export const INK = '#1E1B2E';

/**
 * Draws an external PNG / sprite sheet from AssetRegistry if loaded for `key`.
 * Automatically applies anchor alignment, scale, directional flip, 2.5D walk bob,
 * subtle attack lunge, and white hit-flash overlay so static PNGs feel alive in combat.
 */
export function drawExternalSprite(
  ctx: CanvasRenderingContext2D,
  key: string,
  rs: SpriteRenderState
): boolean {
  const entry = assetRegistry.get(key);
  if (!entry) return false;

  const { image, meta } = entry;
  const scale = (meta.scale ?? 1) * (rs.scale ?? 1);
  const bob =
    rs.anim === 'walk'
      ? -Math.abs(Math.sin(rs.animTime * 11)) * 4.5
      : Math.sin(rs.animTime * 2.8) * 1.4;
  const tilt =
    rs.anim === 'walk'
      ? Math.sin(rs.animTime * 11) * 0.045
      : rs.anim === 'attack' || rs.anim === 'cast'
      ? Math.sin(Math.min(1, rs.animTime / 0.24) * Math.PI) * 0.12
      : 0;
  const lunge =
    rs.anim === 'attack'
      ? Math.sin(Math.min(1, rs.animTime / 0.22) * Math.PI) * 5
      : 0;

  ctx.save();
  ctx.translate(rs.x + rs.facing * lunge, rs.y - (rs.z ?? 0) + bob);
  const flip = meta.facingDefault === 'left' ? -rs.facing : rs.facing;
  ctx.scale(flip, 1);
  ctx.rotate(tilt);

  let dw = 0;
  let dh = 0;
  let dx = 0;
  let dy = 0;

  if (meta.frameWidth && meta.frameHeight && meta.rows) {
    const rowSpec = meta.rows[rs.anim] ?? meta.rows.idle ?? { row: 0, frames: 1 };
    const frame = Math.floor(rs.animTime * (meta.fps ?? 10)) % Math.max(1, rowSpec.frames);
    dw = meta.frameWidth * scale;
    dh = meta.frameHeight * scale;
    dx = -dw * (meta.anchorX ?? 0.5);
    dy = -dh * (meta.anchorY ?? 0.88);
    ctx.drawImage(
      image,
      frame * meta.frameWidth,
      rowSpec.row * meta.frameHeight,
      meta.frameWidth,
      meta.frameHeight,
      dx,
      dy,
      dw,
      dh
    );
  } else {
    const targetH = 58 * scale;
    const aspect = image.width / Math.max(1, image.height);
    dw = targetH * aspect;
    dh = targetH;
    dx = -dw * (meta.anchorX ?? 0.5);
    dy = -dh * (meta.anchorY ?? 0.88);
    ctx.drawImage(image, dx, dy, dw, dh);
  }

  // Hit-flash brightness pulse on external sprites
  if ((rs.hitFlash ?? 0) > 0.25) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(0.65, rs.hitFlash ?? 0);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(0, dy + dh * 0.5, dw * 0.36, dh * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  return true;
}

/**
 * Perspective-squashed rotating elemental rune ring under feet during SP Card transformation.
 */
export function drawSpFootAura(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  classId: ClassId,
  time: number,
  scale = 1
): void {
  const primary =
    classId === 'swordsman' ? '#FF7B00' : classId === 'archer' ? '#38BDF8' : '#FFD166';
  const secondary =
    classId === 'swordsman' ? '#FFD166' : classId === 'archer' ? '#E0F2FE' : '#FF4D8D';

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale * 0.52);

  // Soft radial floor glow
  const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 40);
  glow.addColorStop(0, `${primary}55`);
  glow.addColorStop(0.7, `${secondary}22`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 40, 0, Math.PI * 2);
  ctx.fill();

  // Outer rotating rune ring
  ctx.save();
  ctx.rotate(time * 1.8);
  ctx.strokeStyle = primary;
  ctx.lineWidth = 2.8;
  ctx.globalAlpha = 0.88;
  ctx.beginPath();
  ctx.arc(0, 0, 33, 0, Math.PI * 2);
  ctx.stroke();

  // 6 glowing diamond runes on perimeter
  ctx.fillStyle = secondary;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    ctx.save();
    ctx.rotate(a);
    ctx.translate(33, 0);
    ctx.beginPath();
    ctx.moveTo(4.5, 0);
    ctx.lineTo(0, 3);
    ctx.lineTo(-4.5, 0);
    ctx.lineTo(0, -3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Inner counter-rotating dashed arcane ring
  ctx.save();
  ctx.rotate(-time * 2.6);
  ctx.strokeStyle = secondary;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.78;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, 23, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  ctx.restore();
}

/**
 * Radiant multi-feather SP Card Transformation wings rendered behind the character.
 * Checks AssetRegistry for custom wing PNGs first (`wings.flame`, `wings.frost`, `wings.phoenix`, `wings.holy`),
 * otherwise delegates to the procedural +1 to +15 wing renderer in `spWings.ts`.
 */
export function drawSpWings(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  classId: ClassId,
  time: number,
  spUpgrade = 1,
  wingStyle?: WingStyle,
  scale = 1
): void {
  if (spUpgrade <= 0) return;
  const cls = CLASSES[classId];
  const extWings = assetRegistry.get(cls.spWingsKey) ?? assetRegistry.get('wings.holy');
  const hover = Math.sin(time * 5) * 1.5;

  if (extWings) {
    ctx.save();
    ctx.translate(x, y + hover);
    const tierScale = (0.72 + Math.min(15, spUpgrade) * 0.045) * scale;
    const w = 92 * tierScale;
    const h = 68 * tierScale;
    ctx.scale(1 + Math.sin(time * 7.5) * 0.06, 1);
    ctx.drawImage(extWings.image, -w * 0.5, -h * 0.55, w, h);
    ctx.restore();
    return;
  }

  const resolvedStyle = wingStyle ?? getDefaultWingStyle(classId);
  drawTieredSpWings(ctx, x, y, spUpgrade, resolvedStyle, time, scale);
}

/**
 * Helper: Draws expressive anime eyes with specular highlights, periodic blink, and combat brows.
 */
function drawAnimeEyes(
  ctx: CanvasRenderingContext2D,
  eyeY: number,
  irisColor: string,
  time: number,
  determined: boolean,
  spGlow: boolean
): void {
  const blinkCycle = time % 4.2;
  const isBlinking = !determined && blinkCycle > 4.06;

  if (isBlinking) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-3.5, eyeY + 0.5, 2.6, 0.15, Math.PI - 0.15);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(5.5, eyeY + 0.5, 2.6, 0.15, Math.PI - 0.15);
    ctx.stroke();
    return;
  }

  for (const ex of [-3.5, 5.5]) {
    // Dark eye socket
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, 2.5, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Colored lower iris crescent
    ctx.fillStyle = irisColor;
    ctx.beginPath();
    ctx.ellipse(ex, eyeY + 1.1, 1.7, 1.7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pupil dot
    ctx.fillStyle = spGlow ? '#FFFFFF' : INK;
    ctx.beginPath();
    ctx.arc(ex + 0.2, eyeY + 0.3, 0.9, 0, Math.PI * 2);
    ctx.fill();

    // Big upper-left specular highlight
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex - 0.8, eyeY - 1.3, 1.15, 0, Math.PI * 2);
    ctx.fill();

    // Tiny lower-right sparkle
    ctx.beginPath();
    ctx.arc(ex + 0.9, eyeY + 1.4, 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  // Determined angled brows during attack/cast or SP mode
  if (determined || spGlow) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-6.2, eyeY - 4.6);
    ctx.lineTo(-1.2, eyeY - 3.4);
    ctx.moveTo(8.2, eyeY - 4.6);
    ctx.lineTo(3.2, eyeY - 3.4);
    ctx.stroke();
  }
}

/**
 * High-craft procedural anime-chibi hero renderer (~1:1.2 head-to-body ratio).
 */
export function drawChibiHero(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  classId: ClassId,
  facing: 1 | -1,
  anim: string,
  animTime: number,
  spActive: boolean,
  hitFlash = 0,
  weaponUpgrade = 0,
  worldTime = animTime
): void {
  const cls = CLASSES[classId];
  const isWalk = anim === 'walk';
  const isAttack = anim === 'attack' || anim === 'cast';
  const hop = isWalk ? -Math.abs(Math.sin(animTime * 11)) * 4.8 : Math.sin(worldTime * 2.6) * 1.2;
  const breath = isWalk ? 1 : 1 + Math.sin(worldTime * 2.6) * 0.025;
  const lean = isWalk ? 0.06 : isAttack ? 0.11 : 0;
  const swing = isAttack ? Math.sin(Math.min(1, animTime / 0.24) * Math.PI) : 0;
  const trailWave = Math.sin(worldTime * (isWalk ? 12 : 4.2)) * (isWalk ? 4.5 : 2);
  const flash = hitFlash > 0.3;

  ctx.save();
  ctx.translate(x, y + hop);
  ctx.scale(facing, 1);
  ctx.rotate(lean);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;

  // === BACK ACCESSORIES (Scarf tail / Quiver / Cape) ===
  if (classId === 'swordsman') {
    // Flowing crimson scarf trailing behind
    ctx.fillStyle = flash ? '#FFFFFF' : spActive ? '#FF5400' : '#E63946';
    ctx.beginPath();
    ctx.moveTo(-6, -21);
    ctx.quadraticCurveTo(-18, -22 + trailWave * 0.6, -24, -14 + trailWave);
    ctx.lineTo(-19, -10 + trailWave);
    ctx.quadraticCurveTo(-14, -16 + trailWave * 0.5, -5, -16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (classId === 'archer') {
    // Leather arrow quiver on back
    ctx.save();
    ctx.translate(-9, -19);
    ctx.rotate(-0.35);
    ctx.fillStyle = '#92400E';
    ctx.beginPath();
    ctx.roundRect(-3.5, -6, 7, 15, 2.5);
    ctx.fill();
    ctx.stroke();
    // White/cyan arrow fletching peeking out
    ctx.fillStyle = spActive ? '#7DD3FC' : '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(-2, -6);
    ctx.lineTo(-4, -11);
    ctx.lineTo(0, -9);
    ctx.lineTo(2, -12);
    ctx.lineTo(4, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Swaying golden ponytail behind head
    ctx.fillStyle = flash ? '#FFFFFF' : spActive ? '#E0F2FE' : '#F4C95D';
    ctx.beginPath();
    ctx.moveTo(-10, -34);
    ctx.quadraticCurveTo(-19, -31 + trailWave * 0.5, -16, -20 + trailWave);
    ctx.quadraticCurveTo(-10, -23 + trailWave * 0.4, -8, -31);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Mage billowing sapphire/crimson back cape
    ctx.fillStyle = flash ? '#FFFFFF' : spActive ? '#B91C1C' : '#1D4ED8';
    ctx.beginPath();
    ctx.moveTo(-8, -21);
    ctx.quadraticCurveTo(-16, -12 + trailWave * 0.5, -18, -4 + trailWave * 0.7);
    ctx.lineTo(-4, -5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // === BOOTS / FEET ===
  const stride = isWalk ? Math.sin(animTime * 11) * 5.2 : 0;
  const bootCol = classId === 'archer' ? '#78350F' : '#334155';
  ctx.fillStyle = bootCol;
  ctx.beginPath();
  ctx.ellipse(-4.5 + stride, -3, 5, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(5 - stride, -3, 5, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // === BODY / TUNIC / ARMOR ===
  ctx.save();
  ctx.scale(1, breath);
  const bodyPrimary = flash
    ? '#FFFFFF'
    : spActive
    ? classId === 'swordsman'
      ? '#DC2626'
      : classId === 'archer'
      ? '#0284C7'
      : '#DC2626'
    : cls.themeColor;

  ctx.fillStyle = bodyPrimary;
  ctx.beginPath();
  ctx.moveTo(-9, -23);
  ctx.lineTo(9, -23);
  ctx.lineTo(11, -5);
  ctx.quadraticCurveTo(0, -3, -11, -5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Class outfit details
  if (classId === 'swordsman') {
    // Steel chestplate & pauldrons
    ctx.fillStyle = flash ? '#FFFFFF' : spActive ? '#FEF3C7' : '#CBD5E1';
    ctx.beginPath();
    ctx.roundRect(-7, -21, 14, 10, 3);
    ctx.fill();
    ctx.stroke();
    // Shoulder pauldrons
    ctx.fillStyle = spActive ? '#F5C542' : '#94A3B8';
    ctx.beginPath();
    ctx.arc(-9.5, -20, 4.2, 0, Math.PI * 2);
    ctx.arc(9.5, -20, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Neck scarf wrap
    ctx.fillStyle = spActive ? '#FF7B00' : '#E63946';
    ctx.beginPath();
    ctx.roundRect(-8, -24, 16, 4.5, 2);
    ctx.fill();
    ctx.stroke();
  } else if (classId === 'archer') {
    // Cream tunic trim & leather belt
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(-2.5, -22, 5, 16);
    ctx.fillStyle = '#92400E';
    ctx.fillRect(-10, -12, 20, 3.5);
    ctx.fillStyle = '#F5C542';
    ctx.fillRect(-2.5, -12.5, 5, 4.5);
  } else {
    // Mage cream robe panel + golden hem trim
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(-4, -22);
    ctx.lineTo(4, -22);
    ctx.lineTo(6, -5);
    ctx.lineTo(-6, -5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#F5C542';
    ctx.fillRect(-10, -8, 20, 2.5);
    // Gold ribbon gem at collar
    ctx.fillStyle = spActive ? '#FF5400' : '#38BDF8';
    ctx.beginPath();
    ctx.arc(0, -21, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // === CHIBI HEAD (~1:1.2 ratio) ===
  ctx.fillStyle = flash ? '#FFFFFF' : '#FFE3C8';
  ctx.beginPath();
  ctx.ellipse(0, -34.5, 13.2, 12.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cute rosy anime blush
  if (!flash) {
    ctx.fillStyle = 'rgba(255, 125, 150, 0.48)';
    ctx.beginPath();
    ctx.ellipse(-6.5, -31, 2.7, 1.5, 0, 0, Math.PI * 2);
    ctx.ellipse(7.8, -31, 2.7, 1.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Expressive anime eyes
    const irisCol = spActive ? cls.spColor : cls.themeColor;
    drawAnimeEyes(ctx, -34, irisCol, worldTime, isAttack, spActive);

    // Tiny cute mouth (cheerful smile / battle shout on attack)
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    if (isAttack) {
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.ellipse(1.2, -28.5, 2, 1.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(1.2, -29.5, 2, 0.25, Math.PI - 0.25);
      ctx.stroke();
    }
  }

  // === HAIR / HOOD / WIZARD HAT ===
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;

  if (classId === 'swordsman') {
    // Spiky crimson-auburn anime hair + animated ahoge tuft
    const hairCol = flash ? '#FFFFFF' : spActive ? '#FF5400' : '#D64550';
    const ahoge = Math.sin(worldTime * 6) * 2;
    ctx.fillStyle = hairCol;
    ctx.beginPath();
    ctx.moveTo(-14, -35);
    ctx.lineTo(-14, -44);
    ctx.lineTo(-8, -50);
    ctx.lineTo(-2, -45);
    ctx.lineTo(4 + ahoge * 0.4, -53);
    ctx.lineTo(8, -45);
    ctx.lineTo(14, -43);
    ctx.lineTo(13, -34);
    ctx.lineTo(9, -39);
    ctx.lineTo(4, -36);
    ctx.lineTo(-1, -40);
    ctx.lineTo(-6, -36);
    ctx.lineTo(-10, -39);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Anime hair specular sheen arc
    if (!flash) {
      ctx.strokeStyle = spActive ? '#FFE066' : '#FCA5A5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -37, 8.5, -Math.PI * 0.78, -Math.PI * 0.28);
      ctx.stroke();
    }
  } else if (classId === 'archer') {
    // Golden bangs peeking beneath hood
    ctx.fillStyle = flash ? '#FFFFFF' : spActive ? '#E0F2FE' : '#F4C95D';
    ctx.beginPath();
    ctx.moveTo(-11, -37);
    ctx.lineTo(-6, -34);
    ctx.lineTo(-1, -38);
    ctx.lineTo(4, -34);
    ctx.lineTo(10, -37);
    ctx.lineTo(8, -42);
    ctx.lineTo(-8, -42);
    ctx.closePath();
    ctx.fill();

    // Emerald Ranger Hood
    ctx.fillStyle = flash ? '#FFFFFF' : spActive ? '#0284C7' : '#1E9E89';
    ctx.beginPath();
    ctx.arc(0, -36.5, 14.5, Math.PI * 0.96, Math.PI * 2.04);
    ctx.quadraticCurveTo(10, -40, 0, -41.5);
    ctx.quadraticCurveTo(-10, -40, -14.5, -36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hood gold trim leaf accent
    ctx.fillStyle = '#F5C542';
    ctx.beginPath();
    ctx.ellipse(-9, -45, 4, 2, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // Silver-lavender bangs
    ctx.fillStyle = flash ? '#FFFFFF' : '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(-12, -36);
    ctx.lineTo(-7, -33);
    ctx.lineTo(-1, -38);
    ctx.lineTo(5, -33);
    ctx.lineTo(11, -36);
    ctx.lineTo(9, -42);
    ctx.lineTo(-9, -42);
    ctx.closePath();
    ctx.fill();

    // Iconic pointed Wizard Hat with animated swaying tip & gold star band
    const hatCol = flash ? '#FFFFFF' : spActive ? '#DC2626' : '#2563EB';
    const hatTipSway = Math.sin(worldTime * 4.5) * 2.5;
    ctx.fillStyle = hatCol;
    // Brim
    ctx.beginPath();
    ctx.ellipse(0, -42.5, 18.5, 4.8, -0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Pointed bent cone
    ctx.beginPath();
    ctx.moveTo(-11.5, -43);
    ctx.quadraticCurveTo(-4, -55, -2 + hatTipSway, -63);
    ctx.quadraticCurveTo(6, -54, 11.5, -43);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Gold ribbon band
    ctx.fillStyle = '#F5C542';
    ctx.beginPath();
    ctx.roundRect(-9.5, -46.5, 19, 3.6, 1.5);
    ctx.fill();
    ctx.stroke();
    // Tiny star buckle on hat
    ctx.fillStyle = '#FFFBEB';
    ctx.beginPath();
    ctx.arc(3, -44.7, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // === WEAPON ===
  ctx.save();
  ctx.translate(9.5, -15);
  const baseRot = classId === 'swordsman' ? -0.45 : classId === 'archer' ? 0 : -0.25;
  ctx.rotate(baseRot + swing * (classId === 'swordsman' ? 1.65 : classId === 'mage' ? 0.85 : 0.2));

  if (weaponUpgrade >= 5 || spActive) {
    ctx.shadowColor = spActive ? cls.spColor : weaponUpgrade >= 7 ? '#FDE047' : '#38BDF8';
    ctx.shadowBlur = spActive ? 14 : 9;
  }

  if (classId === 'swordsman') {
    // Oversized Chibi Greatsword
    ctx.fillStyle = spActive ? '#FF9F1C' : '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(0, -3);
    ctx.lineTo(24, -5.5);
    ctx.lineTo(30, 0);
    ctx.lineTo(24, 5.5);
    ctx.lineTo(0, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Gleaming fuller ridge
    ctx.strokeStyle = spActive ? '#FFF7CC' : '#FFFFFF';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(24, 0);
    ctx.stroke();
    // Gold crossguard
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.fillStyle = '#F5C542';
    ctx.beginPath();
    ctx.roundRect(-2.5, -7.5, 4.5, 15, 2);
    ctx.fill();
    ctx.stroke();
  } else if (classId === 'archer') {
    // Curved Elven Recurve Bow
    ctx.strokeStyle = spActive ? '#38BDF8' : '#B45309';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(1, 0, 14.5, -1.15, 1.15);
    ctx.stroke();
    // Glowing bowstring (pulls back on attack)
    const pull = swing * 7;
    ctx.strokeStyle = spActive ? '#E0F2FE' : '#F8FAFC';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(7, -13);
    ctx.lineTo(7 - pull, 0);
    ctx.lineTo(7, 13);
    ctx.stroke();
    // Nocked arrow
    ctx.strokeStyle = spActive ? '#7DD3FC' : '#FDE047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(7 - pull, 0);
    ctx.lineTo(22 - pull * 0.4, 0);
    ctx.stroke();
  } else {
    // Ornate Crystal Staff
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(-2, 11);
    ctx.lineTo(6, -18);
    ctx.stroke();
    // Gold cradle
    ctx.strokeStyle = '#F5C542';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(7, -21, 6.5, 0.2, Math.PI - 0.2);
    ctx.stroke();
    // Floating Glowing Crystal Gem
    const gemPulse = 1 + Math.sin(worldTime * 7) * 0.12;
    ctx.fillStyle = spActive ? '#FF5400' : '#38BDF8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(7, -28 * gemPulse + 5 * (gemPulse - 1));
    ctx.lineTo(12, -22);
    ctx.lineTo(7, -16);
    ctx.lineTo(2, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Gem highlight
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(5.8, -23.5, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();
}

/**
 * Renders the Player (SP wings behind -> External PNG or procedural Chibi -> Shield -> Orbiting Fairy).
 */
export function drawPlayerSprite(
  ctx: CanvasRenderingContext2D,
  p: PlayerState,
  time: number,
  spUpgrade?: number,
  wingStyle?: WingStyle
): void {
  const px = p.x * UNIT_PX;
  const py = p.y * UNIT_PX;
  const pExt = p as PlayerState & { spUpgrade?: number; wingStyle?: WingStyle };
  const resolvedUpgrade = spUpgrade ?? pExt.spUpgrade ?? 1;
  const resolvedStyle = wingStyle ?? pExt.wingStyle ?? getDefaultWingStyle(p.classId);

  // SP Wings behind hero
  if (p.spActive && resolvedUpgrade > 0) {
    drawSpWings(
      ctx,
      px,
      py - 24 - p.z * UNIT_PX,
      p.classId,
      time,
      resolvedUpgrade,
      resolvedStyle
    );
  }

  const rs: SpriteRenderState = {
    x: px,
    y: py,
    z: p.z * UNIT_PX,
    facing: p.facing,
    anim: p.anim,
    animTime: p.animTime,
    hitFlash: p.hitFlash,
    spActive: p.spActive,
    upgradeLevel: p.equipment.weapon.upgradeLevel,
  };

  // External asset override priority: sp.<class> (when SP active) -> player.<class> -> procedural
  const drawnExternal =
    (p.spActive && drawExternalSprite(ctx, `sp.${p.classId}`, rs)) ||
    drawExternalSprite(ctx, `player.${p.classId}`, rs);

  if (!drawnExternal) {
    drawChibiHero(
      ctx,
      px,
      py - p.z * UNIT_PX,
      p.classId,
      p.facing,
      p.anim,
      p.animTime,
      p.spActive,
      p.hitFlash,
      p.equipment.weapon.upgradeLevel,
      time
    );
  }

  // Mana / Elemental Shield Bubble
  if (p.shield > 0) {
    ctx.save();
    ctx.strokeStyle = p.spActive ? '#FF9F1C' : '#60A5FA';
    ctx.lineWidth = 2.4;
    ctx.fillStyle = p.spActive ? 'rgba(255, 159, 28, 0.14)' : 'rgba(96, 165, 250, 0.16)';
    ctx.beginPath();
    ctx.arc(px, py - 24, 29 + Math.sin(time * 6) * 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Orbiting Elemental Fairy with tiny translucent fairy wings
  const fx = px - p.facing * 25 + Math.cos(time * 3.4) * 5;
  const fy = py - 46 + Math.sin(time * 4.6) * 5;
  const fCol = ELEMENT_COLORS[p.stats.fairyElement];
  ctx.save();
  ctx.translate(fx, fy);
  const wFlap = Math.sin(time * 16) * 0.35;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.ellipse(-6, -2, 5.5, 2.8, -0.4 + wFlap, 0, Math.PI * 2);
  ctx.ellipse(6, -2, 5.5, 2.8, 0.4 - wFlap, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = fCol;
  ctx.shadowColor = fCol;
  ctx.shadowBlur = 11;
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(-1.8, -1.8, 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export const drawChibiPlayer = drawPlayerSprite;

/**
 * Renders the adorable NosMate companion pet (Woolly Ram / Baby Fox), checking AssetRegistry first.
 */
export function drawPetSprite(
  ctx: CanvasRenderingContext2D,
  pet: PetState,
  time: number
): void {
  const px = pet.x * UNIT_PX;
  const py = pet.y * UNIT_PX;

  const drawnExternal = drawExternalSprite(ctx, `pet.${pet.petType}`, {
    x: px,
    y: py,
    facing: pet.facing,
    anim: pet.anim,
    animTime: pet.animTime,
    scale: 0.72,
    hitFlash: pet.hitFlash,
  });

  if (!drawnExternal) {
    const isWalk = pet.anim === 'walk';
    const hop = pet.ko ? 0 : -Math.abs(Math.sin(pet.animTime * (isWalk ? 12 : 5))) * (isWalk ? 4.5 : 2);
    const flash = pet.hitFlash > 0.3;

    ctx.save();
    ctx.translate(px, py + hop);
    ctx.scale(pet.facing, 1);
    ctx.globalAlpha = pet.ko ? 0.5 : 1;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;

    if (pet.petType === 'woolly') {
      // Tiny hooves
      const stride = isWalk ? Math.sin(pet.animTime * 12) * 3 : 0;
      ctx.fillStyle = '#475569';
      ctx.fillRect(-7 + stride, -5, 3.5, 5);
      ctx.fillRect(3 - stride, -5, 3.5, 5);

      // Cloud-puff woolly fleece body
      ctx.fillStyle = flash ? '#FFFFFF' : '#FFFDF5';
      const puffs: [number, number, number][] = [
        [-6, -13, 8],
        [2, -14, 9],
        [-2, -19, 8],
        [-8, -17, 6.5],
      ];
      ctx.beginPath();
      for (const [cx, cy, cr] of puffs) {
        ctx.moveTo(cx + cr, cy);
        ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      }
      ctx.fill();
      // Outer fleece silhouette stroke
      ctx.beginPath();
      ctx.ellipse(-2, -14, 13, 10.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Cute warm face
      ctx.fillStyle = flash ? '#FFFFFF' : '#FFE3C8';
      ctx.beginPath();
      ctx.ellipse(9, -15, 7.2, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Fluffy forehead wool tuft
      ctx.fillStyle = '#FFFDF5';
      ctx.beginPath();
      ctx.arc(8, -21, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Curled golden horns
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(5, -21, 4.2, Math.PI * 0.85, Math.PI * 1.95);
      ctx.stroke();

      // Sparkling eye + rosy cheek
      ctx.fillStyle = 'rgba(255, 130, 150, 0.5)';
      ctx.beginPath();
      ctx.ellipse(12, -13, 2, 1.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(11.5, -16, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(11, -16.8, 0.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Adorable Baby Fox
      const wag = Math.sin(time * 9) * 0.25;
      // Oversized fluffy wagging tail
      ctx.save();
      ctx.translate(-10, -12);
      ctx.rotate(-0.35 + wag);
      ctx.fillStyle = flash ? '#FFFFFF' : '#F59E0B';
      ctx.beginPath();
      ctx.ellipse(-6, -2, 9, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFBEB';
      ctx.beginPath();
      ctx.ellipse(-12, -2, 3.8, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Little paws
      const stride = isWalk ? Math.sin(pet.animTime * 12) * 3 : 0;
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-6 + stride, -5, 3.5, 5);
      ctx.fillRect(4 - stride, -5, 3.5, 5);

      // Fox body
      ctx.fillStyle = flash ? '#FFFFFF' : '#F59E0B';
      ctx.beginPath();
      ctx.ellipse(0, -12, 11.5, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Cream chest fluff
      ctx.fillStyle = '#FFFBEB';
      ctx.beginPath();
      ctx.ellipse(6, -11, 5, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pointed ears with peach inner
      ctx.fillStyle = flash ? '#FFFFFF' : '#F59E0B';
      ctx.beginPath();
      ctx.moveTo(2, -19);
      ctx.lineTo(5, -29);
      ctx.lineTo(10, -19);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FDBA74';
      ctx.beginPath();
      ctx.moveTo(4.2, -20);
      ctx.lineTo(5.6, -25.5);
      ctx.lineTo(8.2, -20);
      ctx.closePath();
      ctx.fill();

      // Cute anime eye + nose
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(8.5, -14.5, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(8, -15.3, 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(12.2, -12.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // KO Timer or Happy Emote Bubble
  if (pet.ko) {
    ctx.save();
    ctx.font = 'bold 11px Nunito, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FBBF24';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    const txt = `KO (${Math.ceil(pet.reviveTimer)}s)`;
    ctx.strokeText(txt, px, py - 32);
    ctx.fillText(txt, px, py - 32);
    ctx.restore();
  } else if (pet.emoteTimer > 0) {
    ctx.save();
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FB7185';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    const ey = py - 35 - Math.sin(time * 7) * 2.5;
    ctx.strokeText(pet.emoteText, px, ey);
    ctx.fillText(pet.emoteText, px, ey);
    ctx.restore();
  }
}

/**
 * Renders the 4 distinct enemies + towering Dark Kenko Warlord Raid Boss.
 * Checks AssetRegistry first for external PNG/sprite sheet overrides.
 */
export function drawEnemySprite(
  ctx: CanvasRenderingContext2D,
  e: EnemyState,
  highlighted: boolean,
  time: number
): void {
  const px = e.x * UNIT_PX;
  const py = e.y * UNIT_PX;
  const def = ENEMIES[e.enemyId];

  // Target selection ring
  if (highlighted) {
    ctx.save();
    ctx.strokeStyle = '#FF2E4C';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(px, py + 2, 22 * e.scale, 11 * e.scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Boss dark-amethyst / Phase 2 crimson aura ring under feet
  if (e.isBoss) {
    ctx.save();
    ctx.translate(px, py + 2);
    ctx.scale(1, 0.52);
    const auraCol = e.enraged ? '#FF2E4C' : '#B550FF';
    const pulse = 54 + Math.sin(time * (e.enraged ? 9 : 4)) * 5;
    const g = ctx.createRadialGradient(0, 0, 12, 0, 0, pulse);
    g.addColorStop(0, `${auraCol}44`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(time * (e.enraged ? 2.4 : 1.1));
    ctx.strokeStyle = auraCol;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.72;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // External sprite override priority
  const drawnExternal = drawExternalSprite(ctx, e.assetKey, {
    x: px,
    y: py,
    facing: e.facing,
    anim: e.anim,
    animTime: e.animTime,
    scale: e.scale,
    hitFlash: e.hitFlash,
    enraged: e.enraged,
  });

  if (!drawnExternal) {
    const isWalk = e.anim === 'walk';
    const isAtk = e.anim === 'attack' || e.anim === 'cast';
    const hop = isWalk ? -Math.abs(Math.sin(e.animTime * 9.5)) * 4.5 : Math.sin(time * 3 + e.x) * 1.4;
    const squash = isWalk ? 1 + Math.sin(e.animTime * 19) * 0.06 : 1;
    const flash = e.hitFlash > 0.3;

    ctx.save();
    ctx.translate(px, py + hop);
    ctx.scale(e.facing * e.scale * (2 - squash), e.scale * squash);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.2, 2 / e.scale);

    if (e.enemyId === 'seedle') {
      // Plump emerald sprout-slime with glossy highlight & bouncy leaves
      const leafSway = Math.sin(time * 7 + e.x) * 0.2;
      ctx.fillStyle = flash ? '#FFFFFF' : def.color;
      ctx.beginPath();
      ctx.ellipse(0, -13, 15.5, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Glossy anime slime shine
      if (!flash) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.beginPath();
        ctx.ellipse(-5, -19, 4.5, 2.2, -0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      // Two-leaf sprout
      ctx.save();
      ctx.translate(0, -25);
      ctx.rotate(leafSway);
      ctx.fillStyle = '#3B9E24';
      ctx.beginPath();
      ctx.ellipse(-6, -4, 6.5, 3.2, -0.5, 0, Math.PI * 2);
      ctx.ellipse(6, -4, 6.5, 3.2, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      // Cheeky eyes + blush
      ctx.fillStyle = 'rgba(255, 130, 150, 0.5)';
      ctx.beginPath();
      ctx.ellipse(1, -11, 2.2, 1.2, 0, 0, Math.PI * 2);
      ctx.ellipse(12, -11, 2.2, 1.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(4, -14.5, 2, 2.6, 0, 0, Math.PI * 2);
      ctx.ellipse(10.5, -14.5, 2, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(3.5, -15.5, 0.85, 0, Math.PI * 2);
      ctx.arc(10, -15.5, 0.85, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.enemyId === 'wild_fox') {
      // Sleek fiery-russet wild woodland fox
      const wag = Math.sin(time * 10 + e.y) * 0.22;
      ctx.save();
      ctx.translate(-12, -13);
      ctx.rotate(-0.3 + wag);
      ctx.fillStyle = flash ? '#FFFFFF' : def.color;
      ctx.beginPath();
      ctx.ellipse(-6, -2, 10, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.ellipse(-13, -2, 4, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = flash ? '#FFFFFF' : def.color;
      ctx.beginPath();
      ctx.ellipse(0, -13, 15.5, 10.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Pointed ears
      ctx.beginPath();
      ctx.moveTo(3, -21);
      ctx.lineTo(8, -32);
      ctx.lineTo(13, -20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Fierce amber eyes
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(7, -15, 2.2, 2.4, 0, 0, Math.PI * 2);
      ctx.ellipse(12.5, -15, 2, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(7, -15, 1.1, 0, Math.PI * 2);
      ctx.arc(12.5, -15, 1.1, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.enemyId === 'mandra') {
      // Leafy root imp with crimson spotted cap
      ctx.fillStyle = flash ? '#FFFFFF' : def.color;
      ctx.beginPath();
      ctx.ellipse(0, -12, 11.5, 11.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Green leafy collar
      ctx.fillStyle = '#4ADE80';
      ctx.beginPath();
      ctx.ellipse(0, -21, 13, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Spotted crimson cap
      ctx.fillStyle = flash ? '#FFFFFF' : def.accentColor;
      ctx.beginPath();
      ctx.arc(0, -22, 15, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (!flash) {
        ctx.fillStyle = '#FFF1F2';
        ctx.beginPath();
        ctx.arc(-6, -29, 2.6, 0, Math.PI * 2);
        ctx.arc(5, -31, 3, 0, Math.PI * 2);
        ctx.arc(9, -25, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      // Wide eyes + shrieking mouth on cast
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(3.5, -13, 2.1, 0, Math.PI * 2);
      ctx.arc(9.5, -13, 2.1, 0, Math.PI * 2);
      ctx.fill();
      if (isAtk) {
        ctx.fillStyle = '#991B1B';
        ctx.beginPath();
        ctx.arc(6.5, -8, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (e.enemyId === 'stone_boing') {
      // Chunky mossy stone golem with glowing cyan rune crack
      ctx.fillStyle = flash ? '#FFFFFF' : def.color;
      ctx.beginPath();
      ctx.roundRect(-16, -33, 32, 31, 8);
      ctx.fill();
      ctx.stroke();
      // Lush moss cap
      ctx.fillStyle = '#4ADE80';
      ctx.beginPath();
      ctx.roundRect(-14, -34, 28, 7.5, 4);
      ctx.fill();
      ctx.stroke();
      // Glowing rune crack on chest
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-4, -14);
      ctx.lineTo(1, -9);
      ctx.lineTo(-2, -4);
      ctx.stroke();
      // Heavy stomping fist
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.2, 2 / e.scale);
      ctx.fillStyle = '#64748B';
      ctx.beginPath();
      ctx.arc(17, isAtk ? -10 : -16, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Glowing amber eyes
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(4, -21, 2.6, 0, Math.PI * 2);
      ctx.arc(11, -21, 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // === RAID BOSS: DARK KENKO WARLORD ===
      const capeWave = Math.sin(time * 6) * 3;
      const bladeSwing = isAtk ? Math.sin(Math.min(1, e.animTime / 0.35) * Math.PI) * 0.9 : 0;

      // Billowing royal-violet / crimson tattered cape
      ctx.fillStyle = flash ? '#FFFFFF' : e.enraged ? '#7F1D1D' : '#3B0764';
      ctx.beginPath();
      ctx.moveTo(-14, -36);
      ctx.quadraticCurveTo(-28, -18 + capeWave, -24, -2 + capeWave);
      ctx.lineTo(-12, -7);
      ctx.lineTo(-6, -2);
      ctx.lineTo(6, -6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Armored torso
      ctx.fillStyle = flash ? '#FFFFFF' : '#2E1065';
      ctx.beginPath();
      ctx.roundRect(-16, -34, 32, 30, 8);
      ctx.fill();
      ctx.stroke();

      // Gold-trimmed chest plate & spiked pauldrons
      ctx.fillStyle = e.enraged ? '#EF4444' : '#F5C542';
      ctx.fillRect(-5, -31, 10, 20);
      ctx.fillStyle = '#1E1B2E';
      ctx.beginPath();
      ctx.arc(-17, -29, 7, 0, Math.PI * 2);
      ctx.arc(17, -29, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Head + Horned Obsidian-Gold Crown
      ctx.fillStyle = flash ? '#FFFFFF' : '#3B1D5E';
      ctx.beginPath();
      ctx.ellipse(0, -40, 14, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Floating obsidian-gold horned crown
      ctx.fillStyle = '#1E1B2E';
      ctx.beginPath();
      ctx.moveTo(-14, -44);
      ctx.lineTo(-24, -60);
      ctx.lineTo(-8, -48);
      ctx.lineTo(0, -56);
      ctx.lineTo(8, -48);
      ctx.lineTo(24, -60);
      ctx.lineTo(14, -44);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Gold crown gem
      ctx.fillStyle = e.enraged ? '#FF2E4C' : '#F5C542';
      ctx.beginPath();
      ctx.arc(0, -48, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Glowing Warlord eyes
      ctx.fillStyle = e.enraged ? '#FF2E4C' : '#E879F9';
      ctx.shadowColor = e.enraged ? '#FF2E4C' : '#B550FF';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.ellipse(-4, -39, 3, 2, 0.25, 0, Math.PI * 2);
      ctx.ellipse(6, -39, 3, 2, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Dual Dark Runed Blades
      for (const [bx, by, rotSign] of [
        [18, -22, 1],
        [-18, -20, -1],
      ] as [number, number, number][]) {
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(rotSign * (-0.35 + bladeSwing));
        ctx.fillStyle = e.enraged ? '#FF2E4C' : '#B550FF';
        ctx.beginPath();
        ctx.moveTo(0, -3);
        ctx.lineTo(24 * rotSign, -7);
        ctx.lineTo(28 * rotSign, 0);
        ctx.lineTo(22 * rotSign, 5);
        ctx.lineTo(0, 3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  // Status Indicators: Stun/Freeze halo & Burn flames
  if (e.stunTimer > 0) {
    ctx.save();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(px, py - 38 * e.scale, 15, 5.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const a = time * 5 + (i * Math.PI * 2) / 3;
      ctx.fillStyle = '#E0F2FE';
      ctx.beginPath();
      ctx.arc(px + Math.cos(a) * 15, py - 38 * e.scale + Math.sin(a) * 5.5, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (e.burnTimer > 0) {
    ctx.save();
    ctx.fillStyle = '#FF7B00';
    ctx.globalAlpha = 0.78;
    const fy = py - 24 * e.scale - Math.abs(Math.sin(time * 12 + e.x)) * 7;
    ctx.beginPath();
    ctx.arc(px + Math.sin(time * 9) * 8, fy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
