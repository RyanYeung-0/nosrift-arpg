import type { ClassId, GameState, WingStyle } from '../types';
import { CLASSES, DEFAULT_WING_STYLE, RARITY_BY_TIER, UNIT_PX } from '../game/data';
import {
  drawChibiHero,
  drawEnemySprite,
  drawExternalSprite,
  drawPetSprite,
  drawPlayerSprite,
  drawSpFootAura,
} from './chibiSprites';
import { drawSpWings } from './spWings';
import {
  drawFloorEffectsLayer,
  drawGroundLayer,
  drawLootDrop,
  drawPortal,
  drawProp,
  drawShadowsLayer,
  drawVfxLayer,
  drawWorldUiLayer,
} from './vfx';

export class GameRenderer {
  public screenToWorld(
    screenX: number,
    screenY: number,
    canvasWidth: number,
    canvasHeight: number,
    state: GameState
  ): { x: number; y: number } {
    const wx = (screenX - canvasWidth * 0.5) / UNIT_PX + state.camera.x;
    const wy = (screenY - canvasHeight * 0.5) / UNIT_PX + state.camera.y;
    return { x: wx, y: wy };
  }

  public render(ctx: CanvasRenderingContext2D, width: number, height: number, state: GameState): void {
    ctx.save();
    // Clear backdrop matching biome theme
    ctx.fillStyle = state.room.theme === 'meadow' ? '#4CA33E' : '#181C34';
    ctx.fillRect(0, 0, width, height);

    // Camera transform with micro screen shake
    let shakeX = 0;
    let shakeY = 0;
    if (state.camera.shakeTime > 0) {
      const mag = state.camera.shakeIntensity * Math.min(1, state.camera.shakeTime * 4);
      shakeX = (Math.random() - 0.5) * mag * 2;
      shakeY = (Math.random() - 0.5) * mag * 2;
    }

    const camOffsetX = width * 0.5 - state.camera.x * UNIT_PX + shakeX;
    const camOffsetY = height * 0.5 - state.camera.y * UNIT_PX + shakeY;

    ctx.translate(camOffsetX, camOffsetY);

    // LAYER 1: Ground Tiles, Sunlit Grass & Cobblestones
    drawGroundLayer(ctx, state);

    // LAYER 2: Floor Telegraphs, Hazards, Click Markers, SP Foot Aura, Afterimages
    drawFloorEffectsLayer(ctx, state);

    // LAYER 3: 2.5D Contact Shadows
    drawShadowsLayer(ctx, state);

    // LAYER 4: Y-Sorted World Entities (Props, Time-Space Portal, Loot, Pet, Player, Enemies)
    this.drawYSortedWorldLayer(ctx, state);

    // LAYER 5: Airborne VFX, r0–r7 Loot Beams, Slashes, Projectiles, Particles
    drawVfxLayer(ctx, state);

    // LAYER 6: World-Space UI (Enemy HP bars, Loot pills, Floating damage/crit numbers)
    drawWorldUiLayer(ctx, state);

    ctx.restore();

    // LAYER 7: Screen-Space Overlays (Endless Floor Tint, SP Transform Vignette, Room Fade)
    this.drawScreenOverlays(ctx, width, height, state);
  }

  private drawYSortedWorldLayer(ctx: CanvasRenderingContext2D, state: GameState): void {
    type DrawItem = { y: number; draw: () => void };
    const items: DrawItem[] = [];

    // Props
    for (const prop of state.room.props) {
      items.push({ y: prop.y, draw: () => drawProp(ctx, prop, state.time) });
    }

    // Time-Space Portal
    items.push({ y: state.room.portal.y, draw: () => drawPortal(ctx, state) });

    // Ground Loot Drops
    for (const l of state.loot) {
      items.push({ y: l.y, draw: () => drawLootDrop(ctx, l, state.time) });
    }

    // NosMate Pet
    items.push({ y: state.pet.y, draw: () => drawPetSprite(ctx, state.pet, state.time) });

    // Player + SP Wings + Orbiting Fairy
    items.push({
      y: state.player.y,
      draw: () =>
        drawPlayerSprite(
          ctx,
          state.player,
          state.time,
          state.player.spUpgrade,
          state.player.wingStyle
        ),
    });

    // Enemies & Raid Boss
    for (const e of state.enemies) {
      const highlighted = state.hoveredEnemyId === e.id || state.player.attackTargetId === e.id;
      items.push({
        y: e.y,
        draw: () => drawEnemySprite(ctx, e, highlighted, state.time),
      });
    }

    items.sort((a, b) => a.y - b.y);
    for (const it of items) {
      it.draw();
    }
  }

  private drawScreenOverlays(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: GameState
  ): void {
    // Subtle endless floor tint (Floor 2 amber dusk, Floor 3+ violet rift)
    if (state.floor > 1) {
      const tintIdx = (state.floor - 1) % 3;
      if (tintIdx === 1) {
        ctx.fillStyle = 'rgba(255, 145, 50, 0.08)';
        ctx.fillRect(0, 0, width, height);
      } else if (tintIdx === 2) {
        ctx.fillStyle = 'rgba(139, 92, 246, 0.11)';
        ctx.fillRect(0, 0, width, height);
      }
    }

    // SP Transform radiant golden radial vignette flash
    if (state.player.spTransformTimer > 0) {
      const a = (state.player.spTransformTimer / 0.35) * 0.42;
      const g = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.25,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.7
      );
      g.addColorStop(0, 'rgba(255, 209, 102, 0)');
      g.addColorStop(1, `rgba(255, 209, 102, ${a})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
    }

    // Room transition fade
    if (state.transition.active && state.transition.alpha > 0) {
      ctx.fillStyle = `rgba(10, 14, 28, ${state.transition.alpha})`;
      ctx.fillRect(0, 0, width, height);
    }
  }

  public renderClassPreview(
    canvas: HTMLCanvasElement,
    classId: ClassId,
    spActive: boolean,
    time: number,
    spUpgrade = 15,
    wingStyle?: WingStyle
  ): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const resolvedStyle: WingStyle = wingStyle ?? DEFAULT_WING_STYLE[classId];
    const previewScale = Math.min(1.06, w / 228);

    // Radiant pedestal aura glow
    const cls = CLASSES[classId];
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.72, 6, w * 0.5, h * 0.72, Math.min(w, h) * 0.45);
    grad.addColorStop(0, spActive ? `${cls.spColor}68` : `${cls.themeColor}50`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // SP Foot Rune Ring on pedestal when SP preview is active
    if (spActive) {
      drawSpFootAura(ctx, w * 0.5, h * 0.82, classId, time, 0.88 * previewScale);
    }

    // Contact shadow
    ctx.fillStyle = 'rgba(20, 24, 48, 0.36)';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.82, 23 * previewScale, 9 * previewScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(w * 0.5, h * 0.81);
    ctx.scale(previewScale, previewScale);

    if (spActive && spUpgrade > 0) {
      drawSpWings(ctx, 0, -24, spUpgrade, resolvedStyle, time, 1);
    }

    const rs = {
      x: 0,
      y: 0,
      facing: 1 as const,
      anim: 'walk' as const,
      animTime: time,
      spActive,
    };

    const drawnExt =
      (spActive && drawExternalSprite(ctx, `sp.${classId}`, rs)) ||
      drawExternalSprite(ctx, `player.${classId}`, rs);

    if (!drawnExt) {
      drawChibiHero(ctx, 0, 0, classId, 1, 'walk', time, spActive, 0, spActive ? 7 : 0, time);
    }
    ctx.restore();
  }

  public renderMinimap(canvas: HTMLCanvasElement, state: GameState): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const room = state.room;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle =
      room.theme === 'meadow'
        ? 'rgba(22, 42, 36, 0.92)'
        : room.theme === 'sanctum'
        ? 'rgba(24, 18, 46, 0.94)'
        : 'rgba(15, 22, 42, 0.92)';
    ctx.fillRect(0, 0, w, h);

    const pad = 8;
    const scaleX = (w - pad * 2) / room.width;
    const scaleY = (h - pad * 2) / room.height;
    const sx = (x: number) => pad + x * scaleX;
    const sy = (y: number) => pad + y * scaleY;

    // Room bounds
    ctx.strokeStyle = room.theme === 'sanctum' ? 'rgba(181, 80, 255, 0.55)' : 'rgba(245, 197, 66, 0.48)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

    // Time-Space Portal
    const pt = room.portal;
    const pulseR = pt.unlocked ? 5.2 + Math.sin(state.time * 6) * 0.8 : 4;
    ctx.beginPath();
    ctx.arc(sx(pt.x), sy(pt.y), pulseR, 0, Math.PI * 2);
    ctx.fillStyle = pt.unlocked ? (pt.isNextFloor ? '#B550FF' : '#2CE8F5') : '#64748B';
    ctx.fill();
    if (pt.unlocked) {
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Rare loot stars (r5+)
    for (const l of state.loot) {
      if (l.kind === 'equipment' && l.item && RARITY_BY_TIER[l.item.rarity].index >= 5) {
        ctx.fillStyle = RARITY_BY_TIER[l.item.rarity].color;
        ctx.beginPath();
        ctx.arc(sx(l.x), sy(l.y), 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Enemies
    for (const e of state.enemies) {
      ctx.fillStyle = e.isBoss ? '#FF2E4C' : '#F87171';
      ctx.beginPath();
      ctx.arc(sx(e.x), sy(e.y), e.isBoss ? 5.5 : 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // NosMate Pet
    if (!state.pet.ko) {
      ctx.fillStyle = '#4ADE80';
      ctx.beginPath();
      ctx.arc(sx(state.pet.x), sy(state.pet.y), 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player dot with crisp white rim
    ctx.fillStyle = '#2CE8F5';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(sx(state.player.x), sy(state.player.y), 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}
