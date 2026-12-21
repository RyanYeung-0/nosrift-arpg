import type { GameState, LootDrop, PropObj } from '../types';
import { RARITY_BY_TIER, UNIT_PX } from '../game/data';
import { assetRegistry } from './assetRegistry';
import { drawSpFootAura, INK } from './chibiSprites';

/**
 * LAYER 1: Lush NosVille Meadow / Ancient Ruins / Boss Sanctum Ground Layer.
 * Always checks AssetRegistry for external tile textures (`tile.grass`, `tile.ts_floor`, `tile.cobble`) first.
 */
export function drawGroundLayer(ctx: CanvasRenderingContext2D, state: GameState): void {
  const room = state.room;
  const wPx = room.width * UNIT_PX;
  const hPx = room.height * UNIT_PX;
  const tileSize = UNIT_PX * 1.5;

  const tileKey = room.theme === 'meadow' ? 'tile.grass' : 'tile.ts_floor';
  const customTile = assetRegistry.get(tileKey);

  // Base biome fill
  if (room.theme === 'meadow') {
    ctx.fillStyle = '#6CC551';
  } else if (room.theme === 'ruins') {
    ctx.fillStyle = '#475275';
  } else {
    ctx.fillStyle = '#2A2F4F';
  }
  ctx.fillRect(0, 0, wPx, hPx);

  const cols = Math.ceil(wPx / tileSize);
  const rows = Math.ceil(hPx / tileSize);
  const wind = Math.sin(state.time * 2.4) * 2.2;

  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      const dx = tx * tileSize;
      const dy = ty * tileSize;
      const seed = ((tx * 73856093) ^ (ty * 19349663)) >>> 0;

      if (customTile) {
        ctx.drawImage(customTile.image, dx, dy, tileSize, tileSize);
        continue;
      }

      if (room.theme === 'meadow') {
        // Warm sunlit dappled grass patches
        if ((seed & 7) === 0) {
          ctx.fillStyle = 'rgba(142, 224, 100, 0.36)';
          ctx.beginPath();
          ctx.ellipse(
            dx + tileSize * 0.5,
            dy + tileSize * 0.5,
            tileSize * 0.44,
            tileSize * 0.3,
            (seed % 5) * 0.2,
            0,
            Math.PI * 2
          );
          ctx.fill();
        } else if ((seed & 15) === 3) {
          ctx.fillStyle = 'rgba(76, 163, 62, 0.2)';
          ctx.beginPath();
          ctx.ellipse(dx + tileSize * 0.4, dy + tileSize * 0.6, tileSize * 0.32, tileSize * 0.22, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Gently swaying NosVille grass blade tufts
        if ((seed & 3) === 1) {
          const gx = dx + ((seed >>> 4) % 42) + 12;
          const gy = dy + ((seed >>> 8) % 42) + 12;
          ctx.strokeStyle = '#489F3B';
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(gx, gy);
          ctx.lineTo(gx - 3 + wind * 0.5, gy - 7.5);
          ctx.moveTo(gx, gy);
          ctx.lineTo(gx + 3.5 + wind * 0.6, gy - 6.5);
          ctx.stroke();
        }
      } else {
        // Ancient Ruins / Boss Sanctum beveled flagstones
        const isSanctum = room.theme === 'sanctum';
        ctx.strokeStyle = isSanctum ? 'rgba(168, 85, 247, 0.22)' : 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(dx + 2, dy + 2, tileSize - 4, tileSize - 4);

        // Subtle inner stone bevel highlight
        ctx.strokeStyle = isSanctum ? 'rgba(255, 255, 255, 0.04)' : 'rgba(255, 255, 255, 0.06)';
        ctx.beginPath();
        ctx.moveTo(dx + 4, dy + tileSize - 4);
        ctx.lineTo(dx + 4, dy + 4);
        ctx.lineTo(dx + tileSize - 4, dy + 4);
        ctx.stroke();

        // Carved glowing floor rune on occasional tiles
        if ((seed & 15) === 0) {
          ctx.fillStyle = isSanctum ? 'rgba(181, 80, 255, 0.1)' : 'rgba(44, 232, 245, 0.08)';
          ctx.fillRect(dx + 8, dy + 8, tileSize - 16, tileSize - 16);
          ctx.strokeStyle = isSanctum ? 'rgba(181, 80, 255, 0.28)' : 'rgba(44, 232, 245, 0.26)';
          ctx.beginPath();
          ctx.arc(dx + tileSize * 0.5, dy + tileSize * 0.5, tileSize * 0.2, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
  }

  // Curved NosVille Cobblestone Path (Meadow & Ruins)
  if (room.theme === 'meadow' || room.theme === 'ruins') {
    const startX = UNIT_PX * 3;
    const startY = hPx * 0.52;
    const ctrlX = wPx * 0.52;
    const ctrlY = hPx * 0.46;
    const endX = room.portal.x * UNIT_PX;
    const endY = room.portal.y * UNIT_PX;

    ctx.save();
    // Soft sandy bed under cobblestones
    ctx.strokeStyle = room.theme === 'meadow' ? 'rgba(156, 138, 110, 0.42)' : 'rgba(100, 116, 139, 0.22)';
    ctx.lineWidth = UNIT_PX * 1.95;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
    ctx.stroke();

    // Individual rounded warm paving stones along the path
    const steps = 26;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const omt = 1 - t;
      const px = omt * omt * startX + 2 * omt * t * ctrlX + t * t * endX;
      const py = omt * omt * startY + 2 * omt * t * ctrlY + t * t * endY;

      for (const offset of [-18, 0, 18]) {
        const jx = Math.sin(i * 3.7 + offset) * 6;
        const jy = offset + Math.cos(i * 2.9 + offset) * 4;
        ctx.fillStyle =
          room.theme === 'meadow'
            ? (i + offset) % 2 === 0
              ? 'rgba(225, 206, 170, 0.72)'
              : 'rgba(210, 188, 148, 0.68)'
            : 'rgba(148, 163, 184, 0.28)';
        ctx.beginPath();
        ctx.ellipse(px + jx, py + jy, 14, 9, (i % 3 - 1) * 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Crisp glowing arena border frame
  ctx.save();
  ctx.strokeStyle = room.theme === 'sanctum' ? '#B550FF' : room.theme === 'ruins' ? '#2CE8F5' : '#FFD166';
  ctx.lineWidth = 4;
  ctx.globalAlpha = 0.55;
  ctx.strokeRect(UNIT_PX * 1.1, UNIT_PX * 1.1, wPx - UNIT_PX * 2.2, hPx - UNIT_PX * 2.2);
  ctx.restore();
}

/**
 * LAYER 2: Floor Telegraphs, Hazards, Click Markers, SP Foot Aura, Dash Afterimages.
 */
export function drawFloorEffectsLayer(ctx: CanvasRenderingContext2D, state: GameState): void {
  // Ground click ripple markers
  for (const cm of state.clickMarkers) {
    const t = cm.age / cm.lifetime;
    ctx.save();
    ctx.strokeStyle = '#4ADE80';
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = 1 - t;
    ctx.beginPath();
    ctx.ellipse(
      cm.x * UNIT_PX,
      cm.y * UNIT_PX,
      (0.18 + t * 0.58) * UNIT_PX,
      (0.11 + t * 0.34) * UNIT_PX,
      0,
      0,
      Math.PI * 2
    );
    ctx.stroke();
    ctx.restore();
  }

  // Persistent Elemental Hazard Zones (Burn, Arrow Rain, Blizzard, Frost Trap, Icy Trail)
  for (const hz of state.hazards) {
    const px = hz.x * UNIT_PX;
    const py = hz.y * UNIT_PX;
    const r = hz.radius * UNIT_PX;
    const fade = Math.min(1, hz.remaining / Math.min(0.6, Math.max(0.2, hz.duration)));

    ctx.save();
    ctx.globalAlpha = fade * 0.3;
    const grad = ctx.createRadialGradient(px, py, 4, px, py, r);
    grad.addColorStop(0, hz.color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(px, py, r, r * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = fade * 0.85;
    ctx.strokeStyle = hz.color;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -state.time * 24;
    ctx.beginPath();
    ctx.ellipse(px, py, r, r * 0.65, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // High-Contrast Telegraphed AoE Zones (Boss Slams, Cataclysm, Stone Boing, Player Meteors)
  for (const tg of state.telegraphs) {
    if (tg.elapsed < 0) continue;
    const prog = Math.min(1, tg.elapsed / Math.max(0.01, tg.duration));
    const px = tg.x * UNIT_PX;
    const py = tg.y * UNIT_PX;
    const isEnemy = tg.owner === 'enemy';
    const urgentPulse = prog > 0.78 ? 0.14 * Math.sin(state.time * 28) : 0;

    ctx.save();
    if (tg.shape === 'circle') {
      const r = tg.radius * UNIT_PX;

      // Outer danger field
      ctx.fillStyle = isEnemy ? `rgba(255, 46, 76, ${0.16 + urgentPulse})` : 'rgba(255, 123, 0, 0.18)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();

      // Smooth expanding inner fill reaching rim at exact impact
      ctx.fillStyle = isEnemy ? 'rgba(255, 46, 76, 0.36)' : 'rgba(255, 209, 102, 0.38)';
      ctx.beginPath();
      ctx.arc(px, py, r * prog, 0, Math.PI * 2);
      ctx.fill();

      // Crisp inner progress ring
      ctx.strokeStyle = isEnemy ? '#FDA4AF' : '#FEF08A';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, r * prog, 0, Math.PI * 2);
      ctx.stroke();

      // Bold outer warning border
      ctx.strokeStyle = tg.color;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.stroke();

      if (tg.label && isEnemy) {
        ctx.font = '900 12px Nunito, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.2;
        ctx.strokeText(tg.label, px, py + 4);
        ctx.fillText(tg.label, px, py + 4);
      }
    } else {
      // Rectangle / Line Charge Telegraph
      const len = (tg.length ?? 10) * UNIT_PX;
      const w = (tg.width ?? 2.2) * UNIT_PX;
      ctx.translate(px, py);
      ctx.rotate(tg.angle ?? 0);

      ctx.fillStyle = `rgba(255, 46, 76, ${0.16 + urgentPulse})`;
      ctx.fillRect(0, -w * 0.5, len, w);

      ctx.fillStyle = 'rgba(255, 46, 76, 0.42)';
      ctx.fillRect(0, -w * 0.5, len * prog, w);

      ctx.strokeStyle = tg.color;
      ctx.lineWidth = 2.8;
      ctx.strokeRect(0, -w * 0.5, len, w);
    }
    ctx.restore();
  }

  // Player SP Foot Elemental Rune Ring
  const p = state.player;
  if (p.spActive) {
    drawSpFootAura(ctx, p.x * UNIT_PX, p.y * UNIT_PX, p.classId, state.time);
  }

  // Dash Afterimage Silhouettes
  for (const ai of state.afterimages) {
    const alpha = Math.max(0, 1 - ai.age / ai.lifetime) * 0.45;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = ai.color;
    ctx.beginPath();
    ctx.ellipse(ai.x * UNIT_PX, ai.y * UNIT_PX - 18, 14, 21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/**
 * LAYER 3: Soft elliptical 2.5D ground contact shadows under all world objects.
 */
export function drawShadowsLayer(ctx: CanvasRenderingContext2D, state: GameState): void {
  ctx.save();
  ctx.fillStyle = 'rgba(20, 24, 48, 0.32)';

  const drawShadow = (x: number, y: number, rx: number, ry: number) => {
    ctx.beginPath();
    ctx.ellipse(x * UNIT_PX, y * UNIT_PX + 2, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  drawShadow(state.player.x, state.player.y, 17, 8.5);
  drawShadow(state.pet.x, state.pet.y, 12, 6);
  for (const e of state.enemies) {
    drawShadow(e.x, e.y, 17 * e.scale, 8.5 * e.scale);
  }
  for (const l of state.loot) {
    drawShadow(l.x, l.y, 10, 5);
  }
  for (const prop of state.room.props) {
    if (prop.kind !== 'flower') {
      drawShadow(prop.x, prop.y, prop.radius * UNIT_PX * 0.88, prop.radius * UNIT_PX * 0.42);
    }
  }
  ctx.restore();
}

/**
 * Renders world props (NosVille sunlit trees, rune pillars, wooden fences, swaying flowers).
 * Checks AssetRegistry first (`prop.tree`, `prop.pillar`, `prop.fence`, `prop.flower`).
 */
export function drawProp(ctx: CanvasRenderingContext2D, prop: PropObj, time: number): void {
  const px = prop.x * UNIT_PX;
  const py = prop.y * UNIT_PX;

  const custom = assetRegistry.get(`prop.${prop.kind}`);
  if (custom) {
    const w = prop.kind === 'flower' ? 28 : prop.kind === 'fence' ? 56 : 74;
    const h = prop.kind === 'flower' ? 24 : prop.kind === 'fence' ? 36 : 88;
    ctx.drawImage(custom.image, px - w * 0.5, py - h * 0.86, w, h);
    return;
  }

  ctx.save();
  ctx.translate(px, py);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;

  if (prop.kind === 'tree') {
    const sway = Math.sin(time * 1.9 + prop.x) * 1.8;
    // Shaded bark trunk with flared roots
    ctx.fillStyle = '#8B5E3C';
    ctx.beginPath();
    ctx.moveTo(-10, 2);
    ctx.lineTo(-7, -28);
    ctx.lineTo(7, -28);
    ctx.lineTo(10, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Multi-puff sunlit NosVille canopy
    ctx.fillStyle = '#2F8F24';
    ctx.beginPath();
    ctx.arc(sway * 0.5, -44, 29, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#52B83C';
    ctx.beginPath();
    ctx.arc(-8 + sway * 0.8, -50, 19, 0, Math.PI * 2);
    ctx.arc(10 + sway * 0.7, -46, 15, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#8EE064';
    ctx.beginPath();
    ctx.arc(-10 + sway, -56, 10, 0, Math.PI * 2);
    ctx.fill();

    // Cute tiny pastel blossoms in canopy
    ctx.fillStyle = '#FFF1F2';
    ctx.beginPath();
    ctx.arc(11 + sway, -51, 2.6, 0, Math.PI * 2);
    ctx.arc(-14 + sway, -43, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (prop.kind === 'pillar') {
    // Ancient Time-Space Rune Pillar
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.roundRect(-16, -54, 32, 56, 4);
    ctx.fill();
    ctx.stroke();
    // Gold cap trim
    ctx.fillStyle = '#F5C542';
    ctx.fillRect(-18, -56, 36, 6);
    ctx.strokeRect(-18, -56, 36, 6);
    // Floating glowing rune crystal
    const bob = Math.sin(time * 3.5 + prop.x) * 2.5;
    ctx.fillStyle = '#2CE8F5';
    ctx.shadowColor = '#2CE8F5';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(0, -45 + bob);
    ctx.lineTo(7.5, -33 + bob);
    ctx.lineTo(0, -21 + bob);
    ctx.lineTo(-7.5, -33 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.stroke();
  } else if (prop.kind === 'fence') {
    // Warm wooden NosVille meadow fence
    ctx.fillStyle = '#A16207';
    ctx.fillRect(-22, -20, 44, 6);
    ctx.strokeRect(-22, -20, 44, 6);
    ctx.fillRect(-22, -10, 44, 5);
    ctx.strokeRect(-22, -10, 44, 5);
    ctx.fillStyle = '#854D0E';
    ctx.fillRect(-19, -26, 7, 28);
    ctx.strokeRect(-19, -26, 7, 28);
    ctx.fillRect(12, -26, 7, 28);
    ctx.strokeRect(12, -26, 7, 28);
  } else if (prop.kind === 'flower') {
    const sway = Math.sin(time * 3.2 + prop.x * 2) * 1.4;
    const colors = ['#FFF1F2', '#FDE047', '#F9A8D4', '#93C5FD'];
    const petalCol = colors[prop.variant % colors.length];
    // Stem
    ctx.strokeStyle = '#3B9E24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(sway, -5);
    ctx.stroke();
    // Petals
    ctx.fillStyle = petalCol;
    for (let i = 0; i < 5; i++) {
      const ang = (i * Math.PI * 2) / 5 + time * 0.2;
      ctx.beginPath();
      ctx.arc(sway + Math.cos(ang) * 4.2, -5 + Math.sin(ang) * 3.2, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(sway, -5, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Iconic NosTale glowing swirling Time-Space Portal.
 * Checks AssetRegistry first (`portal.timespace`).
 */
export function drawPortal(ctx: CanvasRenderingContext2D, state: GameState): void {
  const portal = state.room.portal;
  const px = portal.x * UNIT_PX;
  const py = portal.y * UNIT_PX;
  const t = portal.pulseTime;

  ctx.save();
  ctx.translate(px, py);

  const customPortal = assetRegistry.get('portal.timespace');
  if (customPortal) {
    ctx.drawImage(customPortal.image, -42, -84, 84, 88);
  } else {
    // Ground rune glow ellipse
    if (portal.unlocked) {
      const mainCol = portal.isNextFloor ? '#B550FF' : '#2CE8F5';
      const gFloor = ctx.createRadialGradient(0, 0, 4, 0, 0, 42);
      gFloor.addColorStop(0, `${mainCol}55`);
      gFloor.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gFloor;
      ctx.beginPath();
      ctx.ellipse(0, 2, 42, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Carved stone-and-gold archway
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.fillStyle = portal.unlocked ? '#334155' : '#475569';
    ctx.beginPath();
    ctx.ellipse(0, -36, 33, 45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner gold bevel trim
    ctx.strokeStyle = portal.unlocked ? '#F5C542' : '#64748B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -36, 28, 40, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (portal.unlocked) {
      const mainColor = portal.isNextFloor ? '#B550FF' : '#2CE8F5';
      const grad = ctx.createRadialGradient(0, -36, 3, 0, -36, 35);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.45, mainColor);
      grad.addColorStop(1, 'rgba(44, 232, 245, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, -36, 25 + Math.sin(t * 5) * 2, 36 + Math.cos(t * 5) * 2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Counter-rotating golden rune ring
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.ellipse(0, -36, 30, 41, 0, t * 2.2, t * 2.2 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 3 orbiting glowing crystal shards
      for (let i = 0; i < 3; i++) {
        const ang = t * 2.6 + (i * Math.PI * 2) / 3;
        const cx = Math.cos(ang) * 34;
        const cy = -36 + Math.sin(ang) * 44;
        ctx.fillStyle = i % 2 === 0 ? '#FFD166' : mainColor;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 5);
        ctx.lineTo(cx + 3.5, cy);
        ctx.lineTo(cx, cy + 5);
        ctx.lineTo(cx - 3.5, cy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.ellipse(0, -36, 22, 32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '900 11px Nunito, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#F87171';
      ctx.fillText('SEALED', 0, -32);
    }
  }

  // Crisp floating prompt badge when unlocked
  if (portal.unlocked) {
    const label = portal.isNextFloor ? 'NEXT TS FLOOR ▶' : 'ENTER PORTAL ▶';
    const ly = -90 + Math.sin(t * 4.5) * 3;
    ctx.font = '900 12px Nunito, system-ui, sans-serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(label).width + 18;
    ctx.fillStyle = 'rgba(20, 27, 48, 0.9)';
    ctx.strokeStyle = portal.isNextFloor ? '#B550FF' : '#FFD166';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-tw * 0.5, ly - 13, tw, 20, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFD166';
    ctx.fillText(label, 0, ly + 1);
  }

  ctx.restore();
}

/**
 * Renders individual ground loot drops (gleaming gold coins, ruby potions, faceted rarity gems).
 */
export function drawLootDrop(ctx: CanvasRenderingContext2D, l: LootDrop, time: number): void {
  const px = l.x * UNIT_PX;
  const py = l.y * UNIT_PX - l.z * UNIT_PX - Math.sin(time * 4.2 + l.x) * 3;

  ctx.save();
  ctx.translate(px, py);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;

  if (l.kind === 'gold') {
    ctx.fillStyle = '#FFD166';
    ctx.beginPath();
    ctx.arc(0, -8, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFBEB';
    ctx.beginPath();
    ctx.arc(-2.5, -10.5, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (l.kind === 'potion') {
    ctx.fillStyle = '#EF476F';
    ctx.beginPath();
    ctx.arc(0, -8, 8.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF1F2';
    ctx.beginPath();
    ctx.arc(-2.8, -10.5, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(-3.2, -19, 6.4, 5);
    ctx.strokeRect(-3.2, -19, 6.4, 5);
  } else if (l.item) {
    const rDef = RARITY_BY_TIER[l.item.rarity];
    ctx.fillStyle = rDef.color;
    ctx.beginPath();
    ctx.moveTo(0, -21);
    ctx.lineTo(10, -10);
    ctx.lineTo(0, 0);
    ctx.lineTo(-10, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Facet specular highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(4, -11);
    ctx.lineTo(0, -9);
    ctx.lineTo(-4, -11);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * LAYER 5: r0–r7 Loot Light Beams, Tapered Slash Arcs, Juicy Projectiles, and Particles.
 */
export function drawVfxLayer(ctx: CanvasRenderingContext2D, state: GameState): void {
  // === r0–r7 RARITY LOOT BEAMS ===
  for (const l of state.loot) {
    if (l.kind !== 'equipment' || !l.item) continue;
    const rDef = RARITY_BY_TIER[l.item.rarity];
    const px = l.x * UNIT_PX;
    const py = l.y * UNIT_PX;

    // Ground glint ring for r5+
    if (rDef.index >= 5) {
      ctx.save();
      ctx.translate(px, py + 1);
      ctx.scale(1, 0.5);
      ctx.strokeStyle = rDef.color;
      ctx.lineWidth = rDef.index >= 7 ? 3 : 2;
      ctx.globalAlpha = 0.72 + Math.sin(state.time * 6 + l.x) * 0.2;
      ctx.beginPath();
      ctx.arc(0, 0, rDef.index >= 7 ? 20 : 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (rDef.beamHeight <= 0) continue;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const bh = rDef.index >= 7 ? Math.max(210, rDef.beamHeight) : rDef.beamHeight;
    const bw = rDef.index >= 7 ? 22 : rDef.index >= 6 ? 15 : rDef.index >= 5 ? 11 : 7;

    if (rDef.index >= 7) {
      // Legendary r7: Towering Prismatic Pillar + rotating 4-point ground star
      const grad = ctx.createLinearGradient(px, py, px, py - bh);
      grad.addColorStop(0, '#FF4D8D');
      grad.addColorStop(0.35, '#FFD166');
      grad.addColorStop(0.7, '#2CE8F5');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.globalAlpha = 0.62 + Math.sin(state.time * 7 + l.x) * 0.14;
      ctx.fillStyle = grad;
      ctx.fillRect(px - bw * 0.5, py - bh, bw, bh);

      // Bright white-gold core shaft
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillRect(px - 3, py - bh * 0.85, 6, bh * 0.85);

      // Rotating 4-point ground star
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(1, 0.5);
      ctx.rotate(state.time * 2.5);
      ctx.fillStyle = '#FFFBEB';
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI * 0.5);
        ctx.beginPath();
        ctx.moveTo(0, -3);
        ctx.lineTo(22, 0);
        ctx.lineTo(0, 3);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    } else {
      const grad = ctx.createLinearGradient(px, py, px, py - bh);
      grad.addColorStop(0, rDef.color);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = 0.48 + Math.sin(state.time * 5 + l.x) * 0.12;
      ctx.fillStyle = grad;
      ctx.fillRect(px - bw * 0.5, py - bh, bw, bh);
    }
    ctx.restore();
  }

  // === TAPERED CRESCENT SLASH ARCS ===
  for (const sl of state.slashes) {
    const t = sl.age / sl.lifetime;
    const r = sl.radius * UNIT_PX * 0.86;
    ctx.save();
    ctx.translate(sl.x * UNIT_PX, sl.y * UNIT_PX - 16);
    ctx.rotate(sl.angle);
    ctx.globalAlpha = Math.max(0, 1 - t);
    ctx.lineCap = 'round';

    // Outer elemental ribbon
    ctx.strokeStyle = sl.color;
    ctx.shadowColor = sl.color;
    ctx.shadowBlur = 12;
    ctx.lineWidth = 16 * (1 - t * 0.55);
    ctx.beginPath();
    ctx.arc(0, 0, r, -sl.arcRad * 0.5, sl.arcRad * 0.5);
    ctx.stroke();

    // Crisp white-hot core slash
    ctx.strokeStyle = sl.coreColor;
    ctx.lineWidth = 5.5 * (1 - t * 0.55);
    ctx.beginPath();
    ctx.arc(0, 0, r + 2, -sl.arcRad * 0.44, sl.arcRad * 0.44);
    ctx.stroke();
    ctx.restore();
  }

  // === JUICY PROJECTILES ===
  for (const pr of state.projectiles) {
    const px = pr.x * UNIT_PX;
    const py = pr.y * UNIT_PX - 16;
    const ang = Math.atan2(pr.vy, pr.vx);

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.shadowColor = pr.color;
    ctx.shadowBlur = 12;

    if (pr.style === 'arrow' || pr.style === 'lance') {
      const len = pr.style === 'lance' ? 30 : 20;
      // Motion streak tail
      const trail = ctx.createLinearGradient(-len * 1.4, 0, len * 0.4, 0);
      trail.addColorStop(0, 'rgba(255,255,255,0)');
      trail.addColorStop(1, pr.color);
      ctx.fillStyle = trail;
      ctx.fillRect(-len * 1.4, -2.6, len * 1.8, 5.2);

      // Sharp crystalline / steel arrowhead
      ctx.fillStyle = pr.coreColor;
      ctx.beginPath();
      ctx.moveTo(len * 0.65, 0);
      ctx.lineTo(len * 0.15, -5.5);
      ctx.lineTo(len * 0.25, 0);
      ctx.lineTo(len * 0.15, 5.5);
      ctx.closePath();
      ctx.fill();
    } else if (pr.style === 'fireball') {
      // Blazing teardrop flame tail
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.quadraticCurveTo(0, -13, -24, 0);
      ctx.quadraticCurveTo(0, 13, 10, 0);
      ctx.closePath();
      ctx.fill();
      // White-gold glowing core
      ctx.fillStyle = pr.coreColor;
      ctx.beginPath();
      ctx.arc(2, 0, 6.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (pr.style === 'wave' || pr.style === 'shadow_wave') {
      ctx.strokeStyle = pr.color;
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-8, 0, 24, -0.95, 0.95);
      ctx.stroke();
      ctx.strokeStyle = pr.coreColor;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(-6, 0, 24, -0.8, 0.8);
      ctx.stroke();
    } else {
      // Arcane bolt / sonic orb
      const r = pr.style === 'sonic' ? 9 : 7.5;
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pr.coreColor;
      ctx.beginPath();
      ctx.arc(2, 0, r * 0.52, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // === PARTICLES (circle, spark, ring, plus, diamond) ===
  for (const pt of state.particles) {
    const t = pt.age / pt.lifetime;
    const alpha = Math.max(0, (1 - t) * pt.alpha);
    const px = pt.x * UNIT_PX;
    const py = pt.y * UNIT_PX - pt.z * UNIT_PX;

    ctx.save();
    ctx.globalAlpha = alpha;
    if (pt.additive) {
      ctx.globalCompositeOperation = 'lighter';
    }

    if (pt.shape === 'ring') {
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = Math.max(1, 4.2 * (1 - t));
      const r = pt.size * UNIT_PX * (0.22 + t * 0.88);
      ctx.beginPath();
      ctx.ellipse(px, py, r, r * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (pt.shape === 'plus') {
      const s = pt.size * (1 - t * 0.25);
      ctx.fillStyle = pt.color;
      ctx.fillRect(px - 1.6, py - s * 0.5, 3.2, s);
      ctx.fillRect(px - s * 0.5, py - 1.6, s, 3.2);
    } else if (pt.shape === 'diamond') {
      const s = Math.max(1.5, pt.size * (1 - t * 0.35));
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.moveTo(px, py - s);
      ctx.lineTo(px + s * 0.65, py);
      ctx.lineTo(px, py + s);
      ctx.lineTo(px - s * 0.65, py);
      ctx.closePath();
      ctx.fill();
    } else if (pt.shape === 'spark') {
      const ang = Math.atan2(pt.vy - pt.vz * 0.4, pt.vx);
      const len = Math.max(4, pt.size * 2.4 * (1 - t * 0.5));
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = Math.max(1.2, pt.size * 0.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-len * 0.5, 0);
      ctx.lineTo(len * 0.5, 0);
      ctx.stroke();
    } else {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(1, pt.size * (1 - t * 0.5)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/**
 * LAYER 6: World-Space UI (Enemy HP bars, Loot Nameplate Pills, Elastic Floating Combat Text).
 */
export function drawWorldUiLayer(ctx: CanvasRenderingContext2D, state: GameState): void {
  // Compact rounded non-boss enemy HP bars
  for (const e of state.enemies) {
    if (e.isBoss || e.hp >= e.maxHp) continue;
    const px = e.x * UNIT_PX;
    const py = e.y * UNIT_PX - 38 * e.scale;
    const w = 44;
    const h = 6.5;
    const ratio = Math.max(0, e.hp / e.maxHp);

    ctx.fillStyle = 'rgba(20, 27, 48, 0.88)';
    ctx.beginPath();
    ctx.roundRect(px - w * 0.5 - 1, py - 1, w + 2, h + 2, 3);
    ctx.fill();

    ctx.fillStyle = '#EF476F';
    ctx.beginPath();
    ctx.roundRect(px - w * 0.5, py, Math.max(2, w * ratio), h, 2.5);
    ctx.fill();
  }

  // Equipment Loot Nameplate Pills
  ctx.font = '800 12px Nunito, system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const l of state.loot) {
    if (l.kind !== 'equipment' || !l.item) continue;
    const rDef = RARITY_BY_TIER[l.item.rarity];
    const px = l.x * UNIT_PX;
    const hovered = state.hoveredLootId === l.id;
    const py = l.y * UNIT_PX - (hovered ? 30 : 26);
    const label = `[${l.item.rarity}] ${l.item.name}`;
    const tw = ctx.measureText(label).width + 16;

    ctx.save();
    if (rDef.index >= 5 || hovered) {
      ctx.shadowColor = rDef.color;
      ctx.shadowBlur = hovered ? 10 : 6;
    }
    ctx.fillStyle = hovered ? 'rgba(30, 41, 74, 0.96)' : 'rgba(20, 27, 48, 0.88)';
    ctx.strokeStyle = rDef.color;
    ctx.lineWidth = hovered ? 2.4 : 1.5;
    ctx.beginPath();
    ctx.roundRect(px - tw * 0.5, py - 14, tw, 20, 7);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = rDef.color;
    ctx.fillText(label, px, py);
    ctx.restore();
  }

  // Crisp Floating Combat Text (Elastic Crit Pop + Thick Anime Outline)
  for (const ft of state.floatingTexts) {
    const t = ft.age / ft.lifetime;
    const px = ft.x * UNIT_PX;
    const py = ft.y * UNIT_PX - ft.z * UNIT_PX;
    const scale = ft.isCrit
      ? t < 0.14
        ? 1.55 - t * 3.2
        : 1.1
      : t < 0.1
      ? 1.15 - t * 1.5
      : 1;

    ctx.save();
    ctx.translate(px, py);
    ctx.scale(scale, scale);
    ctx.globalAlpha = Math.max(0, 1 - Math.pow(t, 2.2));
    ctx.font = `900 ${ft.size}px Nunito, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = ft.isCrit ? 4.2 : 3.4;
    ctx.strokeText(ft.text, 0, 0);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, 0, 0);
    ctx.restore();
  }
}
