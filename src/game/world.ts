import type {
  ClassId,
  ElementType,
  EnemyId,
  EnemyState,
  EquipmentItem,
  EquipmentSlot,
  GameState,
  LootDrop,
  PetState,
  PlayerState,
  PropObj,
  RoomState,
  SkillDef,
  WingStyle,
} from '../types';
import {
  CLASSES,
  DASH_COOLDOWN,
  DASH_DISTANCE,
  DASH_DURATION,
  DEFAULT_WING_STYLE,
  ELEMENT_COLORS,
  ENEMIES,
  MAX_BAG_SIZE,
  MAX_POTIONS,
  PET_REVIVE_SECONDS,
  POTION_COOLDOWN,
  RARITY_BY_TIER,
  ROOM_TEMPLATES,
  WING_STYLES,
} from './data';
import {
  applyXpGain,
  attemptUpgrade,
  calculateDamage,
  canActivateSp,
  computePlayerStats,
  createStarterEquipment,
  createUid,
  drainSp,
  gainSp,
  generateEquipment,
  getFloorScale,
  getSalvageValue,
  upgradeSpCard as upgradeSpCardPure,
  xpForNextLevel,
} from './combat';
import type { SpUpgradeResult } from './combat';
import { sfx } from '../audio/sfx';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

function angleBetween(ax: number, ay: number, bx: number, by: number): number {
  return Math.atan2(by - ay, bx - ax);
}

function normalizeAngleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class GameWorld {
  public state: GameState;
  public keys = new Set<string>();
  public lmbHeld = false;
  private victoryDelayTimer = 0;

  constructor(initialClass: ClassId = 'swordsman') {
    this.state = this.createInitialState(initialClass, 'title');
  }

  private createInitialState(classId: ClassId, mode: GameState['mode']): GameState {
    const cls = CLASSES[classId];
    const equipment = createStarterEquipment(classId);

    const player: PlayerState = {
      id: 'player',
      classId,
      x: 5,
      y: 11,
      z: 0,
      vx: 0,
      vy: 0,
      radius: 0.48,
      facing: 1,
      anim: 'idle',
      animTime: 0,
      hitFlash: 0,
      knockbackVx: 0,
      knockbackVy: 0,
      level: 1,
      xp: 0,
      xpToNext: xpForNextLevel(1),
      hp: cls.baseHp,
      mp: cls.baseMp,
      shield: 0,
      shieldTimer: 0,
      sp: 30, // Start at 30 SP so player can test SP early
      spActive: false,
      spTransformTimer: 0,
      spUpgrade: 1, // Starter +1 wings immediately on SP transform
      wingStyle: DEFAULT_WING_STYLE[classId],
      gold: 80,
      potions: 3,
      potionCooldown: 0,
      dashCooldown: 0,
      dashTimer: 0,
      dashDirX: 1,
      dashDirY: 0,
      invulnTimer: 0,
      basicCooldown: 0,
      skillCooldowns: [0, 0, 0, 0],
      rageBuffTimer: 0,
      defBuffTimer: 0,
      hitStunTimer: 0,
      channelSkillId: null,
      channelTimer: 0,
      channelTickTimer: 0,
      channelMultiplier: 0,
      channelRadius: 0,
      channelElement: 'neutral',
      equipment,
      bag: [],
      moveTarget: null,
      attackTargetId: null,
      aimAngle: 0,
      stats: {
        maxHp: cls.baseHp,
        maxMp: cls.baseMp,
        atk: cls.baseAtk,
        def: cls.baseDef,
        moveSpeed: cls.moveSpeed,
        critChance: cls.critChance,
        critMultiplier: 1.65,
        fairyElement: equipment.fairy.element ?? 'fire',
        fairyElementPct: equipment.fairy.elementPct ?? 20,
      },
    };

    player.stats = computePlayerStats(player);
    player.hp = player.stats.maxHp;
    player.mp = player.stats.maxMp;

    const petType = cls.defaultPet;
    const pet: PetState = {
      id: 'pet',
      petType,
      name: petType === 'fox' ? 'Baby Fox' : 'Woolly Ram',
      x: 3.4,
      y: 12.2,
      z: 0,
      vx: 0,
      vy: 0,
      radius: 0.36,
      facing: 1,
      anim: 'idle',
      animTime: 0,
      hitFlash: 0,
      knockbackVx: 0,
      knockbackVy: 0,
      hp: 120,
      maxHp: 120,
      atk: 12,
      def: 10,
      moveSpeed: 5.8,
      attackCooldown: 0,
      ko: false,
      reviveTimer: 0,
      targetId: null,
      emoteTimer: 0,
      emoteText: '',
    };

    const room = this.buildRoomState(1, 1);

    const state: GameState = {
      mode,
      floor: 1,
      time: 0,
      player,
      pet,
      room,
      enemies: [],
      projectiles: [],
      telegraphs: [],
      hazards: [],
      loot: [],
      floatingTexts: [],
      particles: [],
      slashes: [],
      clickMarkers: [],
      afterimages: [],
      banner: null,
      camera: { x: player.x, y: player.y, shakeTime: 0, shakeIntensity: 0 },
      transition: { active: false, alpha: 0, phase: 'out', pendingAction: null },
      hitStopTimer: 0,
      mouseWorldX: player.x + 2,
      mouseWorldY: player.y,
      hoveredEnemyId: null,
      hoveredLootId: null,
      statsSummary: {
        enemiesKilled: 0,
        bossesKilled: 0,
        goldEarned: 0,
        highestFloor: 1,
      },
    };

    this.state = state;
    if (mode === 'playing') {
      this.enterRoom(1, false);
    }
    return state;
  }

  public startNewRun(classId: ClassId, initialWingStyle?: WingStyle): void {
    this.keys.clear();
    this.lmbHeld = false;
    this.victoryDelayTimer = 0;
    this.state = this.createInitialState(classId, 'playing');
    if (initialWingStyle) {
      this.state.player.wingStyle = initialWingStyle;
    }
    this.showBanner(`TS Floor 1 — ${this.state.room.name}`, 'Defeat all enemies to unlock the Time-Space Portal!', '#2CE8F5', 2.8);
    sfx.play('portal');
  }

  public returnToTitle(): void {
    this.keys.clear();
    this.lmbHeld = false;
    this.victoryDelayTimer = 0;
    this.state.mode = 'title';
  }

  public retryCurrentFloor(): void {
    const p = this.state.player;
    // Reset active buffs, SP form, and transient combat states BEFORE recomputing stats
    p.spActive = false;
    p.spTransformTimer = 0;
    p.rageBuffTimer = 0;
    p.defBuffTimer = 0;
    p.dashTimer = 0;
    p.hitStunTimer = 0;
    p.invulnTimer = 0;
    p.knockbackVx = 0;
    p.knockbackVy = 0;
    p.shield = 0;
    p.shieldTimer = 0;

    p.stats = computePlayerStats(p);
    p.hp = p.stats.maxHp;
    p.mp = p.stats.maxMp;
    p.sp = Math.max(p.sp, 30);
    p.moveTarget = null;
    p.attackTargetId = null;
    p.channelSkillId = null;
    p.dashCooldown = 0;
    p.potionCooldown = 0;
    p.skillCooldowns = [0, 0, 0, 0];

    this.syncPetStats(true);
    this.state.mode = 'playing';
    this.victoryDelayTimer = 0;
    this.enterRoom(1, false);
    this.showBanner(`Retry TS Floor ${this.state.floor}`, 'Gear, level, and gold preserved!', '#FFD166', 2.5);
    sfx.play('portal');
  }

  public advanceToNextFloor(): void {
    this.state.floor += 1;
    this.state.statsSummary.highestFloor = Math.max(this.state.statsSummary.highestFloor, this.state.floor);
    this.state.mode = 'playing';
    this.victoryDelayTimer = 0;
    const p = this.state.player;
    p.hp = p.stats.maxHp;
    p.mp = p.stats.maxMp;
    this.syncPetStats(true);
    this.enterRoom(1, false);
    this.showBanner(
      `TS Floor ${this.state.floor} — ${this.state.room.name}`,
      `Rift Intensity Increased! Higher rarity loot awaits.`,
      '#FFD166',
      3.0
    );
    sfx.play('portal');
  }

  public resumeFromVictoryToCollect(): void {
    if (this.state.mode === 'victory') {
      this.state.mode = 'playing';
    }
  }

  private buildRoomState(roomIndex: number, floor: number): RoomState {
    const tpl = ROOM_TEMPLATES[clamp(roomIndex - 1, 0, ROOM_TEMPLATES.length - 1)];
    const props = this.generateRoomProps(tpl.width, tpl.height, tpl.theme, roomIndex + floor * 13);

    return {
      roomIndex: tpl.roomIndex,
      name: tpl.name,
      theme: tpl.theme,
      width: tpl.width,
      height: tpl.height,
      currentWave: 0,
      totalWaves: tpl.waves.length,
      pendingWaves: tpl.waves.map((w) => w.map((s) => ({ ...s }))),
      wave2Threshold: tpl.wave2Threshold ?? 0,
      isBossRoom: tpl.isBossRoom,
      cleared: false,
      props,
      portal: {
        x: tpl.width - 3.0,
        y: 3.4,
        radius: 1.6,
        unlocked: false,
        isNextFloor: tpl.isBossRoom,
        pulseTime: 0,
      },
    };
  }

  private generateRoomProps(width: number, height: number, theme: RoomState['theme'], seed: number): PropObj[] {
    const props: PropObj[] = [];
    let s = seed * 9301 + 49297;
    const rand = () => {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };

    // Perimeter trees or pillars
    const borderKind = theme === 'meadow' ? 'tree' : 'pillar';
    for (let x = 1.6; x < width - 1.4; x += 3.6) {
      if (x < width - 5.5) {
        props.push({ id: createUid('prop'), kind: borderKind, x, y: 1.25, radius: 0.75, solid: true, variant: Math.floor(rand() * 3) });
      }
      props.push({ id: createUid('prop'), kind: borderKind, x, y: height - 1.15, radius: 0.75, solid: true, variant: Math.floor(rand() * 3) });
    }
    for (let y = 3.5; y < height - 2.5; y += 3.8) {
      props.push({ id: createUid('prop'), kind: borderKind, x: 1.25, y, radius: 0.75, solid: true, variant: Math.floor(rand() * 3) });
      if (y > 6.0) {
        props.push({ id: createUid('prop'), kind: borderKind, x: width - 1.25, y, radius: 0.75, solid: true, variant: Math.floor(rand() * 3) });
      }
    }

    // Interior decorative flowers / small fences (non-blocking or sparse)
    if (theme === 'meadow') {
      for (let i = 0; i < 14; i++) {
        props.push({
          id: createUid('prop'),
          kind: 'flower',
          x: 3 + rand() * (width - 6),
          y: 3 + rand() * (height - 6),
          radius: 0.3,
          solid: false,
          variant: Math.floor(rand() * 4),
        });
      }
    } else if (theme === 'ruins') {
      // 4 interior pillars with wide clearance
      const pts = [
        [width * 0.32, height * 0.32],
        [width * 0.68, height * 0.32],
        [width * 0.32, height * 0.68],
        [width * 0.68, height * 0.68],
      ];
      pts.forEach(([px, py], idx) => {
        props.push({ id: createUid('prop'), kind: 'pillar', x: px, y: py, radius: 0.7, solid: true, variant: idx % 3 });
      });
    } else {
      // Boss Sanctum pillars in corners
      const pts = [
        [width * 0.22, height * 0.26],
        [width * 0.78, height * 0.26],
        [width * 0.22, height * 0.74],
        [width * 0.78, height * 0.74],
      ];
      pts.forEach(([px, py], idx) => {
        props.push({ id: createUid('prop'), kind: 'pillar', x: px, y: py, radius: 0.75, solid: true, variant: idx % 3 });
      });
    }

    return props;
  }

  public enterRoom(roomIndex: number, withFade = true): void {
    const doEnter = () => {
      const room = this.buildRoomState(roomIndex, this.state.floor);
      this.state.room = room;
      this.state.enemies = [];
      this.state.projectiles = [];
      this.state.telegraphs = [];
      this.state.hazards = [];
      this.state.loot = [];
      this.state.slashes = [];
      this.state.clickMarkers = [];
      this.state.afterimages = [];

      const p = this.state.player;
      p.x = 4.2;
      p.y = room.height * 0.52;
      p.moveTarget = null;
      p.attackTargetId = null;
      p.channelSkillId = null;

      const pet = this.state.pet;
      pet.x = p.x - 1.5;
      pet.y = p.y + 1.0;
      pet.targetId = null;

      this.state.camera.x = p.x;
      this.state.camera.y = p.y;

      this.spawnNextWave();

      if (room.isBossRoom) {
        this.showBanner('RAID BOSS: DARK KENKO WARLORD', 'Watch for crimson ground telegraphs! Press Space to Dash.', '#FF2E4C', 3.4);
        sfx.play('bossWarn');
      } else if (roomIndex > 1) {
        this.showBanner(`Room ${roomIndex}/3 — ${room.name}`, 'Clear all waves to unlock the portal!', '#2CE8F5', 2.4);
        sfx.play('portal');
      }
    };

    if (!withFade) {
      doEnter();
      return;
    }

    if (this.state.transition.active) return;
    this.state.transition = {
      active: true,
      alpha: 0,
      phase: 'out',
      pendingAction: doEnter,
    };
  }

  private spawnNextWave(): void {
    const room = this.state.room;
    if (room.pendingWaves.length === 0) return;

    const wave = room.pendingWaves.shift()!;
    room.currentWave += 1;

    for (const group of wave) {
      for (let i = 0; i < group.count; i++) {
        this.spawnEnemy(group.enemyId);
      }
    }

    if (room.currentWave > 1) {
      this.showBanner(`Wave ${room.currentWave} Incoming!`, undefined, '#FFD166', 1.8);
    }
  }

  private spawnEnemy(enemyId: EnemyId, forcedX?: number, forcedY?: number): EnemyState {
    const def = ENEMIES[enemyId];
    const scale = getFloorScale(this.state.floor);
    const room = this.state.room;

    let x = forcedX ?? room.width * 0.55 + (Math.random() - 0.5) * (room.width * 0.55);
    let y = forcedY ?? room.height * 0.5 + (Math.random() - 0.5) * (room.height * 0.6);

    if (def.isBoss && forcedX === undefined) {
      x = room.width * 0.62;
      y = room.height * 0.45;
    }

    // Clamp strictly inside walkable bounds & away from player spawn
    x = clamp(x, 3.0, room.width - 3.0);
    y = clamp(y, 3.0, room.height - 3.0);
    if (forcedX === undefined && dist(x, y, this.state.player.x, this.state.player.y) < 5.0) {
      x = clamp(this.state.player.x + 7.5, 3.0, room.width - 3.0);
    }

    const maxHp = Math.round(def.hp * scale.hpMult);
    const enemy: EnemyState = {
      id: createUid('en'),
      enemyId,
      name: def.name,
      isBoss: def.isBoss,
      level: this.state.floor * 2 + (def.isBoss ? 1 : 0),
      x,
      y,
      z: 0,
      vx: 0,
      vy: 0,
      radius: def.radius,
      facing: -1,
      anim: 'idle',
      animTime: Math.random() * 2,
      hitFlash: 0,
      knockbackVx: 0,
      knockbackVy: 0,
      hp: maxHp,
      maxHp,
      atk: Math.round(def.atk * scale.atkMult),
      def: def.def + (this.state.floor - 1) * 2,
      speed: def.speed,
      range: def.range,
      attackCooldown: 0.6 + Math.random() * 0.5,
      baseAttackCooldown: def.attackCooldown,
      xpReward: Math.round(def.xp * scale.rewardMult),
      scale: def.scale,
      assetKey: def.assetKey,
      stunTimer: 0,
      slowTimer: 0,
      slowPct: 0,
      burnTimer: 0,
      burnDps: 0,
      burnTickTimer: 0,
      attackCount: 0,
      aiTimer: 0,
      castTimer: 0,
      phase: 1,
      enraged: false,
      bossSummonedAdds: false,
      bossSlamCooldown: 4.5,
      bossWaveCooldown: 7.5,
      bossCataclysmCooldown: 6.0,
      invulnTimer: 0,
    };

    this.state.enemies.push(enemy);
    this.spawnBurstParticles(x, y, def.isBoss ? '#B550FF' : '#2CE8F5', def.isBoss ? 22 : 8);
    return enemy;
  }

  public syncPetStats(fullHeal = false): void {
    const p = this.state.player;
    const pet = this.state.pet;
    const lvl = Math.max(0, p.level - 1);
    pet.maxHp = Math.round(120 + 22 * lvl);
    pet.atk = Math.round(12 + 3 * lvl);
    pet.def = Math.round(10 + 2 * lvl);
    if (fullHeal) {
      pet.hp = pet.maxHp;
      pet.ko = false;
      pet.reviveTimer = 0;
    } else {
      pet.hp = Math.min(pet.hp, pet.maxHp);
    }
  }

  public setMouseWorld(wx: number, wy: number): void {
    this.state.mouseWorldX = wx;
    this.state.mouseWorldY = wy;

    // Update hover targets
    let hoveredEnemy: string | null = null;
    for (const e of this.state.enemies) {
      if (dist(wx, wy, e.x, e.y) <= e.radius + 0.65) {
        hoveredEnemy = e.id;
        break;
      }
    }
    this.state.hoveredEnemyId = hoveredEnemy;

    let hoveredLoot: string | null = null;
    for (const l of this.state.loot) {
      if (l.kind === 'equipment' && dist(wx, wy, l.x, l.y) <= 1.0) {
        hoveredLoot = l.id;
        break;
      }
    }
    this.state.hoveredLootId = hoveredLoot;
  }

  public handleLeftClick(wx: number, wy: number): void {
    if (this.state.mode !== 'playing') return;
    sfx.unlock();
    this.setMouseWorld(wx, wy);

    const p = this.state.player;

    // 1. Click equipment loot label/drop
    for (const l of this.state.loot) {
      if (l.kind === 'equipment' && dist(wx, wy, l.x, l.y) <= 1.15) {
        if (dist(p.x, p.y, l.x, l.y) <= 2.6) {
          this.tryPickupLoot(l);
        } else {
          p.moveTarget = { x: l.x, y: l.y };
          p.attackTargetId = null;
        }
        return;
      }
    }

    // 2. Click unlocked portal
    const portal = this.state.room.portal;
    if (portal.unlocked && dist(wx, wy, portal.x, portal.y) <= portal.radius + 0.6) {
      if (dist(p.x, p.y, portal.x, portal.y) <= portal.radius + 0.6) {
        this.activatePortal();
      } else {
        p.moveTarget = { x: portal.x, y: portal.y };
        p.attackTargetId = null;
      }
      return;
    }

    // 3. Click enemy -> chase & basic attack
    for (const e of this.state.enemies) {
      if (dist(wx, wy, e.x, e.y) <= e.radius + 0.7) {
        p.attackTargetId = e.id;
        p.moveTarget = null;
        return;
      }
    }

    // 4. Click ground -> click-to-move
    p.moveTarget = {
      x: clamp(wx, 1.5, this.state.room.width - 1.5),
      y: clamp(wy, 1.5, this.state.room.height - 1.5),
    };
    p.attackTargetId = null;
    this.state.clickMarkers.push({ x: p.moveTarget.x, y: p.moveTarget.y, age: 0, lifetime: 0.35 });
  }

  public handleRightClick(wx: number, wy: number): void {
    if (this.state.mode !== 'playing') return;
    sfx.unlock();
    this.setMouseWorld(wx, wy);
    this.castSkill(0);
  }

  public toggleInventory(): void {
    if (this.state.mode === 'playing') {
      this.state.mode = 'inventory';
      this.keys.clear();
      this.lmbHeld = false;
      sfx.play('uiClick');
    } else if (this.state.mode === 'inventory') {
      this.state.mode = 'playing';
      sfx.play('uiClick');
    }
  }

  public togglePause(): void {
    if (this.state.mode === 'inventory') {
      this.state.mode = 'playing';
      sfx.play('uiClick');
    } else if (this.state.mode === 'playing') {
      this.state.mode = 'paused';
      this.keys.clear();
      this.lmbHeld = false;
      sfx.play('uiClick');
    } else if (this.state.mode === 'paused') {
      this.state.mode = 'playing';
      sfx.play('uiClick');
    }
  }

  public getActiveSkills(): [SkillDef, SkillDef, SkillDef, SkillDef] {
    const cls = CLASSES[this.state.player.classId];
    return this.state.player.spActive ? cls.spSkills : cls.baseSkills;
  }

  public dash(): void {
    if (this.state.mode !== 'playing') return;
    const p = this.state.player;
    if (p.dashCooldown > 0 || p.dashTimer > 0) return;

    let dx = 0;
    let dy = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) dy -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) dy += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) dx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) dx += 1;

    if (dx === 0 && dy === 0) {
      const ang = angleBetween(p.x, p.y, this.state.mouseWorldX, this.state.mouseWorldY);
      dx = Math.cos(ang);
      dy = Math.sin(ang);
    } else {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
    }

    p.dashDirX = dx;
    p.dashDirY = dy;
    p.dashTimer = DASH_DURATION;
    p.invulnTimer = Math.max(p.invulnTimer, DASH_DURATION);
    p.dashCooldown = DASH_COOLDOWN;
    p.facing = dx >= 0 ? 1 : -1;
    p.moveTarget = null;
    sfx.play('dash');
  }

  public toggleSp(): void {
    if (this.state.mode !== 'playing') return;
    const p = this.state.player;
    const cls = CLASSES[p.classId];

    if (p.spActive) {
      p.spActive = false;
      p.stats = computePlayerStats(p);
      this.spawnFloatingText(p.x, p.y, 'SP Reverted', '#E2E8F0', 14);
      sfx.play('spRevert');
      return;
    }

    if (!canActivateSp(p)) {
      this.spawnFloatingText(p.x, p.y, 'Need 25 SP!', '#FF9F1C', 14);
      return;
    }

    p.spActive = true;
    p.spTransformTimer = 0.35;
    p.stats = computePlayerStats(p);
    this.addShake(0.28, 7);
    sfx.play('spTransform');

    this.showBanner(`SP CARD: ${cls.spName.toUpperCase()}!`, '+20% Damage • +15% Speed & DEF • Upgraded Skills', cls.spColor, 2.2);
    this.spawnBurstParticles(p.x, p.y, cls.spColor, 26);

    // Transform burst: knockback + 1.0x ATK elemental damage in 2.8u radius
    for (const e of this.state.enemies) {
      const d = dist(p.x, p.y, e.x, e.y);
      if (d <= 2.8 + e.radius) {
        const ang = angleBetween(p.x, p.y, e.x, e.y);
        this.damageEnemy(e, 1.0, cls.spElement, cls.spSecondaryElement, true);
        e.knockbackVx += Math.cos(ang) * 9;
        e.knockbackVy += Math.sin(ang) * 9;
      }
    }
  }

  public drinkPotion(): void {
    if (this.state.mode !== 'playing') return;
    const p = this.state.player;
    if (p.potions <= 0) {
      this.spawnFloatingText(p.x, p.y, 'No Potions!', '#FF6B6B', 14);
      return;
    }
    if (p.potionCooldown > 0) return;

    p.potions -= 1;
    p.potionCooldown = POTION_COOLDOWN;
    const hpHeal = Math.round(p.stats.maxHp * 0.45);
    const mpHeal = Math.round(p.stats.maxMp * 0.35);
    p.hp = Math.min(p.stats.maxHp, p.hp + hpHeal);
    p.mp = Math.min(p.stats.maxMp, p.mp + mpHeal);

    this.spawnFloatingText(p.x, p.y - 0.3, `+${hpHeal} HP`, '#4ADE80', 17);
    this.spawnFloatingText(p.x + 0.4, p.y, `+${mpHeal} MP`, '#38BDF8', 14);
    this.spawnHealParticles(p.x, p.y);
    sfx.play('potion');
  }

  public castSkill(index: 0 | 1 | 2 | 3): void {
    if (this.state.mode !== 'playing') return;
    const p = this.state.player;
    const skills = this.getActiveSkills();
    const skill = skills[index];
    if (!skill) return;

    if (p.skillCooldowns[index] > 0) return;
    if (p.mp < skill.mpCost) {
      this.spawnFloatingText(p.x, p.y, 'Not enough MP!', '#38BDF8', 13);
      return;
    }

    p.mp -= skill.mpCost;
    p.skillCooldowns[index] = skill.cooldown;
    p.anim = 'cast';
    p.animTime = 0;

    const aimAng = angleBetween(p.x, p.y, this.state.mouseWorldX, this.state.mouseWorldY);
    p.aimAngle = aimAng;
    p.facing = Math.cos(aimAng) >= 0 ? 1 : -1;

    const targetDist = Math.min(skill.range || 0, dist(p.x, p.y, this.state.mouseWorldX, this.state.mouseWorldY));
    const tx = clamp(p.x + Math.cos(aimAng) * targetDist, 1.5, this.state.room.width - 1.5);
    const ty = clamp(p.y + Math.sin(aimAng) * targetDist, 1.5, this.state.room.height - 1.5);

    let hitAny = false;

    switch (skill.id) {
      // === SWORDSMAN BASE ===
      case 'sw_triple_slash': {
        sfx.play('slash');
        this.state.slashes.push({
          x: p.x,
          y: p.y,
          angle: aimAng,
          arcRad: (125 * Math.PI) / 180,
          radius: skill.range,
          color: '#F87171',
          coreColor: '#FFFFFF',
          age: 0,
          lifetime: 0.22,
        });
        hitAny = this.hitEnemiesInCone(p.x, p.y, aimAng, skill.range, 120, skill.multiplier, skill.element);
        if (hitAny) this.triggerHitStop(0.045);
        break;
      }
      case 'sw_shoulder_charge': {
        sfx.play('dash');
        const startX = p.x;
        const startY = p.y;
        p.x = tx;
        p.y = ty;
        p.moveTarget = null;
        this.spawnLineAfterimages(startX, startY, tx, ty, '#FBBF24');
        for (const e of this.state.enemies) {
          if (this.pointToSegmentDist(e.x, e.y, startX, startY, tx, ty) <= 1.2 + e.radius) {
            this.damageEnemy(e, skill.multiplier, skill.element);
            e.stunTimer = Math.max(e.stunTimer, e.isBoss ? 0.6 : 1.2);
            hitAny = true;
          }
        }
        this.addShake(0.16, 4);
        break;
      }
      case 'sw_iron_provoke': {
        sfx.play('spTransform');
        const radius = skill.radius ?? 4.5;
        p.shield = Math.max(p.shield, Math.round(p.stats.maxHp * 0.3));
        p.shieldTimer = 5.0;
        p.defBuffTimer = 5.0;
        p.stats = computePlayerStats(p);
        this.spawnRingParticle(p.x, p.y, '#60A5FA', radius);
        this.spawnFloatingText(p.x, p.y - 0.3, 'TAUNT • SHIELD + DEF UP!', '#60A5FA', 15);
        for (const e of [...this.state.enemies]) {
          if (dist(p.x, p.y, e.x, e.y) <= radius + e.radius) {
            e.tauntTimer = 5.0;
            const pullAng = angleBetween(e.x, e.y, p.x, p.y);
            e.knockbackVx += Math.cos(pullAng) * 3.5;
            e.knockbackVy += Math.sin(pullAng) * 3.5;
            this.damageEnemy(e, skill.multiplier, skill.element);
            hitAny = true;
          }
        }
        break;
      }
      case 'sw_whirlwind': {
        sfx.play('slash');
        p.channelSkillId = skill.id;
        p.channelTimer = 1.2;
        p.channelTickTimer = 0.01;
        p.channelMultiplier = 0.7;
        p.channelRadius = skill.radius ?? 3.4;
        p.channelElement = 'neutral';
        break;
      }

      // === SWORDSMAN SP1: FLAME WARRIOR ===
      case 'sp_sw_blazing_wave': {
        sfx.play('fireball');
        this.spawnPlayerProjectile({
          x: p.x,
          y: p.y,
          angle: aimAng,
          speed: 14,
          maxDist: skill.range,
          radius: 0.9,
          multiplier: skill.multiplier,
          element: 'fire',
          pierce: true,
          color: '#FF5400',
          coreColor: '#FFF3B0',
          style: 'wave',
          fromSp: true,
        });
        break;
      }
      case 'sp_sw_magma_tackle': {
        sfx.play('fireball');
        const startX = p.x;
        const startY = p.y;
        p.x = tx;
        p.y = ty;
        p.moveTarget = null;
        this.spawnLineAfterimages(startX, startY, tx, ty, '#FF6B00');
        this.spawnRingParticle(tx, ty, '#FF5400', skill.radius ?? 2.6);
        this.spawnBurstParticles(tx, ty, '#FF7B00', 18);
        for (const e of this.state.enemies) {
          if (dist(tx, ty, e.x, e.y) <= (skill.radius ?? 2.6) + e.radius) {
            this.damageEnemy(e, skill.multiplier, 'fire', undefined, true);
            e.stunTimer = Math.max(e.stunTimer, e.isBoss ? 0.7 : 1.5);
            hitAny = true;
          }
        }
        this.addShake(0.22, 6);
        break;
      }
      case 'sp_sw_flame_morale': {
        sfx.play('spTransform');
        p.shield = Math.max(p.shield, Math.round(p.stats.maxHp * 0.35));
        p.shieldTimer = 6.0;
        p.rageBuffTimer = 6.0;
        p.stats = computePlayerStats(p);
        this.spawnRingParticle(p.x, p.y, '#FFBD00', skill.radius ?? 5.0);
        this.spawnFloatingText(p.x, p.y - 0.3, 'RAGE AURA (+25% ATK)!', '#FFBD00', 16);
        for (const e of this.state.enemies) {
          if (dist(p.x, p.y, e.x, e.y) <= (skill.radius ?? 5.0) + e.radius) {
            this.damageEnemy(e, skill.multiplier, 'fire', undefined, true);
            e.burnTimer = 3.0;
            e.burnDps = Math.round(p.stats.atk * 0.25);
            hitAny = true;
          }
        }
        break;
      }
      case 'sp_sw_dragon_spin': {
        sfx.play('fireball');
        p.channelSkillId = skill.id;
        p.channelTimer = 1.2;
        p.channelTickTimer = 0.01;
        p.channelMultiplier = 0.9;
        p.channelRadius = skill.radius ?? 4.2;
        p.channelElement = 'fire';
        this.state.hazards.push({
          id: createUid('hz'),
          owner: 'player',
          kind: 'burn',
          x: p.x,
          y: p.y,
          radius: 3.4,
          remaining: 2.5,
          duration: 2.5,
          tickInterval: 0.5,
          tickTimer: 0.5,
          damageMultiplier: 0.2,
          element: 'fire',
          color: '#FF5400',
        });
        break;
      }

      // === ARCHER BASE ===
      case 'ar_piercing_shot': {
        sfx.play('bow');
        this.spawnPlayerProjectile({
          x: p.x,
          y: p.y,
          angle: aimAng,
          speed: 22,
          maxDist: skill.range,
          radius: 0.48,
          multiplier: skill.multiplier,
          element: 'neutral',
          pierce: true,
          color: '#2EC4B6',
          coreColor: '#FFFFFF',
          style: 'arrow',
        });
        break;
      }
      case 'ar_frost_trap': {
        sfx.play('frost');
        this.state.hazards.push({
          id: createUid('hz'),
          owner: 'player',
          kind: 'frost_trap',
          x: tx,
          y: ty,
          radius: skill.radius ?? 2.4,
          remaining: 8.0,
          duration: 8.0,
          tickInterval: 0.1,
          tickTimer: 0.05,
          damageMultiplier: skill.multiplier,
          element: 'water',
          slowPct: 0.45,
          slowDur: 3.5,
          triggered: false,
          color: '#38BDF8',
        });
        this.spawnRingParticle(tx, ty, '#38BDF8', skill.radius ?? 2.4);
        break;
      }
      case 'ar_evasive_volley': {
        sfx.play('bow');
        const spread = (22 * Math.PI) / 180;
        for (let i = -1; i <= 1; i++) {
          this.spawnPlayerProjectile({
            x: p.x,
            y: p.y,
            angle: aimAng + i * spread,
            speed: 19,
            maxDist: skill.range,
            radius: 0.38,
            multiplier: skill.multiplier * 0.65,
            element: 'neutral',
            pierce: false,
            color: '#4ADE80',
            coreColor: '#FFFFFF',
            style: 'arrow',
            spGainOnHit: i === 0 ? 5 : 0,
          });
        }
        // Vault backward
        const bx = clamp(p.x - Math.cos(aimAng) * 3.2, 1.5, this.state.room.width - 1.5);
        const by = clamp(p.y - Math.sin(aimAng) * 3.2, 1.5, this.state.room.height - 1.5);
        this.spawnLineAfterimages(p.x, p.y, bx, by, '#34D399');
        p.x = bx;
        p.y = by;
        p.moveTarget = null;
        break;
      }
      case 'ar_arrow_rain': {
        sfx.play('bow');
        this.state.hazards.push({
          id: createUid('hz'),
          owner: 'player',
          kind: 'arrow_rain',
          x: tx,
          y: ty,
          radius: skill.radius ?? 3.6,
          remaining: 1.5,
          duration: 1.5,
          tickInterval: 0.3,
          tickTimer: 0.05,
          damageMultiplier: 0.58,
          element: 'neutral',
          color: '#A7F3D0',
        });
        break;
      }

      // === ARCHER SP1: FROST RANGER ===
      case 'sp_ar_glacial_lance': {
        sfx.play('frost');
        this.spawnPlayerProjectile({
          x: p.x,
          y: p.y,
          angle: aimAng,
          speed: 23,
          maxDist: skill.range,
          radius: 0.65,
          multiplier: skill.multiplier,
          element: 'water',
          pierce: true,
          color: '#38BDF8',
          coreColor: '#E0F2FE',
          style: 'lance',
          appliesSlowPct: 0.35,
          appliesSlowDur: 3.0,
          fromSp: true,
        });
        break;
      }
      case 'sp_ar_abs_zero': {
        sfx.play('frost');
        this.spawnRingParticle(tx, ty, '#7DD3FC', skill.radius ?? 3.0);
        this.spawnBurstParticles(tx, ty, '#38BDF8', 22);
        for (const e of this.state.enemies) {
          if (dist(tx, ty, e.x, e.y) <= (skill.radius ?? 3.0) + e.radius) {
            this.damageEnemy(e, skill.multiplier, 'water', undefined, true);
            e.stunTimer = Math.max(e.stunTimer, e.isBoss ? 1.0 : 2.0);
            hitAny = true;
          }
        }
        break;
      }
      case 'sp_ar_frost_volley': {
        sfx.play('frost');
        const spread = (14 * Math.PI) / 180;
        for (let i = -2; i <= 2; i++) {
          this.spawnPlayerProjectile({
            x: p.x,
            y: p.y,
            angle: aimAng + i * spread,
            speed: 20,
            maxDist: skill.range,
            radius: 0.4,
            multiplier: skill.multiplier * 0.55,
            element: 'water',
            pierce: false,
            color: '#2CE8F5',
            coreColor: '#FFFFFF',
            style: 'lance',
            appliesSlowPct: 0.3,
            appliesSlowDur: 2.5,
            fromSp: true,
            spGainOnHit: i === 0 ? 5 : 0,
          });
        }
        this.state.hazards.push({
          id: createUid('hz'),
          owner: 'player',
          kind: 'icy_trail',
          x: p.x,
          y: p.y,
          radius: 2.4,
          remaining: 3.0,
          duration: 3.0,
          tickInterval: 0.5,
          tickTimer: 0.1,
          damageMultiplier: 0.15,
          element: 'water',
          slowPct: 0.4,
          slowDur: 2.0,
          color: '#38BDF8',
        });
        break;
      }
      case 'sp_ar_blizzard': {
        sfx.play('frost');
        this.state.hazards.push({
          id: createUid('hz'),
          owner: 'player',
          kind: 'blizzard',
          x: tx,
          y: ty,
          radius: skill.radius ?? 4.2,
          remaining: 1.6,
          duration: 1.6,
          tickInterval: 0.32,
          tickTimer: 0.05,
          damageMultiplier: 0.75,
          element: 'water',
          slowPct: 0.5,
          slowDur: 2.0,
          color: '#38BDF8',
        });
        break;
      }

      // === MAGE BASE ===
      case 'mg_fireball': {
        sfx.play('fireball');
        this.spawnPlayerProjectile({
          x: p.x,
          y: p.y,
          angle: aimAng,
          speed: 14,
          maxDist: Math.max(2.5, targetDist),
          radius: 0.5,
          multiplier: skill.multiplier,
          element: 'fire',
          pierce: false,
          color: '#FF7B00',
          coreColor: '#FFF3B0',
          style: 'fireball',
          explodeRadius: skill.radius ?? 2.3,
        });
        break;
      }
      case 'mg_arcane_nova': {
        sfx.play('frost');
        this.spawnRingParticle(p.x, p.y, '#818CF8', skill.radius ?? 3.6);
        this.spawnBurstParticles(p.x, p.y, '#A5B4FC', 18);
        for (const e of this.state.enemies) {
          if (dist(p.x, p.y, e.x, e.y) <= (skill.radius ?? 3.6) + e.radius) {
            this.damageEnemy(e, skill.multiplier, 'neutral');
            const ang = angleBetween(p.x, p.y, e.x, e.y);
            e.knockbackVx += Math.cos(ang) * 10;
            e.knockbackVy += Math.sin(ang) * 10;
            e.slowTimer = Math.max(e.slowTimer, 2.0);
            e.slowPct = Math.max(e.slowPct, 0.3);
            hitAny = true;
          }
        }
        break;
      }
      case 'mg_mana_blessing': {
        sfx.play('potion');
        const heal = Math.round(p.stats.maxHp * 0.25);
        p.hp = Math.min(p.stats.maxHp, p.hp + heal);
        p.shield = Math.max(p.shield, Math.round(p.stats.maxHp * 0.2));
        p.shieldTimer = 5.0;
        this.spawnFloatingText(p.x, p.y - 0.3, `+${heal} HP & BARRIER`, '#4ADE80', 16);
        this.spawnHealParticles(p.x, p.y);
        break;
      }
      case 'mg_meteor': {
        sfx.play('fireball');
        for (let i = 0; i < 3; i++) {
          const ox = (Math.random() - 0.5) * 2.2;
          const oy = (Math.random() - 0.5) * 2.2;
          this.state.telegraphs.push({
            id: createUid('tg'),
            owner: 'player',
            shape: 'circle',
            x: clamp(tx + ox, 1.5, this.state.room.width - 1.5),
            y: clamp(ty + oy, 1.5, this.state.room.height - 1.5),
            radius: 2.5,
            elapsed: -i * 0.35,
            duration: 0.45,
            damageMultiplier: 1.1,
            baseAtk: p.stats.atk,
            element: skill.element,
            secondaryElement: skill.secondaryElement,
            color: '#FF7B00',
            isPlayerSkill: true,
          });
        }
        break;
      }

      // === MAGE SP1: INFERNO RED MAGE ===
      case 'sp_mg_hellfire': {
        sfx.play('fireball');
        this.spawnPlayerProjectile({
          x: p.x,
          y: p.y,
          angle: aimAng,
          speed: 14.5,
          maxDist: Math.max(2.5, targetDist),
          radius: 0.6,
          multiplier: skill.multiplier,
          element: 'fire',
          pierce: false,
          color: '#FF5400',
          coreColor: '#FFF3B0',
          style: 'fireball',
          explodeRadius: skill.radius ?? 2.9,
          leavesBurnPatch: true,
          fromSp: true,
        });
        break;
      }
      case 'sp_mg_solar_nova': {
        sfx.play('spTransform');
        this.spawnRingParticle(p.x, p.y, '#FDE047', skill.radius ?? 4.4);
        this.spawnBurstParticles(p.x, p.y, '#FFD166', 24);
        for (const e of this.state.enemies) {
          if (dist(p.x, p.y, e.x, e.y) <= (skill.radius ?? 4.4) + e.radius) {
            this.damageEnemy(e, skill.multiplier, 'light', undefined, true);
            const ang = angleBetween(p.x, p.y, e.x, e.y);
            e.knockbackVx += Math.cos(ang) * 12;
            e.knockbackVy += Math.sin(ang) * 12;
            e.stunTimer = Math.max(e.stunTimer, e.isBoss ? 0.5 : 1.2);
            hitAny = true;
          }
        }
        break;
      }
      case 'sp_mg_phoenix_blessing': {
        sfx.play('potion');
        const heal = Math.round(p.stats.maxHp * 0.3);
        p.hp = Math.min(p.stats.maxHp, p.hp + heal);
        p.shield = Math.max(p.shield, Math.round(p.stats.maxHp * 0.25));
        p.shieldTimer = 5.5;
        this.spawnFloatingText(p.x, p.y - 0.3, `+${heal} HP & FLAME BARRIER`, '#FF9F1C', 16);
        this.spawnHealParticles(p.x, p.y);
        this.spawnRingParticle(p.x, p.y, '#FF7B00', skill.radius ?? 3.5);
        hitAny = this.hitEnemiesInCircle(p.x, p.y, skill.radius ?? 3.5, skill.multiplier, 'fire', 'light', true);
        break;
      }
      case 'sp_mg_phoenix_cataclysm': {
        sfx.play('spTransform');
        this.state.telegraphs.push({
          id: createUid('tg'),
          owner: 'player',
          shape: 'circle',
          x: tx,
          y: ty,
          radius: skill.radius ?? 4.5,
          elapsed: 0,
          duration: 0.5,
          damageMultiplier: skill.multiplier,
          baseAtk: p.stats.atk,
          element: skill.element,
          secondaryElement: skill.secondaryElement,
          color: '#FFD166',
          isPlayerSkill: true,
          fromSp: true,
          leavesBurnPatch: true,
        });
        break;
      }
    }

    if (hitAny && !p.spActive) {
      gainSp(p, 5);
    }
  }

  private performBasicAttack(targetAngle: number): void {
    const p = this.state.player;
    const cls = CLASSES[p.classId];
    p.basicCooldown = cls.attackCooldown;
    p.anim = 'attack';
    p.animTime = 0;
    p.aimAngle = targetAngle;
    p.facing = Math.cos(targetAngle) >= 0 ? 1 : -1;

    if (p.classId === 'swordsman') {
      sfx.play('slash');
      this.state.slashes.push({
        x: p.x,
        y: p.y,
        angle: targetAngle,
        arcRad: (110 * Math.PI) / 180,
        radius: cls.attackRange,
        color: p.spActive ? '#FF7B00' : '#E2E8F0',
        coreColor: '#FFFFFF',
        age: 0,
        lifetime: 0.16,
      });
      const hit = this.hitEnemiesInCone(
        p.x,
        p.y,
        targetAngle,
        cls.attackRange,
        110,
        cls.attackMultiplier,
        p.spActive ? 'fire' : 'neutral'
      );
      if (hit && !p.spActive) gainSp(p, 3);
    } else if (p.classId === 'archer') {
      sfx.play('bow');
      this.spawnPlayerProjectile({
        x: p.x,
        y: p.y,
        angle: targetAngle,
        speed: 18,
        maxDist: cls.attackRange,
        radius: 0.36,
        multiplier: cls.attackMultiplier,
        element: p.spActive ? 'water' : 'neutral',
        pierce: false,
        color: p.spActive ? '#38BDF8' : '#4ADE80',
        coreColor: '#FFFFFF',
        style: 'arrow',
        fromSp: p.spActive,
        spGainOnHit: 3,
      });
    } else {
      sfx.play('frost');
      this.spawnPlayerProjectile({
        x: p.x,
        y: p.y,
        angle: targetAngle,
        speed: 15,
        maxDist: cls.attackRange,
        radius: 0.4,
        multiplier: cls.attackMultiplier,
        element: p.spActive ? 'fire' : 'neutral',
        pierce: false,
        color: p.spActive ? '#FF9F1C' : '#60A5FA',
        coreColor: '#FFFFFF',
        style: 'bolt',
        restoresMp: 3,
        fromSp: p.spActive,
        spGainOnHit: 3,
      });
    }
  }

  private spawnPlayerProjectile(opts: {
    x: number;
    y: number;
    angle: number;
    speed: number;
    maxDist: number;
    radius: number;
    multiplier: number;
    element: ElementType;
    secondaryElement?: ElementType;
    pierce: boolean;
    color: string;
    coreColor: string;
    style: 'arrow' | 'bolt' | 'fireball' | 'wave' | 'lance';
    explodeRadius?: number;
    leavesBurnPatch?: boolean;
    appliesSlowPct?: number;
    appliesSlowDur?: number;
    restoresMp?: number;
    fromSp?: boolean;
    spGainOnHit?: number;
  }): void {
    const p = this.state.player;
    this.state.projectiles.push({
      id: createUid('pr'),
      owner: 'player',
      x: opts.x + Math.cos(opts.angle) * 0.4,
      y: opts.y + Math.sin(opts.angle) * 0.4,
      vx: Math.cos(opts.angle) * opts.speed,
      vy: Math.sin(opts.angle) * opts.speed,
      radius: opts.radius,
      speed: opts.speed,
      maxDist: opts.maxDist,
      traveled: 0,
      damageMultiplier: opts.multiplier,
      baseAtk: p.stats.atk,
      element: opts.element,
      secondaryElement: opts.secondaryElement,
      pierce: opts.pierce,
      hitIds: [],
      color: opts.color,
      coreColor: opts.coreColor,
      style: opts.style,
      explodeRadius: opts.explodeRadius,
      leavesBurnPatch: opts.leavesBurnPatch,
      appliesSlowPct: opts.appliesSlowPct,
      appliesSlowDur: opts.appliesSlowDur,
      restoresMp: opts.restoresMp,
      fromSp: opts.fromSp ?? p.spActive,
      critChance: p.stats.critChance,
      fairyElement: p.stats.fairyElement,
      fairyElementPct: p.stats.fairyElementPct,
      spGainOnHit: opts.spGainOnHit ?? 5,
      spAwarded: false,
    });
  }

  private hitEnemiesInCone(
    ox: number,
    oy: number,
    aimAng: number,
    range: number,
    coneDeg: number,
    multiplier: number,
    element: ElementType
  ): boolean {
    const halfRad = ((coneDeg * 0.5) * Math.PI) / 180;
    let hit = false;
    for (const e of [...this.state.enemies]) {
      const d = dist(ox, oy, e.x, e.y);
      if (d <= range + e.radius) {
        const ang = angleBetween(ox, oy, e.x, e.y);
        if (Math.abs(normalizeAngleDiff(ang, aimAng)) <= halfRad + 0.25) {
          this.damageEnemy(e, multiplier, element);
          e.knockbackVx += Math.cos(ang) * 3.5;
          e.knockbackVy += Math.sin(ang) * 3.5;
          hit = true;
        }
      }
    }
    return hit;
  }

  private hitEnemiesInCircle(
    cx: number,
    cy: number,
    radius: number,
    multiplier: number,
    element: ElementType,
    secondaryElement?: ElementType,
    fromSp?: boolean
  ): boolean {
    let hit = false;
    for (const e of [...this.state.enemies]) {
      if (dist(cx, cy, e.x, e.y) <= radius + e.radius) {
        this.damageEnemy(e, multiplier, element, secondaryElement, fromSp);
        hit = true;
      }
    }
    return hit;
  }

  private damageEnemy(
    enemy: EnemyState,
    multiplier: number,
    element: ElementType,
    secondaryElement?: ElementType,
    fromSp?: boolean,
    overrideAtk?: number
  ): void {
    if (enemy.hp <= 0 || enemy.invulnTimer > 0) return;
    const p = this.state.player;
    const res = calculateDamage({
      attackerAtk: overrideAtk ?? p.stats.atk,
      skillMultiplier: multiplier,
      targetDef: enemy.def,
      critChance: overrideAtk !== undefined ? 0.05 : p.stats.critChance,
      critMultiplier: p.stats.critMultiplier,
      skillElement: element,
      skillSecondaryElement: secondaryElement,
      fairyElement: overrideAtk !== undefined ? 'neutral' : p.stats.fairyElement,
      fairyElementPct: overrideAtk !== undefined ? 0 : p.stats.fairyElementPct,
      isSpActive: overrideAtk !== undefined ? false : (fromSp ?? p.spActive),
    });

    enemy.hp = Math.max(0, enemy.hp - res.damage);
    enemy.hitFlash = 1.0;

    const color = res.isCrit
      ? '#FFD166'
      : res.elementalMatch
        ? ELEMENT_COLORS[element]
        : '#FFFFFF';

    this.spawnFloatingText(
      enemy.x + (Math.random() - 0.5) * 0.4,
      enemy.y - enemy.radius * 0.6,
      res.isCrit ? `${res.damage}!` : `${res.damage}`,
      color,
      res.isCrit ? 22 : 15,
      res.isCrit
    );

    if (res.isCrit) {
      sfx.play('crit');
      this.addShake(0.1, 3);
    } else {
      sfx.play('hit');
    }

    this.spawnBurstParticles(enemy.x, enemy.y, color, res.isCrit ? 9 : 4);

    if (enemy.hp <= 0) {
      this.handleEnemyDeath(enemy);
    }
  }

  private handleEnemyDeath(enemy: EnemyState): void {
    const idx = this.state.enemies.indexOf(enemy);
    if (idx !== -1) this.state.enemies.splice(idx, 1);

    const p = this.state.player;
    if (p.attackTargetId === enemy.id) p.attackTargetId = null;

    this.state.statsSummary.enemiesKilled += 1;
    if (enemy.isBoss) this.state.statsSummary.bossesKilled += 1;

    // XP & SP
    const xpRes = applyXpGain(p, enemy.xpReward);
    if (!p.spActive) {
      gainSp(p, enemy.isBoss ? 35 : 8);
    }
    this.spawnFloatingText(enemy.x, enemy.y - 0.2, `+${enemy.xpReward} XP`, '#C4B5FD', 13);

    if (xpRes.leveledUp) {
      this.syncPetStats(true);
      this.showBanner(`LEVEL UP! Lv. ${xpRes.newLevel}`, 'HP & MP fully restored!', '#FFD166', 2.4);
      this.spawnBurstParticles(p.x, p.y, '#FFD166', 28);
      this.spawnRingParticle(p.x, p.y, '#FFD166', 3.2);
      sfx.play('levelUp');
    }

    // Loot Drops
    const scale = getFloorScale(this.state.floor);
    if (enemy.isBoss) {
      // Raid Boss Loot Fountain
      const totalGold = Math.round((150 + Math.random() * 70) * scale.rewardMult);
      for (let i = 0; i < 5; i++) {
        this.spawnLootDrop('gold', enemy.x, enemy.y, Math.round(totalGold / 5));
      }
      this.spawnLootDrop('potion', enemy.x, enemy.y);
      this.spawnLootDrop('potion', enemy.x, enemy.y);

      const minGuaranteed = this.state.floor >= 2 ? 'r5' : 'r4';
      this.spawnLootDrop('equipment', enemy.x, enemy.y, undefined, generateEquipment(this.state.floor, p.classId, undefined, minGuaranteed));
      this.spawnLootDrop('equipment', enemy.x, enemy.y, undefined, generateEquipment(this.state.floor, p.classId, undefined, 'r2'));
      this.spawnLootDrop('equipment', enemy.x, enemy.y, undefined, generateEquipment(this.state.floor, p.classId, undefined, 'r1'));
      // Vanquish any remaining summoned adds & enemy attacks so portal unlocks cleanly
      for (const add of this.state.enemies) {
        this.spawnBurstParticles(add.x, add.y, '#B550FF', 12);
      }
      this.state.enemies = [];
      this.state.telegraphs = this.state.telegraphs.filter((tg) => tg.owner !== 'enemy');
      this.state.projectiles = this.state.projectiles.filter((pr) => pr.owner !== 'enemy');

      sfx.play('lootRare');
      this.addShake(0.45, 9);
      this.showBanner('DARK KENKO WARLORD DEFEATED!', 'Collect your Loot Fountain or enter the Next Floor Portal!', '#FFD166', 3.5);
      this.victoryDelayTimer = 1.6;
    } else {
      const gold = Math.round((12 + Math.random() * 13) * scale.rewardMult);
      this.spawnLootDrop('gold', enemy.x, enemy.y, gold);
      if (p.potions < MAX_POTIONS && Math.random() < 0.22) {
        this.spawnLootDrop('potion', enemy.x, enemy.y);
      }
      if (Math.random() < 0.28) {
        const item = generateEquipment(this.state.floor, p.classId);
        this.spawnLootDrop('equipment', enemy.x, enemy.y, undefined, item);
        if (RARITY_BY_TIER[item.rarity].index >= 5) {
          sfx.play('lootRare');
        } else {
          sfx.play('lootDrop');
        }
      }
    }

    this.spawnBurstParticles(enemy.x, enemy.y, '#FFE3C8', enemy.isBoss ? 32 : 12);
    this.checkWaveAndPortalProgress();
  }

  private spawnLootDrop(
    kind: LootDrop['kind'],
    ox: number,
    oy: number,
    goldAmount?: number,
    item?: EquipmentItem
  ): void {
    const ang = Math.random() * Math.PI * 2;
    const rad = 0.5 + Math.random() * 1.4;
    const room = this.state.room;
    this.state.loot.push({
      id: createUid('lt'),
      kind,
      x: clamp(ox + Math.cos(ang) * rad, 1.6, room.width - 1.6),
      y: clamp(oy + Math.sin(ang) * rad, 1.6, room.height - 1.6),
      z: 0.4,
      vz: 3.5 + Math.random() * 1.5,
      age: 0,
      goldAmount,
      item,
    });
  }

  private checkWaveAndPortalProgress(): void {
    const room = this.state.room;
    if (room.pendingWaves.length > 0 && this.state.enemies.length <= room.wave2Threshold) {
      this.spawnNextWave();
      return;
    }

    if (room.pendingWaves.length === 0 && this.state.enemies.length === 0 && !room.cleared) {
      room.cleared = true;
      room.portal.unlocked = true;
      sfx.play('portal');
      if (!room.isBossRoom) {
        this.showBanner('TIME-SPACE PORTAL UNLOCKED!', 'Walk into the cyan portal at the north-east corner.', '#2CE8F5', 2.8);
      }
    }
  }

  private activatePortal(): void {
    const room = this.state.room;
    if (!room.portal.unlocked) return;

    if (room.isBossRoom) {
      this.state.mode = 'victory';
      sfx.play('levelUp');
    } else {
      this.enterRoom(room.roomIndex + 1, true);
    }
  }

  // === INVENTORY & UPGRADE API ===
  public equipItem(bagItemId: string): boolean {
    const p = this.state.player;
    const idx = p.bag.findIndex((i) => i.id === bagItemId);
    if (idx === -1) return false;

    const item = p.bag[idx];
    const current = p.equipment[item.slot];
    p.equipment[item.slot] = item;
    p.bag[idx] = current;
    p.stats = computePlayerStats(p);
    p.hp = Math.min(p.hp, p.stats.maxHp);
    p.mp = Math.min(p.mp, p.stats.maxMp);
    sfx.play('uiClick');
    return true;
  }

  public salvageItem(bagItemId: string): number {
    const p = this.state.player;
    const idx = p.bag.findIndex((i) => i.id === bagItemId);
    if (idx === -1) return 0;

    const [item] = p.bag.splice(idx, 1);
    const gold = getSalvageValue(item);
    p.gold += gold;
    this.state.statsSummary.goldEarned += gold;
    sfx.play('gold');
    return gold;
  }

  public upgradeEquipped(slot: EquipmentSlot): { success: boolean; message: string } {
    const p = this.state.player;
    const item = p.equipment[slot];
    const res = attemptUpgrade(item, p.gold);
    if (!res.attempted) {
      return { success: false, message: res.reason ?? 'Cannot upgrade.' };
    }
    p.gold -= res.goldSpent;
    if (res.success) {
      p.stats = computePlayerStats(p);
      sfx.play('upgradeSuccess');
      return { success: true, message: `UPGRADE SUCCESS (+${res.newLevel})!` };
    } else {
      sfx.play('upgradeFail');
      return { success: false, message: 'UPGRADE FAILED (Item Safe)' };
    }
  }

  public upgradeSpCard(): SpUpgradeResult {
    const p = this.state.player;
    const res = upgradeSpCardPure(p);
    if (!res.ok) {
      sfx.play('uiClick');
      return res;
    }
    if (res.succeeded) {
      const styleMeta = WING_STYLES.find((w) => w.id === p.wingStyle);
      const wingColor = styleMeta?.color ?? '#FFD166';
      sfx.play('upgradeSuccess');
      if (res.newLevel === 5 || res.newLevel === 10 || res.newLevel === 15) {
        sfx.play('levelUp');
      }
      this.spawnBurstParticles(p.x, p.y, wingColor, 24);
      this.spawnBurstParticles(p.x, p.y, '#FFD166', 14);
      this.spawnFloatingText(p.x, p.y - 0.5, `SP WINGS +${res.newLevel}!`, '#FFD166', 18, true);
    } else {
      sfx.play('upgradeFail');
    }
    return res;
  }

  public setWingStyle(style: WingStyle): void {
    const p = this.state.player;
    p.wingStyle = style;
    sfx.play('uiClick');
    const styleMeta = WING_STYLES.find((w) => w.id === style);
    this.spawnBurstParticles(p.x, p.y, styleMeta?.color ?? '#FFD166', 12);
  }

  // === MAIN FIXED/CLAMPED UPDATE ===
  public update(rawDt: number): void {
    const dt = Math.min(0.05, Math.max(0, rawDt));
    this.state.time += dt;

    // Handle transition fade even during room change
    if (this.state.transition.active) {
      const tr = this.state.transition;
      const speed = 1 / 0.2; // 0.4s total fade
      if (tr.phase === 'out') {
        tr.alpha = Math.min(1, tr.alpha + dt * speed);
        if (tr.alpha >= 1) {
          tr.pendingAction?.();
          tr.pendingAction = null;
          tr.phase = 'in';
        }
      } else {
        tr.alpha = Math.max(0, tr.alpha - dt * speed);
        if (tr.alpha <= 0) {
          tr.active = false;
        }
      }
    }

    if (this.state.mode !== 'playing') return;

    if (this.victoryDelayTimer > 0) {
      this.victoryDelayTimer -= dt;
      if (this.victoryDelayTimer <= 0 && this.state.mode === 'playing') {
        this.state.mode = 'victory';
      }
    }

    if (this.state.hitStopTimer > 0) {
      this.state.hitStopTimer -= dt;
      return;
    }

    this.updatePlayer(dt);
    this.updatePet(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateTelegraphs(dt);
    this.updateHazards(dt);
    this.updateLoot(dt);
    this.updateVfx(dt);
    this.updateCamera(dt);
  }

  private updatePlayer(dt: number): void {
    const p = this.state.player;
    const cls = CLASSES[p.classId];

    // Timers
    if (p.basicCooldown > 0) p.basicCooldown = Math.max(0, p.basicCooldown - dt);
    if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    if (p.potionCooldown > 0) p.potionCooldown = Math.max(0, p.potionCooldown - dt);
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt * 5);
    if (p.hitStunTimer > 0) p.hitStunTimer = Math.max(0, p.hitStunTimer - dt);
    if (p.spTransformTimer > 0) p.spTransformTimer = Math.max(0, p.spTransformTimer - dt);

    for (let i = 0; i < 4; i++) {
      if (p.skillCooldowns[i] > 0) {
        p.skillCooldowns[i] = Math.max(0, p.skillCooldowns[i] - dt);
      }
    }

    let statsDirty = false;
    if (p.shieldTimer > 0) {
      p.shieldTimer -= dt;
      if (p.shieldTimer <= 0) {
        p.shield = 0;
        p.shieldTimer = 0;
      }
    }
    if (p.rageBuffTimer > 0) {
      p.rageBuffTimer -= dt;
      if (p.rageBuffTimer <= 0) {
        p.rageBuffTimer = 0;
        statsDirty = true;
      }
    }
    if (p.defBuffTimer > 0) {
      p.defBuffTimer -= dt;
      if (p.defBuffTimer <= 0) {
        p.defBuffTimer = 0;
        statsDirty = true;
      }
    }
    if (statsDirty) p.stats = computePlayerStats(p);

    // SP Drain
    if (p.spActive) {
      const reverted = drainSp(p, dt);
      if (reverted) {
        this.spawnFloatingText(p.x, p.y, 'SP Exhausted', '#FF9F1C', 14);
        sfx.play('spRevert');
      }
    }

    // Passive Regen
    if (p.hitStunTimer <= 0 && p.hp > 0) {
      p.hp = Math.min(p.stats.maxHp, p.hp + p.stats.maxHp * 0.015 * dt);
      p.mp = Math.min(p.stats.maxMp, p.mp + p.stats.maxMp * 0.045 * dt);
    }

    // Channeling (Whirlwind / Dragon Spin)
    if (p.channelSkillId) {
      p.channelTimer -= dt;
      p.channelTickTimer -= dt;
      if (p.channelTickTimer <= 0) {
        p.channelTickTimer = 0.3;
        sfx.play('slash');
        this.state.slashes.push({
          x: p.x,
          y: p.y,
          angle: this.state.time * 12,
          arcRad: Math.PI * 1.85,
          radius: p.channelRadius,
          color: p.channelElement === 'fire' ? '#FF5400' : '#E63946',
          coreColor: '#FFFFFF',
          age: 0,
          lifetime: 0.22,
        });
        const hit = this.hitEnemiesInCircle(p.x, p.y, p.channelRadius, p.channelMultiplier, p.channelElement);
        if (hit && !p.spActive) gainSp(p, 2);
      }
      if (p.channelTimer <= 0) {
        p.channelSkillId = null;
      }
    }

    // Movement: Dash overrides normal movement
    let moveX = 0;
    let moveY = 0;
    const speedMult = p.channelSkillId ? 0.75 : 1.0;

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      const dashSpeed = DASH_DISTANCE / DASH_DURATION;
      moveX = p.dashDirX * dashSpeed;
      moveY = p.dashDirY * dashSpeed;
      if (Math.random() < 0.75) {
        this.state.afterimages.push({
          x: p.x,
          y: p.y,
          facing: p.facing,
          color: p.spActive ? cls.spColor : cls.themeColor,
          age: 0,
          lifetime: 0.22,
        });
      }
    } else {
      // Check WASD / Arrow Keys
      let kx = 0;
      let ky = 0;
      if (this.keys.has('w') || this.keys.has('arrowup')) ky -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) ky += 1;
      if (this.keys.has('a') || this.keys.has('arrowleft')) kx -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) kx += 1;

      if (kx !== 0 || ky !== 0) {
        // Instant WASD override cancels click-to-move & click-target
        p.moveTarget = null;
        p.attackTargetId = null;
        const len = Math.hypot(kx, ky);
        moveX = (kx / len) * p.stats.moveSpeed * speedMult;
        moveY = (ky / len) * p.stats.moveSpeed * speedMult;
        p.facing = kx !== 0 ? (kx > 0 ? 1 : -1) : p.facing;
      } else {
        // Hold LMB continuous move / attack
        if (this.lmbHeld) {
          if (this.state.hoveredEnemyId) {
            p.attackTargetId = this.state.hoveredEnemyId;
            p.moveTarget = null;
          } else if (!p.attackTargetId) {
            p.moveTarget = {
              x: clamp(this.state.mouseWorldX, 1.5, this.state.room.width - 1.5),
              y: clamp(this.state.mouseWorldY, 1.5, this.state.room.height - 1.5),
            };
          }
        }

        // Attack Target Chase & Basic Attack
        if (p.attackTargetId) {
          const target = this.state.enemies.find((e) => e.id === p.attackTargetId);
          if (!target) {
            p.attackTargetId = null;
          } else {
            const d = dist(p.x, p.y, target.x, target.y);
            const ang = angleBetween(p.x, p.y, target.x, target.y);
            p.facing = Math.cos(ang) >= 0 ? 1 : -1;
            if (d <= cls.attackRange + target.radius * 0.5) {
              if (p.basicCooldown <= 0 && !p.channelSkillId) {
                this.performBasicAttack(ang);
              }
            } else {
              moveX = Math.cos(ang) * p.stats.moveSpeed * speedMult;
              moveY = Math.sin(ang) * p.stats.moveSpeed * speedMult;
            }
          }
        } else if (p.moveTarget) {
          const d = dist(p.x, p.y, p.moveTarget.x, p.moveTarget.y);
          if (d < 0.2) {
            p.moveTarget = null;
          } else {
            const ang = angleBetween(p.x, p.y, p.moveTarget.x, p.moveTarget.y);
            const stepSpeed = Math.min(p.stats.moveSpeed * speedMult, d / Math.max(dt, 0.001));
            moveX = Math.cos(ang) * stepSpeed;
            moveY = Math.sin(ang) * stepSpeed;
            p.facing = Math.cos(ang) >= 0 ? 1 : -1;
          }
        }
      }
    }

    // Apply velocity + knockback
    p.vx = moveX + p.knockbackVx;
    p.vy = moveY + p.knockbackVy;
    p.knockbackVx *= Math.pow(0.05, dt);
    p.knockbackVy *= Math.pow(0.05, dt);

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    this.constrainToRoom(p);

    // Animation state
    p.animTime += dt;
    const moving = Math.hypot(moveX, moveY) > 0.25;
    if ((p.anim === 'attack' || p.anim === 'cast') && p.animTime < 0.24) {
      // Keep brief attack/cast pose
    } else {
      p.anim = moving ? 'walk' : 'idle';
    }

    // Portal collision check
    const portal = this.state.room.portal;
    portal.pulseTime += dt;
    if (portal.unlocked && !this.state.transition.active) {
      if (dist(p.x, p.y, portal.x, portal.y) <= portal.radius) {
        this.activatePortal();
      }
    }
  }

  private updatePet(dt: number): void {
    const pet = this.state.pet;
    const p = this.state.player;
    pet.animTime += dt;
    if (pet.hitFlash > 0) pet.hitFlash = Math.max(0, pet.hitFlash - dt * 5);
    if (pet.emoteTimer > 0) pet.emoteTimer = Math.max(0, pet.emoteTimer - dt);

    if (pet.ko) {
      pet.anim = 'dead';
      pet.reviveTimer -= dt;
      if (pet.reviveTimer <= 0) {
        pet.ko = false;
        pet.hp = pet.maxHp;
        pet.x = p.x - 1.2;
        pet.y = p.y + 0.8;
        pet.emoteText = '♥';
        pet.emoteTimer = 1.6;
        this.spawnHealParticles(pet.x, pet.y);
        this.spawnFloatingText(pet.x, pet.y - 0.3, `${pet.name} Revived!`, '#4ADE80', 14);
      }
      return;
    }

    if (pet.attackCooldown > 0) pet.attackCooldown = Math.max(0, pet.attackCooldown - dt);

    // Teleport if too far from player
    if (dist(pet.x, pet.y, p.x, p.y) > 12.0) {
      pet.x = p.x - 1.5;
      pet.y = p.y + 0.8;
    }

    // Find target within 5.5u of player
    let target: EnemyState | null = null;
    if (p.attackTargetId) {
      const preferred = this.state.enemies.find((e) => e.id === p.attackTargetId);
      if (preferred && dist(p.x, p.y, preferred.x, preferred.y) <= 6.2) {
        target = preferred;
      }
    }
    if (!target) {
      let bestDist = 5.5;
      for (const e of this.state.enemies) {
        const d = dist(p.x, p.y, e.x, e.y);
        if (d < bestDist) {
          bestDist = d;
          target = e;
        }
      }
    }

    if (target) {
      const d = dist(pet.x, pet.y, target.x, target.y);
      const ang = angleBetween(pet.x, pet.y, target.x, target.y);
      pet.facing = Math.cos(ang) >= 0 ? 1 : -1;
      if (d <= 1.6 + target.radius * 0.5) {
        pet.anim = 'idle';
        if (pet.attackCooldown <= 0) {
          pet.attackCooldown = 1.1;
          pet.anim = 'attack';
          pet.animTime = 0;
          this.damageEnemy(target, 1.0, 'neutral', undefined, false, pet.atk);
        }
      } else {
        pet.x += Math.cos(ang) * pet.moveSpeed * dt;
        pet.y += Math.sin(ang) * pet.moveSpeed * dt;
        pet.anim = 'walk';
      }
    } else {
      // Orbit behind/beside player
      const desiredX = p.x - p.facing * 1.8;
      const desiredY = p.y + 0.9;
      const d = dist(pet.x, pet.y, desiredX, desiredY);
      if (d > 0.45) {
        const ang = angleBetween(pet.x, pet.y, desiredX, desiredY);
        pet.x += Math.cos(ang) * Math.min(pet.moveSpeed, d * 3.5) * dt;
        pet.y += Math.sin(ang) * Math.min(pet.moveSpeed, d * 3.5) * dt;
        pet.facing = Math.cos(ang) >= 0 ? 1 : -1;
        pet.anim = 'walk';
      } else {
        pet.anim = 'idle';
      }
    }

    this.constrainToRoom(pet);
  }

  private updateEnemies(dt: number): void {
    const p = this.state.player;
    const pet = this.state.pet;

    for (const e of [...this.state.enemies]) {
      e.animTime += dt;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 5);
      if (e.invulnTimer > 0) e.invulnTimer = Math.max(0, e.invulnTimer - dt);
      if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt);

      // Burn DoT
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.burnTickTimer -= dt;
        if (e.burnTickTimer <= 0) {
          e.burnTickTimer = 0.75;
          this.damageEnemy(e, 1.0, 'fire', undefined, false, Math.max(4, e.burnDps));
          if (e.hp <= 0) continue;
        }
      }

      // Knockback decay
      e.x += e.knockbackVx * dt;
      e.y += e.knockbackVy * dt;
      e.knockbackVx *= Math.pow(0.04, dt);
      e.knockbackVy *= Math.pow(0.04, dt);

      if (e.stunTimer > 0) {
        e.stunTimer -= dt;
        e.anim = 'hit';
        this.constrainToRoom(e);
        continue;
      }

      if (e.slowTimer > 0) {
        e.slowTimer -= dt;
        if (e.slowTimer <= 0) e.slowPct = 0;
      }

      const speed = e.speed * (1 - e.slowPct);

      // Boss Phase 2 transition at 55% HP
      if (e.isBoss && e.phase === 1 && e.hp <= e.maxHp * 0.55) {
        e.phase = 2;
        e.enraged = true;
        e.invulnTimer = 1.0;
        e.baseAttackCooldown *= 0.85;
        this.addShake(0.45, 8);
        sfx.play('bossWarn');
        this.showBanner('DARK KENKO WARLORD ENRAGES!', 'Phase 2: Summoning Reinforcements & Cataclysm!', '#FF2E4C', 3.2);
        this.spawnBurstParticles(e.x, e.y, '#FF2E4C', 30);

        if (!e.bossSummonedAdds) {
          e.bossSummonedAdds = true;
          this.spawnEnemy('wild_fox', e.x - 3.0, e.y + 2.0);
          this.spawnEnemy('wild_fox', e.x + 3.0, e.y + 2.0);
          this.spawnEnemy('mandra', e.x, e.y - 3.2);
        }
      }

      // Boss Special Attacks
      if (e.isBoss && e.invulnTimer <= 0) {
        e.bossSlamCooldown -= dt;
        e.bossWaveCooldown -= dt;
        if (e.phase === 2) e.bossCataclysmCooldown -= dt;

        if (e.bossSlamCooldown <= 0) {
          e.bossSlamCooldown = e.phase === 2 ? 5.6 : 6.5;
          sfx.play('bossWarn');
          this.state.telegraphs.push({
            id: createUid('tg'),
            owner: 'enemy',
            shape: 'circle',
            x: p.x,
            y: p.y,
            radius: 3.4,
            elapsed: 0,
            duration: 1.1,
            damageMultiplier: 1.7,
            baseAtk: e.atk,
            element: 'shadow',
            color: '#FF2E4C',
            knockback: 9,
            label: 'RIFT SLAM',
            sourceId: e.id,
          });
        } else if (e.bossWaveCooldown <= 0) {
          e.bossWaveCooldown = e.phase === 2 ? 7.8 : 9.0;
          const ang = angleBetween(e.x, e.y, p.x, p.y);
          sfx.play('bossWarn');
          this.state.telegraphs.push({
            id: createUid('tg'),
            owner: 'enemy',
            shape: 'rect',
            x: e.x,
            y: e.y,
            radius: 2.2,
            width: 2.2,
            length: 10.0,
            angle: ang,
            elapsed: 0,
            duration: 1.0,
            damageMultiplier: 1.5,
            baseAtk: e.atk,
            element: 'shadow',
            color: '#FF2E4C',
            label: 'SHADOW WAVE',
            sourceId: e.id,
          });
        } else if (e.phase === 2 && e.bossCataclysmCooldown <= 0) {
          e.bossCataclysmCooldown = 11.0;
          sfx.play('bossWarn');
          for (let i = 0; i < 4; i++) {
            const ang = (i * Math.PI) / 2 + Math.random() * 0.6;
            const r = i === 0 ? 0.5 : 3.2 + Math.random() * 2.5;
            this.state.telegraphs.push({
              id: createUid('tg'),
              owner: 'enemy',
              shape: 'circle',
              x: clamp(p.x + Math.cos(ang) * r, 2.5, this.state.room.width - 2.5),
              y: clamp(p.y + Math.sin(ang) * r, 2.5, this.state.room.height - 2.5),
              radius: 2.6,
              elapsed: -i * 0.28,
              duration: 1.25,
              damageMultiplier: 1.8,
              baseAtk: e.atk,
              element: 'shadow',
              color: '#FF2E4C',
              knockback: 7,
              label: 'CATACLYSM',
              sourceId: e.id,
            });
          }
        }
      }

      // Target Selection: Player or Pet (30% light aggro if pet is alive within 2.0u, overridden by Taunt)
      if ((e.tauntTimer ?? 0) > 0) {
        e.tauntTimer = Math.max(0, (e.tauntTimer ?? 0) - dt);
      }
      let targetEntity: { x: number; y: number; radius: number; isPet: boolean } = {
        x: p.x,
        y: p.y,
        radius: p.radius,
        isPet: false,
      };
      if ((e.tauntTimer ?? 0) <= 0 && !pet.ko && dist(e.x, e.y, pet.x, pet.y) <= 2.0) {
        // Deterministic-ish per-enemy light aggro check
        const hash = e.id.charCodeAt(e.id.length - 1) % 10;
        if (hash < 3) {
          targetEntity = { x: pet.x, y: pet.y, radius: pet.radius, isPet: true };
        }
      }

      const d = dist(e.x, e.y, targetEntity.x, targetEntity.y);
      const ang = angleBetween(e.x, e.y, targetEntity.x, targetEntity.y);
      e.facing = Math.cos(ang) >= 0 ? 1 : -1;

      if (e.enemyId === 'mandra') {
        // Mid-range caster with 0.45s cast telegraph wind-up
        if (e.castTimer > 0) {
          e.castTimer -= dt;
          e.anim = 'cast';
          if (e.castTimer <= 0) {
            e.castTimer = 0;
            e.attackCooldown = e.baseAttackCooldown;
            this.state.projectiles.push({
              id: createUid('pr'),
              owner: 'enemy',
              x: e.x,
              y: e.y,
              vx: Math.cos(ang) * 10,
              vy: Math.sin(ang) * 10,
              radius: 0.36,
              speed: 10,
              maxDist: 9.0,
              traveled: 0,
              damageMultiplier: 1.0,
              baseAtk: e.atk,
              element: 'shadow',
              pierce: false,
              hitIds: [],
              color: '#C084FC',
              coreColor: '#FFFFFF',
              style: 'sonic',
            });
          }
        } else {
          if (d > e.range * 0.9) {
            e.x += Math.cos(ang) * speed * dt;
            e.y += Math.sin(ang) * speed * dt;
            e.anim = 'walk';
          } else if (d < 3.0) {
            e.x -= Math.cos(ang) * speed * 0.6 * dt;
            e.y -= Math.sin(ang) * speed * 0.6 * dt;
            e.anim = 'walk';
          } else {
            e.anim = 'idle';
          }

          if (d <= e.range + 0.5 && e.attackCooldown <= 0) {
            e.castTimer = 0.45;
            e.anim = 'cast';
            e.animTime = 0;
            this.spawnRingParticle(e.x, e.y, '#C084FC', 1.1);
          }
        }
      } else {
        // Melee chase & attack
        if (d > e.range + targetEntity.radius * 0.4) {
          e.x += Math.cos(ang) * speed * dt;
          e.y += Math.sin(ang) * speed * dt;
          e.anim = 'walk';
        } else {
          e.anim = 'idle';
          if (e.attackCooldown <= 0) {
            e.attackCooldown = e.baseAttackCooldown;
            e.attackCount += 1;
            e.anim = 'attack';
            e.animTime = 0;

            // Stone Boing every 3rd attack = Heavy Slam telegraph
            if (e.enemyId === 'stone_boing' && e.attackCount % 3 === 0) {
              this.state.telegraphs.push({
                id: createUid('tg'),
                owner: 'enemy',
                shape: 'circle',
                x: targetEntity.x,
                y: targetEntity.y,
                radius: 2.4,
                elapsed: 0,
                duration: 0.9,
                damageMultiplier: 1.5,
                baseAtk: e.atk,
                element: 'neutral',
                color: '#FF2E4C',
                knockback: 6,
                label: 'HEAVY SLAM',
                sourceId: e.id,
              });
            } else {
              if (targetEntity.isPet) {
                this.damagePet(e.atk);
              } else {
                this.damagePlayer(e.atk, 1.0, ang, 3.0);
              }
            }
          }
        }
      }

      // Soft separation between enemies
      for (const other of this.state.enemies) {
        if (other === e) continue;
        const sep = dist(e.x, e.y, other.x, other.y);
        const minSep = e.radius + other.radius;
        if (sep > 0 && sep < minSep) {
          const push = (minSep - sep) * 3.0 * dt;
          const sang = angleBetween(other.x, other.y, e.x, e.y);
          e.x += Math.cos(sang) * push;
          e.y += Math.sin(sang) * push;
        }
      }

      this.constrainToRoom(e);
    }
  }

  private damagePlayer(attackerAtk: number, multiplier: number, knockAngle?: number, knockForce = 0): void {
    const p = this.state.player;
    if (p.invulnTimer > 0 || p.hp <= 0) return;

    const mitigation = 100 / (100 + p.stats.def);
    let dmg = Math.max(1, Math.round(attackerAtk * multiplier * mitigation * (0.95 + Math.random() * 0.1)));

    if (p.shield > 0) {
      const absorbed = Math.min(p.shield, dmg);
      p.shield -= absorbed;
      dmg -= absorbed;
      if (absorbed > 0) {
        this.spawnFloatingText(p.x - 0.3, p.y - 0.5, `-${absorbed} (Shield)`, '#60A5FA', 13);
      }
    }

    if (dmg > 0) {
      p.hp = Math.max(0, p.hp - dmg);
      p.hitFlash = 1.0;
      p.hitStunTimer = 0.25;
      this.spawnFloatingText(p.x + (Math.random() - 0.5) * 0.5, p.y - 0.4, `-${dmg}`, '#FF2E4C', 17);
      sfx.play('playerHurt');
      this.addShake(0.12, 4);
    }

    if (knockAngle !== undefined && knockForce > 0) {
      p.knockbackVx += Math.cos(knockAngle) * knockForce;
      p.knockbackVy += Math.sin(knockAngle) * knockForce;
    }

    if (p.hp <= 0) {
      this.state.mode = 'defeat';
      this.keys.clear();
      this.lmbHeld = false;
      this.showBanner('TIME-SPACE FRACTURED', 'Your journey pauses — Retry Floor to keep all gear!', '#FF2E4C', 3.0);
    }
  }

  private damagePet(attackerAtk: number): void {
    const pet = this.state.pet;
    if (pet.ko) return;
    const mitigation = 100 / (100 + pet.def);
    const dmg = Math.max(1, Math.round(attackerAtk * mitigation));
    pet.hp = Math.max(0, pet.hp - dmg);
    pet.hitFlash = 1.0;
    if (pet.hp <= 0) {
      pet.ko = true;
      pet.reviveTimer = PET_REVIVE_SECONDS;
      this.spawnFloatingText(pet.x, pet.y - 0.3, `${pet.name} KO!`, '#FBBF24', 14);
    }
  }

  private updateProjectiles(dt: number): void {
    const p = this.state.player;
    const room = this.state.room;

    for (let i = this.state.projectiles.length - 1; i >= 0; i--) {
      const pr = this.state.projectiles[i];
      const step = Math.hypot(pr.vx * dt, pr.vy * dt);
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.traveled += step;

      let remove =
        pr.traveled >= pr.maxDist ||
        pr.x < 1.0 ||
        pr.x > room.width - 1.0 ||
        pr.y < 1.0 ||
        pr.y > room.height - 1.0;

      if (pr.owner === 'player') {
        for (const e of [...this.state.enemies]) {
          if (pr.hitIds.includes(e.id)) continue;
          if (dist(pr.x, pr.y, e.x, e.y) <= pr.radius + e.radius) {
            pr.hitIds.push(e.id);
            if (pr.explodeRadius) {
              this.explodeProjectile(pr);
              remove = true;
              break;
            } else {
              this.damageEnemy(e, pr.damageMultiplier, pr.element, pr.secondaryElement, pr.fromSp);
              if (pr.appliesSlowPct && pr.appliesSlowDur) {
                e.slowPct = Math.max(e.slowPct, pr.appliesSlowPct);
                e.slowTimer = Math.max(e.slowTimer, pr.appliesSlowDur);
              }
              if (pr.style === 'wave') {
                e.burnTimer = 3.0;
                e.burnDps = Math.round(p.stats.atk * 0.2);
              }
              if (pr.restoresMp) {
                p.mp = Math.min(p.stats.maxMp, p.mp + pr.restoresMp);
              }
              if (!pr.spAwarded && pr.spGainOnHit && !p.spActive) {
                pr.spAwarded = true;
                gainSp(p, pr.spGainOnHit);
              }
              if (!pr.pierce) {
                remove = true;
                break;
              }
            }
          }
        }
        // Fireball explodes at max distance too
        if (remove && pr.explodeRadius && pr.hitIds.length === 0) {
          this.explodeProjectile(pr);
        }
      } else {
        // Enemy projectile hitting player or pet
        if (dist(pr.x, pr.y, p.x, p.y) <= pr.radius + p.radius) {
          this.damagePlayer(pr.baseAtk, pr.damageMultiplier);
          remove = true;
        } else if (!this.state.pet.ko && dist(pr.x, pr.y, this.state.pet.x, this.state.pet.y) <= pr.radius + this.state.pet.radius) {
          this.damagePet(pr.baseAtk);
          remove = true;
        }
      }

      if (remove) {
        this.state.projectiles.splice(i, 1);
      }
    }
  }

  private explodeProjectile(pr: GameState['projectiles'][number]): void {
    const r = pr.explodeRadius ?? 2.3;
    this.spawnRingParticle(pr.x, pr.y, pr.color, r);
    this.spawnBurstParticles(pr.x, pr.y, pr.color, 18);
    this.addShake(0.14, 4);
    sfx.play('fireball');

    const hit = this.hitEnemiesInCircle(pr.x, pr.y, r, pr.damageMultiplier, pr.element, pr.secondaryElement, pr.fromSp);
    if (hit && !pr.spAwarded && pr.spGainOnHit && !this.state.player.spActive) {
      pr.spAwarded = true;
      gainSp(this.state.player, pr.spGainOnHit);
    }

    if (pr.leavesBurnPatch) {
      this.state.hazards.push({
        id: createUid('hz'),
        owner: 'player',
        kind: 'burn',
        x: pr.x,
        y: pr.y,
        radius: r * 0.85,
        remaining: 2.5,
        duration: 2.5,
        tickInterval: 0.5,
        tickTimer: 0.5,
        damageMultiplier: 0.25,
        element: 'fire',
        color: '#FF5400',
      });
    }
  }

  private updateTelegraphs(dt: number): void {
    const p = this.state.player;

    for (let i = this.state.telegraphs.length - 1; i >= 0; i--) {
      const tg = this.state.telegraphs[i];
      tg.elapsed += dt;
      if (tg.elapsed < tg.duration) continue;

      // Detonate!
      this.state.telegraphs.splice(i, 1);

      if (tg.owner === 'player') {
        this.spawnRingParticle(tg.x, tg.y, tg.color, tg.radius);
        this.spawnBurstParticles(tg.x, tg.y, tg.color, 22);
        this.addShake(0.2, 5);
        sfx.play('fireball');
        const hit = this.hitEnemiesInCircle(
          tg.x,
          tg.y,
          tg.radius,
          tg.damageMultiplier,
          tg.element,
          tg.secondaryElement,
          tg.fromSp
        );
        if (hit && !p.spActive) gainSp(p, 5);

        if (tg.leavesBurnPatch) {
          this.state.hazards.push({
            id: createUid('hz'),
            owner: 'player',
            kind: 'burn',
            x: tg.x,
            y: tg.y,
            radius: tg.radius * 0.8,
            remaining: 3.0,
            duration: 3.0,
            tickInterval: 0.6,
            tickTimer: 0.6,
            damageMultiplier: 0.3,
            element: 'fire',
            color: '#FF5400',
          });
        }
      } else {
        // Enemy telegraph detonation
        this.addShake(0.22, 6);
        sfx.play('fireball');
        if (tg.shape === 'circle') {
          this.spawnRingParticle(tg.x, tg.y, '#FF2E4C', tg.radius);
          this.spawnBurstParticles(tg.x, tg.y, '#FF2E4C', 18);
          if (dist(p.x, p.y, tg.x, tg.y) <= tg.radius + p.radius * 0.6) {
            const ang = angleBetween(tg.x, tg.y, p.x, p.y);
            this.damagePlayer(tg.baseAtk, tg.damageMultiplier, ang, tg.knockback ?? 6);
          }
          if (!this.state.pet.ko && dist(this.state.pet.x, this.state.pet.y, tg.x, tg.y) <= tg.radius) {
            this.damagePet(tg.baseAtk * tg.damageMultiplier * 0.6);
          }
        } else {
          // Rectangle wave
          const ang = tg.angle ?? 0;
          const len = tg.length ?? 10;
          const halfW = (tg.width ?? 2.2) * 0.5;
          const ex = tg.x + Math.cos(ang) * len;
          const ey = tg.y + Math.sin(ang) * len;
          this.spawnBurstParticles(tg.x + Math.cos(ang) * (len * 0.5), tg.y + Math.sin(ang) * (len * 0.5), '#B550FF', 20);
          if (this.pointToSegmentDist(p.x, p.y, tg.x, tg.y, ex, ey) <= halfW + p.radius * 0.5) {
            this.damagePlayer(tg.baseAtk, tg.damageMultiplier, ang, 7);
          }
        }
      }
    }
  }

  private updateHazards(dt: number): void {
    const p = this.state.player;
    for (let i = this.state.hazards.length - 1; i >= 0; i--) {
      const hz = this.state.hazards[i];
      hz.remaining -= dt;
      hz.tickTimer -= dt;

      if (hz.kind === 'frost_trap') {
        if (!hz.triggered) {
          const hitEnemy = this.state.enemies.find((e) => dist(e.x, e.y, hz.x, hz.y) <= hz.radius + e.radius);
          if (hitEnemy) {
            hz.triggered = true;
            hz.remaining = 0;
            sfx.play('frost');
            this.spawnRingParticle(hz.x, hz.y, '#38BDF8', hz.radius);
            this.spawnBurstParticles(hz.x, hz.y, '#7DD3FC', 16);
            for (const e of [...this.state.enemies]) {
              if (dist(e.x, e.y, hz.x, hz.y) <= hz.radius + e.radius) {
                this.damageEnemy(e, hz.damageMultiplier, hz.element);
                e.slowPct = Math.max(e.slowPct, hz.slowPct ?? 0.45);
                e.slowTimer = Math.max(e.slowTimer, hz.slowDur ?? 3.5);
              }
            }
          }
        }
      } else if (hz.tickTimer <= 0) {
        hz.tickTimer = hz.tickInterval;
        for (const e of [...this.state.enemies]) {
          if (dist(e.x, e.y, hz.x, hz.y) <= hz.radius + e.radius) {
            this.damageEnemy(e, hz.damageMultiplier, hz.element);
            if (hz.slowPct && hz.slowDur) {
              e.slowPct = Math.max(e.slowPct, hz.slowPct);
              e.slowTimer = Math.max(e.slowTimer, hz.slowDur);
            }
            if (!p.spActive) gainSp(p, 1);
          }
        }
      }

      if (hz.remaining <= 0) {
        this.state.hazards.splice(i, 1);
      }
    }
  }

  private updateLoot(dt: number): void {
    const p = this.state.player;
    for (let i = this.state.loot.length - 1; i >= 0; i--) {
      const l = this.state.loot[i];
      l.age += dt;
      if (l.z > 0 || l.vz !== 0) {
        l.z += l.vz * dt;
        l.vz -= 12 * dt;
        if (l.z <= 0) {
          l.z = 0;
          l.vz = 0;
        }
      }

      const d = dist(p.x, p.y, l.x, l.y);
      if (l.kind === 'gold' || l.kind === 'potion') {
        if (d <= 2.6) {
          // Magnet pull toward player
          const ang = angleBetween(l.x, l.y, p.x, p.y);
          l.x += Math.cos(ang) * 9.5 * dt;
          l.y += Math.sin(ang) * 9.5 * dt;
          if (d <= 0.75) {
            this.tryPickupLoot(l);
          }
        }
      } else if (l.kind === 'equipment' && l.age > 0.35 && d <= 1.3) {
        this.tryPickupLoot(l);
      }
    }
  }

  private tryPickupLoot(l: LootDrop): void {
    const idx = this.state.loot.indexOf(l);
    if (idx === -1) return;
    const p = this.state.player;

    if (l.kind === 'gold') {
      const amt = l.goldAmount ?? 10;
      p.gold += amt;
      this.state.statsSummary.goldEarned += amt;
      this.spawnFloatingText(p.x, p.y - 0.3, `+${amt} Gold`, '#FFD166', 13);
      sfx.play('gold');
      this.state.loot.splice(idx, 1);
      return;
    }

    if (l.kind === 'potion') {
      if (p.potions < MAX_POTIONS) {
        p.potions += 1;
        this.spawnFloatingText(p.x, p.y - 0.3, '+1 Potion', '#4ADE80', 13);
        sfx.play('gold');
      } else {
        p.gold += 15;
        this.spawnFloatingText(p.x, p.y - 0.3, '+15 Gold (Potions Full)', '#FFD166', 12);
      }
      this.state.loot.splice(idx, 1);
      return;
    }

    if (l.kind === 'equipment' && l.item) {
      if (p.bag.length >= MAX_BAG_SIZE) {
        this.spawnFloatingText(l.x, l.y - 0.3, 'Bag Full — Salvage in Inventory (I)', '#FBBF24', 13);
        return;
      }
      p.bag.push(l.item);
      const rDef = RARITY_BY_TIER[l.item.rarity];
      this.spawnFloatingText(p.x, p.y - 0.4, `[${l.item.rarity}] ${l.item.name}`, rDef.color, 14);
      sfx.play(rDef.index >= 5 ? 'lootRare' : 'lootDrop');
      this.state.loot.splice(idx, 1);
    }
  }

  private updateVfx(dt: number): void {
    for (let i = this.state.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.state.floatingTexts[i];
      ft.age += dt;
      ft.x += ft.vx * dt;
      ft.y += ft.vy * dt;
      ft.z += 1.3 * dt;
      if (ft.age >= ft.lifetime) this.state.floatingTexts.splice(i, 1);
    }

    for (let i = this.state.particles.length - 1; i >= 0; i--) {
      const pt = this.state.particles[i];
      pt.age += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      if (pt.gravity) pt.vz -= pt.gravity * dt;
      if (pt.z < 0) pt.z = 0;
      if (pt.age >= pt.lifetime) this.state.particles.splice(i, 1);
    }

    for (let i = this.state.slashes.length - 1; i >= 0; i--) {
      const sl = this.state.slashes[i];
      sl.age += dt;
      if (sl.age >= sl.lifetime) this.state.slashes.splice(i, 1);
    }

    for (let i = this.state.clickMarkers.length - 1; i >= 0; i--) {
      const cm = this.state.clickMarkers[i];
      cm.age += dt;
      if (cm.age >= cm.lifetime) this.state.clickMarkers.splice(i, 1);
    }

    for (let i = this.state.afterimages.length - 1; i >= 0; i--) {
      const ai = this.state.afterimages[i];
      ai.age += dt;
      if (ai.age >= ai.lifetime) this.state.afterimages.splice(i, 1);
    }

    if (this.state.banner) {
      this.state.banner.age += dt;
      if (this.state.banner.age >= this.state.banner.duration) {
        this.state.banner = null;
      }
    }
  }

  private updateCamera(dt: number): void {
    const cam = this.state.camera;
    const p = this.state.player;
    const lerp = 1 - Math.exp(-8 * dt);
    cam.x += (p.x - cam.x) * lerp;
    cam.y += (p.y - cam.y) * lerp;
    if (cam.shakeTime > 0) {
      cam.shakeTime = Math.max(0, cam.shakeTime - dt);
    }
  }

  private constrainToRoom(ent: { x: number; y: number; radius: number }): void {
    const room = this.state.room;
    const pad = 1.4 + ent.radius;
    ent.x = clamp(ent.x, pad, room.width - pad);
    ent.y = clamp(ent.y, pad, room.height - pad);

    for (const prop of room.props) {
      if (!prop.solid) continue;
      const d = dist(ent.x, ent.y, prop.x, prop.y);
      const minDist = ent.radius + prop.radius;
      if (d > 0 && d < minDist) {
        const ang = angleBetween(prop.x, prop.y, ent.x, ent.y);
        ent.x = prop.x + Math.cos(ang) * minDist;
        ent.y = prop.y + Math.sin(ang) * minDist;
      }
    }
  }

  private pointToSegmentDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return dist(px, py, x1, y1);
    const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    return dist(px, py, x1 + t * dx, y1 + t * dy);
  }

  // === VFX HELPERS ===
  private triggerHitStop(duration: number): void {
    this.state.hitStopTimer = Math.max(this.state.hitStopTimer, duration);
  }

  private addShake(duration: number, intensity: number): void {
    this.state.camera.shakeTime = Math.max(this.state.camera.shakeTime, duration);
    this.state.camera.shakeIntensity = Math.max(this.state.camera.shakeIntensity, intensity);
  }

  public showBanner(text: string, subtext: string | undefined, color: string, duration: number): void {
    this.state.banner = { text, subtext, color, age: 0, duration };
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string, size: number, isCrit = false): void {
    this.state.floatingTexts.push({
      id: createUid('ft'),
      x,
      y,
      z: 0.6,
      text,
      color,
      size,
      isCrit,
      age: 0,
      lifetime: isCrit ? 0.95 : 0.78,
      vx: (Math.random() - 0.5) * 0.8,
      vy: -0.4,
    });
  }

  private spawnBurstParticles(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.5 + Math.random() * 4.5;
      this.state.particles.push({
        x,
        y,
        z: 0.3 + Math.random() * 0.4,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        vz: 1.5 + Math.random() * 3,
        size: 3 + Math.random() * 4,
        color,
        alpha: 1,
        age: 0,
        lifetime: 0.3 + Math.random() * 0.28,
        gravity: 8,
        additive: true,
        shape: i % 2 === 0 ? 'spark' : 'circle',
      });
    }
  }

  private spawnRingParticle(x: number, y: number, color: string, radius: number): void {
    this.state.particles.push({
      x,
      y,
      z: 0.05,
      vx: 0,
      vy: 0,
      vz: 0,
      size: radius,
      color,
      alpha: 0.9,
      age: 0,
      lifetime: 0.35,
      additive: true,
      shape: 'ring',
    });
  }

  private spawnHealParticles(x: number, y: number): void {
    for (let i = 0; i < 8; i++) {
      this.state.particles.push({
        x: x + (Math.random() - 0.5) * 1.1,
        y: y + (Math.random() - 0.5) * 0.7,
        z: 0.2,
        vx: 0,
        vy: 0,
        vz: 2.2 + Math.random() * 1.5,
        size: 7,
        color: '#4ADE80',
        alpha: 1,
        age: 0,
        lifetime: 0.65,
        shape: 'plus',
      });
    }
  }

  private spawnLineAfterimages(x1: number, y1: number, x2: number, y2: number, color: string): void {
    const facing: 1 | -1 = x2 >= x1 ? 1 : -1;
    for (let i = 0; i < 4; i++) {
      const t = i / 4;
      this.state.afterimages.push({
        x: x1 + (x2 - x1) * t,
        y: y1 + (y2 - y1) * t,
        facing,
        color,
        age: i * 0.03,
        lifetime: 0.26,
      });
    }
  }
}
