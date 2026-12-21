import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  applyXpGain,
  attemptUpgrade,
  calculateDamage,
  canActivateSp,
  computePlayerStats,
  createStarterEquipment,
  drainSp,
  gainSp,
  generateEquipment,
  getEffectiveItemStats,
  getFloorScale,
  getSalvageValue,
  getUpgradeStep,
  rollRarity,
  upgradeSpCard,
  xpForNextLevel,
} from '../combat';
import {
  CLASSES,
  DASH_COOLDOWN,
  DASH_DURATION,
  DEFAULT_WING_STYLE,
  ENEMIES,
  getSpUpgradeStats,
  MAX_BAG_SIZE,
  PET_REVIVE_SECONDS,
  POTION_COOLDOWN,
  RARITY_BY_TIER,
  RARITY_TABLE,
  SP_ACTIVATION_THRESHOLD,
  SP_DRAIN_PER_SEC,
  SP_MAX,
  SP_MAX_UPGRADE,
  UPGRADE_TABLE,
} from '../data';
import { GameWorld } from '../world';
import { AssetRegistry, normalizeAssetKey } from '../../art/assetRegistry';
import { sfx } from '../../audio/sfx';
import type { ClassId, EquipmentItem, RarityTier } from '../../types';

// Provide a minimal window stub for Node test environments because sfx.unlock()
// accesses window.AudioContext directly without a typeof window guard.
const originalWindow = globalThis.window;

beforeEach(() => {
  sfx.setMuted(true);
  if (typeof globalThis.window === 'undefined') {
    (globalThis as unknown as { window: Record<string, unknown> }).window = {};
  }
});

afterEach(() => {
  if (originalWindow === undefined) {
    delete (globalThis as unknown as { window?: unknown }).window;
  } else {
    globalThis.window = originalWindow;
  }
});

/** Helper to step the world simulation forward by `seconds` in fixed 1/60s ticks. */
function stepWorld(world: GameWorld, seconds: number, step = 1 / 60): void {
  let remaining = seconds;
  while (remaining > 1e-6) {
    const dt = Math.min(step, remaining);
    world.update(dt);
    remaining -= dt;
  }
}

describe('1. Combat Math & Damage Formulas', () => {
  it('calculates base damage with defense mitigation and no NaN/negative values', () => {
    // Deterministic rng returning 0.5 -> no crit (0.5 >= 0.08), variance = 0.95 + 0.5*0.1 = 1.0
    const rng = () => 0.5;
    const res = calculateDamage({
      attackerAtk: 40,
      skillMultiplier: 1.0,
      targetDef: 25,
      critChance: 0.08,
      rng,
    });
    // Raw 40 * Mitigation (100/125 = 0.8) * 1.0 = 32
    expect(res.damage).toBe(32);
    expect(res.isCrit).toBe(false);
    expect(res.elementalMatch).toBe(false);
    expect(res.elementBonus).toBe(1.0);
  });

  it('applies critical hit multiplier (1.65x) when roll < critChance', () => {
    let call = 0;
    // 1st call: crit roll (0.01 < 0.15 => crit), 2nd call: variance (0.5 => 1.0)
    const rng = () => (call++ === 0 ? 0.01 : 0.5);
    const res = calculateDamage({
      attackerAtk: 100,
      skillMultiplier: 1.0,
      targetDef: 0,
      critChance: 0.15,
      rng,
    });
    expect(res.isCrit).toBe(true);
    expect(res.damage).toBe(165);
  });

  it('applies full elemental fairy bonus on matching element and 25% resonance on non-matching', () => {
    const rng = () => 0.5;
    const matching = calculateDamage({
      attackerAtk: 100,
      skillMultiplier: 1.0,
      targetDef: 0,
      critChance: 0,
      skillElement: 'fire',
      fairyElement: 'fire',
      fairyElementPct: 40,
      rng,
    });
    expect(matching.elementalMatch).toBe(true);
    expect(matching.elementBonus).toBeCloseTo(1.4, 5);
    expect(matching.damage).toBe(140);

    const nonMatching = calculateDamage({
      attackerAtk: 100,
      skillMultiplier: 1.0,
      targetDef: 0,
      critChance: 0,
      skillElement: 'water',
      fairyElement: 'fire',
      fairyElementPct: 40,
      rng,
    });
    expect(nonMatching.elementalMatch).toBe(false);
    expect(nonMatching.elementBonus).toBeCloseTo(1.1, 5); // 40 * 0.25 = 10%
    expect(nonMatching.damage).toBe(110);
  });

  it('matches secondaryElement (e.g., Inferno Red Mage Fire/Light Phoenix skills)', () => {
    const rng = () => 0.5;
    const res = calculateDamage({
      attackerAtk: 100,
      skillMultiplier: 1.0,
      targetDef: 0,
      critChance: 0,
      skillElement: 'fire',
      skillSecondaryElement: 'light',
      fairyElement: 'light',
      fairyElementPct: 30,
      rng,
    });
    expect(res.elementalMatch).toBe(true);
    expect(res.elementBonus).toBeCloseTo(1.3, 5);
    expect(res.damage).toBe(130);
  });

  it('applies SP active 1.20x damage multiplier', () => {
    const rng = () => 0.5;
    const base = calculateDamage({
      attackerAtk: 100,
      skillMultiplier: 1.0,
      targetDef: 0,
      critChance: 0,
      isSpActive: false,
      rng,
    });
    const sp = calculateDamage({
      attackerAtk: 100,
      skillMultiplier: 1.0,
      targetDef: 0,
      critChance: 0,
      isSpActive: true,
      rng,
    });
    expect(base.damage).toBe(100);
    expect(sp.damage).toBe(120);
  });

  it('never returns NaN, zero, or negative damage under extreme inputs', () => {
    const rng = () => 0.0;
    const zeroAtk = calculateDamage({
      attackerAtk: 0,
      skillMultiplier: 1.0,
      targetDef: 99999,
      critChance: 0,
      rng,
    });
    expect(Number.isNaN(zeroAtk.damage)).toBe(false);
    expect(zeroAtk.damage).toBe(1);

    const negDef = calculateDamage({
      attackerAtk: 50,
      skillMultiplier: 1.0,
      targetDef: -500, // clamped to 0 in mitigation
      critChance: 0,
      rng: () => 0.5,
    });
    expect(Number.isNaN(negDef.damage)).toBe(false);
    expect(negDef.damage).toBe(50);
  });
});

describe('2. Leveling Curve & Stat Scaling', () => {
  it('matches GDD XP curve for Levels 1 through 6', () => {
    expect(xpForNextLevel(1)).toBe(100);
    expect(xpForNextLevel(2)).toBe(135);
    expect(xpForNextLevel(3)).toBe(182);
    expect(xpForNextLevel(4)).toBe(246);
    expect(xpForNextLevel(5)).toBe(332);
  });

  it('scales stats per class on level up, restores HP/MP to full, and caps at Lv 20', () => {
    const classes: ClassId[] = ['swordsman', 'archer', 'mage'];
    for (const cid of classes) {
      const world = new GameWorld(cid);
      world.startNewRun(cid);
      const p = world.state.player;
      const cls = CLASSES[cid];
      const lv1Stats = { ...p.stats };

      // Damage player slightly before leveling
      p.hp = 10;
      p.mp = 5;

      const res = applyXpGain(p, 100); // exact Lv 1 -> 2
      expect(res.leveledUp).toBe(true);
      expect(res.newLevel).toBe(2);
      expect(p.xp).toBe(0);
      expect(p.xpToNext).toBe(135);
      expect(p.stats.maxHp).toBe(lv1Stats.maxHp + cls.hpPerLevel);
      expect(p.stats.maxMp).toBe(lv1Stats.maxMp + cls.mpPerLevel);
      expect(p.stats.atk).toBe(lv1Stats.atk + cls.atkPerLevel);
      expect(p.stats.def).toBe(Math.round(cls.baseDef + cls.defPerLevel * 1 + getEffectiveItemStats(p.equipment.armor).def));
      // Full HP & MP restored
      expect(p.hp).toBe(p.stats.maxHp);
      expect(p.mp).toBe(p.stats.maxMp);

      // Massive XP caps at level 20
      applyXpGain(p, 10_000_000);
      expect(p.level).toBe(20);
      expect(Number.isNaN(p.stats.atk)).toBe(false);
      expect(Number.isNaN(p.stats.def)).toBe(false);
    }
  });

  it('scales NosMate pet stats with player level', () => {
    const world = new GameWorld('swordsman');
    world.startNewRun('swordsman');
    expect(world.state.pet.maxHp).toBe(120);
    expect(world.state.pet.atk).toBe(12);
    expect(world.state.pet.def).toBe(10);

    world.state.player.level = 5;
    world.syncPetStats(true);
    expect(world.state.pet.maxHp).toBe(120 + 22 * 4);
    expect(world.state.pet.atk).toBe(12 + 3 * 4);
    expect(world.state.pet.def).toBe(10 + 2 * 4);
  });
});

describe('3. SP Card Gauge & Transformation Rules', () => {
  it('gains SP in Base form, caps at 100, and does not gain SP while active', () => {
    const world = new GameWorld('swordsman');
    world.startNewRun('swordsman');
    const p = world.state.player;
    expect(p.sp).toBe(30); // starts at 30

    gainSp(p, 15);
    expect(p.sp).toBe(45);

    gainSp(p, 200);
    expect(p.sp).toBe(SP_MAX);

    p.spActive = true;
    p.sp = 50;
    gainSp(p, 20);
    expect(p.sp).toBe(50); // no SP gain while transformed
  });

  it('cannot transform below 25 SP and transforms cleanly at >= 25 SP with stat boosts and skill swap', () => {
    const world = new GameWorld('swordsman');
    world.startNewRun('swordsman');
    const p = world.state.player;

    p.sp = SP_ACTIVATION_THRESHOLD - 1; // 24
    expect(canActivateSp(p)).toBe(false);
    world.toggleSp();
    expect(p.spActive).toBe(false);

    const baseMove = p.stats.moveSpeed;
    const baseDef = p.stats.def;
    expect(world.getActiveSkills()[0].id).toBe('sw_triple_slash');

    p.sp = SP_ACTIVATION_THRESHOLD; // 25
    expect(canActivateSp(p)).toBe(true);
    world.toggleSp();
    expect(p.spActive).toBe(true);
    const spBonus = getSpUpgradeStats(p.spUpgrade);
    expect(p.stats.moveSpeed).toBeCloseTo(baseMove * 1.15, 5);
    expect(p.stats.def).toBe(Math.round(baseDef * 1.15) + spBonus.bonusDef);
    expect(world.getActiveSkills()[0].id).toBe('sp_sw_blazing_wave');
    expect(world.getActiveSkills().every((s) => s.isSpSkill)).toBe(true);

    // Manual toggle off preserves remaining SP and restores base stats & skills
    p.sp = 18;
    world.toggleSp();
    expect(p.spActive).toBe(false);
    expect(p.sp).toBe(18);
    expect(p.stats.moveSpeed).toBeCloseTo(baseMove, 5);
    expect(p.stats.def).toBe(baseDef);
    expect(world.getActiveSkills()[0].id).toBe('sw_triple_slash');
  });

  it('initializes starter +1 SP wings, upgrades SP card up to +15 safely, and switches wing styles', () => {
    const world = new GameWorld('archer');
    world.startNewRun('archer');
    const p = world.state.player;

    expect(p.spUpgrade).toBe(1);
    expect(p.wingStyle).toBe(DEFAULT_WING_STYLE.archer);

    // Switch wing style
    world.setWingStyle('demon');
    expect(p.wingStyle).toBe('demon');

    // Upgrade +1 -> +2 with deterministic success
    p.gold = 500;
    const step1 = getSpUpgradeStats(1);
    const okRes = upgradeSpCard(p, () => 0.0);
    expect(okRes.ok).toBe(true);
    expect(okRes.succeeded).toBe(true);
    expect(okRes.newLevel).toBe(2);
    expect(p.gold).toBe(500 - step1.goldCost);

    // Safe-on-fail at higher tier (+5 -> +6)
    p.spUpgrade = 5;
    p.gold = 1000;
    const failRes = upgradeSpCard(p, () => 0.999);
    expect(failRes.ok).toBe(true);
    expect(failRes.succeeded).toBe(false);
    expect(failRes.newLevel).toBe(5);
    expect(p.spUpgrade).toBe(5);

    // Cap at +15 and verify SP active stats include +15 bonuses
    p.spUpgrade = SP_MAX_UPGRADE;
    const maxRes = upgradeSpCard(p, () => 0.0);
    expect(maxRes.ok).toBe(false);
    expect(maxRes.newLevel).toBe(SP_MAX_UPGRADE);

    const baseStats = computePlayerStats(p);
    p.sp = 50;
    world.toggleSp();
    const sp15Bonus = getSpUpgradeStats(SP_MAX_UPGRADE);
    expect(p.stats.atk).toBe(baseStats.atk + sp15Bonus.bonusAtk);
    expect(p.stats.def).toBe(Math.round(baseStats.def * 1.15) + sp15Bonus.bonusDef);
    expect(p.stats.fairyElementPct).toBe(baseStats.fairyElementPct + sp15Bonus.bonusElementPct);
  });

  it('drains SP at 4.0/sec while active and auto-reverts at 0 SP', () => {
    const world = new GameWorld('mage');
    world.startNewRun('mage');
    const p = world.state.player;
    p.sp = 25;
    world.toggleSp();
    expect(p.spActive).toBe(true);

    // Drain for 2 seconds -> 25 - 8 = 17
    const revertedMid = drainSp(p, 2.0);
    expect(revertedMid).toBe(false);
    expect(p.sp).toBeCloseTo(25 - SP_DRAIN_PER_SEC * 2.0, 5);
    expect(p.spActive).toBe(true);

    // Drain remaining (5s > 4.25s needed)
    const revertedEnd = drainSp(p, 5.0);
    expect(revertedEnd).toBe(true);
    expect(p.sp).toBe(0);
    expect(p.spActive).toBe(false);
    expect(world.getActiveSkills()[0].isSpSkill).toBe(false);
  });
});

describe('4. Hybrid Controls & Simulation', () => {
  it('supports click-to-move and WASD immediately cancels active click-to-move', () => {
    const world = new GameWorld('archer');
    world.startNewRun('archer');
    const p = world.state.player;
    // Clear enemies so they don't interfere
    world.state.enemies = [];

    const startX = p.x;
    world.handleLeftClick(startX + 6, p.y);
    expect(p.moveTarget).not.toBeNull();

    stepWorld(world, 0.25);
    expect(p.x).toBeGreaterThan(startX + 0.5);

    // Press W -> immediately cancels click-to-move and moves upward (-Y)
    const yBeforeW = p.y;
    world.keys.add('w');
    stepWorld(world, 0.25);
    expect(p.moveTarget).toBeNull();
    expect(p.y).toBeLessThan(yBeforeW - 0.5);
    world.keys.clear();
  });

  it('casts skills 1-4 with MP deduction and cooldown enforcement across all 3 classes', () => {
    const classes: ClassId[] = ['swordsman', 'archer', 'mage'];
    for (const cid of classes) {
      const world = new GameWorld(cid);
      world.startNewRun(cid);
      const p = world.state.player;
      world.state.enemies = [];
      world.setMouseWorld(p.x + 4, p.y);

      const skills = world.getActiveSkills();
      for (let i = 0; i < 4; i++) {
        const idx = i as 0 | 1 | 2 | 3;
        p.mp = p.stats.maxMp;
        const mpBefore = p.mp;
        world.castSkill(idx);
        expect(p.mp).toBe(mpBefore - skills[i].mpCost);
        expect(p.skillCooldowns[i]).toBe(skills[i].cooldown);

        // Attempting to recast immediately while on CD does not deduct MP
        const mpAfterFirst = p.mp;
        world.castSkill(idx);
        expect(p.mp).toBe(mpAfterFirst);
      }

      // Insufficient MP prevents cast
      p.skillCooldowns = [0, 0, 0, 0];
      p.mp = 0;
      world.castSkill(0);
      expect(p.skillCooldowns[0]).toBe(0);
    }
  });

  it('grants dash burst movement and i-frames (invulnTimer) blocking damage', () => {
    const world = new GameWorld('swordsman');
    world.startNewRun('swordsman');
    const p = world.state.player;
    world.state.enemies = [];
    const startX = p.x;
    world.setMouseWorld(p.x + 10, p.y);

    world.dash();
    expect(p.dashTimer).toBe(DASH_DURATION);
    expect(p.invulnTimer).toBeGreaterThanOrEqual(DASH_DURATION);
    expect(p.dashCooldown).toBe(DASH_COOLDOWN);

    // Place an enemy telegraph that detonates immediately during dash i-frames
    const hpBefore = p.hp;
    world.state.telegraphs.push({
      id: 'test_tg',
      owner: 'enemy',
      shape: 'circle',
      x: p.x,
      y: p.y,
      radius: 10,
      elapsed: 0.99,
      duration: 1.0,
      damageMultiplier: 5.0,
      baseAtk: 100,
      element: 'shadow',
      color: '#FF2E4C',
    });

    stepWorld(world, 0.05);
    expect(p.hp).toBe(hpBefore); // i-frames blocked damage

    stepWorld(world, DASH_DURATION);
    expect(p.x).toBeGreaterThan(startX + 2.5);
  });

  it('recovers 45% HP and 35% MP on F potion and enforces 5s cooldown', () => {
    const world = new GameWorld('swordsman');
    world.startNewRun('swordsman');
    const p = world.state.player;
    world.state.enemies = [];

    p.hp = 50;
    p.mp = 10;
    const potionsBefore = p.potions;

    world.drinkPotion();
    expect(p.potions).toBe(potionsBefore - 1);
    expect(p.potionCooldown).toBe(POTION_COOLDOWN);
    expect(p.hp).toBe(50 + Math.round(p.stats.maxHp * 0.45));
    expect(p.mp).toBe(10 + Math.round(p.stats.maxMp * 0.35));

    // Cooldown prevents drinking another immediately
    world.drinkPotion();
    expect(p.potions).toBe(potionsBefore - 1);
  });

  it('pauses world simulation when Inventory is toggled open', () => {
    const world = new GameWorld('swordsman');
    world.startNewRun('swordsman');
    const p = world.state.player;
    p.skillCooldowns[0] = 3.0;

    world.toggleInventory();
    expect(world.state.mode).toBe('inventory');

    stepWorld(world, 1.5);
    // Cooldowns must not tick down while inventory is open
    expect(p.skillCooldowns[0]).toBe(3.0);

    world.toggleInventory();
    expect(world.state.mode).toBe('playing');
    stepWorld(world, 1.0);
    expect(p.skillCooldowns[0]).toBeLessThan(2.1);
  });
});

describe('5. NosMate Pet Companion', () => {
  it('follows player, teleports if > 12u away, auto-attacks nearby enemies, and auto-revives after 12s KO', () => {
    const world = new GameWorld('swordsman');
    world.startNewRun('swordsman');
    const p = world.state.player;
    const pet = world.state.pet;

    // 1. Teleport when > 12u away
    world.state.enemies = [];
    pet.x = 25;
    pet.y = 20;
    stepWorld(world, 0.1);
    expect(Math.hypot(pet.x - p.x, pet.y - p.y)).toBeLessThan(4.0);

    // 2. Auto-attack nearby enemy
    world.enterRoom(1, false);
    const enemy = world.state.enemies[0];
    enemy.x = p.x + 2.0;
    enemy.y = p.y;
    const enemyHpBefore = enemy.hp;
    // Keep enemy stunned so it doesn't move away
    enemy.stunTimer = 5.0;

    stepWorld(world, 1.5);
    expect(enemy.hp).toBeLessThan(enemyHpBefore);

    // 3. KO and 12s auto-revive (clear enemies so stationary player isn't defeated during 12s wait)
    world.state.enemies = [];
    pet.hp = 0;
    pet.ko = true;
    pet.reviveTimer = PET_REVIVE_SECONDS;

    stepWorld(world, 6.0);
    expect(pet.ko).toBe(true);
    expect(pet.reviveTimer).toBeCloseTo(6.0, 0);

    stepWorld(world, 6.2);
    expect(pet.ko).toBe(false);
    expect(pet.hp).toBe(pet.maxHp);
  });
});

describe('6. Loot, Rarity (r0-r7), Equipping, Salvaging & Upgrade Anvil', () => {
  it('rolls valid r0-r7 rarities, respects minTier, and generates valid equipment stats', () => {
    const validTiers = new Set<RarityTier>(RARITY_TABLE.map((r) => r.tier));
    for (let i = 0; i < 100; i++) {
      const tier = rollRarity(1, 'r0');
      expect(validTiers.has(tier)).toBe(true);
    }

    for (let i = 0; i < 40; i++) {
      const highTier = rollRarity(3, 'r4');
      expect(RARITY_BY_TIER[highTier].index).toBeGreaterThanOrEqual(4);
    }

    const r5Weapon = generateEquipment(2, 'archer', 'weapon', 'r5', () => 0.1);
    expect(r5Weapon.slot).toBe('weapon');
    expect(RARITY_BY_TIER[r5Weapon.rarity].index).toBeGreaterThanOrEqual(5);
    expect(r5Weapon.atk).toBeGreaterThan(0);
    expect(r5Weapon.critChance).toBeGreaterThan(0); // r4+ grants critChance

    const fairy = generateEquipment(1, 'mage', 'fairy', 'r4', () => 0.2);
    expect(fairy.slot).toBe('fairy');
    expect(['fire', 'water', 'light', 'shadow']).toContain(fairy.element);
    expect(fairy.elementPct).toBeGreaterThanOrEqual(15);
    expect(fairy.elementPct).toBeLessThanOrEqual(65);
  });

  it('equips items from bag (updating stats live), salvages for gold, and respects 16-slot bag cap', () => {
    const world = new GameWorld('swordsman');
    world.startNewRun('swordsman');
    const p = world.state.player;

    const strongWeapon: EquipmentItem = {
      id: 'test_wep_r7',
      name: 'Legendary NosRift Edge',
      slot: 'weapon',
      rarity: 'r7',
      itemLevel: 3,
      upgradeLevel: 0,
      atk: 80,
      critChance: 0.1,
    };
    const oldWeaponId = p.equipment.weapon.id;
    const oldAtk = p.stats.atk;

    p.bag.push(strongWeapon);
    expect(world.equipItem(strongWeapon.id)).toBe(true);
    expect(p.equipment.weapon.id).toBe(strongWeapon.id);
    expect(p.stats.atk).toBeGreaterThan(oldAtk);
    expect(p.bag.some((i) => i.id === oldWeaponId)).toBe(true);

    // Salvage old weapon
    const goldBefore = p.gold;
    const expectedSalvage = getSalvageValue(p.bag[0]);
    const salvaged = world.salvageItem(oldWeaponId);
    expect(salvaged).toBe(expectedSalvage);
    expect(p.gold).toBe(goldBefore + expectedSalvage);
    expect(p.bag.length).toBe(0);

    // Bag full (16/16) refuses ground equipment pickup
    for (let i = 0; i < MAX_BAG_SIZE; i++) {
      p.bag.push(generateEquipment(1, 'swordsman', 'weapon'));
    }
    expect(p.bag.length).toBe(MAX_BAG_SIZE);

    world.state.loot.push({
      id: 'lt_overflow',
      kind: 'equipment',
      x: p.x,
      y: p.y,
      z: 0,
      vz: 0,
      age: 1.0,
      item: generateEquipment(1, 'swordsman', 'armor'),
    });
    world.state.enemies = [];
    stepWorld(world, 0.1);
    expect(p.bag.length).toBe(MAX_BAG_SIZE);
    expect(world.state.loot.some((l) => l.id === 'lt_overflow')).toBe(true);
  });

  it('upgrades items from +0 to +7 with exact gold costs and safe-on-fail behavior', () => {
    const expectedCosts = [60, 110, 180, 280, 420, 620, 900];
    expect(UPGRADE_TABLE.map((s) => s.goldCost)).toEqual(expectedCosts);

    const { weapon } = createStarterEquipment('swordsman');
    expect(weapon.upgradeLevel).toBe(0);

    // Insufficient gold fails without spending gold
    const noGold = attemptUpgrade(weapon, 50, () => 0.0);
    expect(noGold.attempted).toBe(false);
    expect(noGold.goldSpent).toBe(0);
    expect(weapon.upgradeLevel).toBe(0);

    // Upgrade +0 -> +1 -> +2 (100% success)
    const u1 = attemptUpgrade(weapon, 500, () => 0.5);
    expect(u1.attempted).toBe(true);
    expect(u1.success).toBe(true);
    expect(u1.goldSpent).toBe(60);
    expect(weapon.upgradeLevel).toBe(1);

    const u2 = attemptUpgrade(weapon, 500, () => 0.5);
    expect(u2.success).toBe(true);
    expect(u2.goldSpent).toBe(110);
    expect(weapon.upgradeLevel).toBe(2);

    // Forced fail on +2 -> +3 (90% rate, rng = 0.99): spends gold, item stays safe at +2
    const u3Fail = attemptUpgrade(weapon, 500, () => 0.99);
    expect(u3Fail.attempted).toBe(true);
    expect(u3Fail.success).toBe(false);
    expect(u3Fail.goldSpent).toBe(180);
    expect(weapon.upgradeLevel).toBe(2);

    // Succeed all the way to +7
    for (let lvl = 2; lvl < 7; lvl++) {
      const step = getUpgradeStep(lvl)!;
      const res = attemptUpgrade(weapon, step.goldCost, () => 0.0);
      expect(res.success).toBe(true);
      expect(res.goldSpent).toBe(step.goldCost);
      expect(weapon.upgradeLevel).toBe(lvl + 1);
    }

    // Cannot upgrade beyond +7
    const maxRes = attemptUpgrade(weapon, 9999, () => 0.0);
    expect(maxRes.attempted).toBe(false);
    expect(weapon.upgradeLevel).toBe(7);

    // Verify +7 stat bonus (+135%)
    const eff = getEffectiveItemStats(weapon);
    expect(eff.atk).toBe(Math.round((weapon.atk ?? 0) * 2.35));
  });
});

describe('7. Time-Space Progression, Raid Boss & Death Recovery', () => {
  it('spawns waves, unlocks portal when room is cleared, and advances Room 1 -> 2 -> 3', () => {
    const world = new GameWorld('swordsman');
    world.startNewRun('swordsman');
    const p = world.state.player;

    expect(world.state.room.roomIndex).toBe(1);
    expect(world.state.room.portal.unlocked).toBe(false);
    expect(world.state.enemies.length).toBe(6); // Wave 1: 4 Seedle + 2 Wild Fox

    // Kill all Wave 1 enemies -> triggers Wave 2 (7 enemies)
    p.stats.atk = 9999;
    for (const e of [...world.state.enemies]) {
      e.x = p.x + 1.0;
      e.y = p.y;
    }
    world.setMouseWorld(p.x + 1.0, p.y);
    world.castSkill(0); // Triple Slash clears wave 1
    expect(world.state.room.currentWave).toBe(2);
    expect(world.state.enemies.length).toBe(7); // Wave 2: 3 Seedle + 2 Wild Fox + 2 Mandra
    expect(world.state.room.portal.unlocked).toBe(false);

    // Clear Wave 2 -> unlocks portal
    p.skillCooldowns = [0, 0, 0, 0];
    p.mp = p.stats.maxMp;
    for (const e of [...world.state.enemies]) {
      e.x = p.x + 1.0;
      e.y = p.y;
    }
    world.castSkill(0);
    expect(world.state.enemies.length).toBe(0);
    expect(world.state.room.cleared).toBe(true);
    expect(world.state.room.portal.unlocked).toBe(true);

    // Walk into portal -> triggers transition to Room 2
    p.x = world.state.room.portal.x;
    p.y = world.state.room.portal.y;
    stepWorld(world, 0.5); // completes 0.4s fade transition
    expect(world.state.room.roomIndex).toBe(2);
    expect(world.state.room.name).toBe('Whispering Ruins');

    // Enter Room 3 directly to verify Boss room setup
    world.enterRoom(3, false);
    expect(world.state.room.roomIndex).toBe(3);
    expect(world.state.room.isBossRoom).toBe(true);
    expect(world.state.enemies.length).toBe(1);
    expect(world.state.enemies[0].enemyId).toBe('dark_kenko_warlord');
    expect(world.state.enemies[0].isBoss).toBe(true);
  });

  it('handles Dark Kenko Warlord Phase 2 transition at <=55% HP, Loot Fountain, and Next Floor scaling', () => {
    const world = new GameWorld('swordsman');
    world.startNewRun('swordsman');
    world.enterRoom(3, false);

    const boss = world.state.enemies[0];
    expect(boss.phase).toBe(1);
    expect(boss.maxHp).toBe(ENEMIES.dark_kenko_warlord.hp);

    // Drop boss below 55% HP -> Phase 2 enrage + summons 3 adds (2 Wild Fox + 1 Mandra)
    boss.hp = Math.floor(boss.maxHp * 0.54);
    stepWorld(world, 0.1);
    expect(boss.phase).toBe(2);
    expect(boss.enraged).toBe(true);
    expect(boss.bossSummonedAdds).toBe(true);
    expect(world.state.enemies.length).toBe(4); // boss + 3 adds

    // Wait out boss 1s invuln, then defeat boss + adds
    stepWorld(world, 1.1);
    const p = world.state.player;
    p.stats.atk = 50_000;
    p.mp = p.stats.maxMp;
    p.skillCooldowns = [0, 0, 0, 0];
    for (const e of world.state.enemies) {
      e.x = p.x + 1.0;
      e.y = p.y;
    }
    world.setMouseWorld(p.x + 1.0, p.y);
    world.castSkill(0);

    expect(world.state.enemies.length).toBe(0);
    expect(world.state.statsSummary.bossesKilled).toBe(1);
    // Boss Loot Fountain: >= 3 equipment items (at least 1 r4+) and 2 potions
    const eqDrops = world.state.loot.filter((l) => l.kind === 'equipment');
    const potDrops = world.state.loot.filter((l) => l.kind === 'potion');
    expect(eqDrops.length).toBeGreaterThanOrEqual(3);
    expect(potDrops.length).toBeGreaterThanOrEqual(2);
    expect(eqDrops.some((l) => l.item && RARITY_BY_TIER[l.item.rarity].index >= 4)).toBe(true);

    // After 1.6s victory delay, mode becomes 'victory'
    stepWorld(world, 1.7);
    expect(world.state.mode).toBe('victory');

    // Advance to TS Floor 2: retains level/gold/gear and scales enemy HP/ATK
    const goldBefore = p.gold;
    const levelBefore = p.level;
    const weaponId = p.equipment.weapon.id;
    world.advanceToNextFloor();
    expect(world.state.floor).toBe(2);
    expect(world.state.mode).toBe('playing');
    expect(world.state.room.roomIndex).toBe(1);
    expect(p.gold).toBe(goldBefore);
    expect(p.level).toBe(levelBefore);
    expect(p.equipment.weapon.id).toBe(weaponId);

    const floor2Scale = getFloorScale(2);
    expect(floor2Scale.hpMult).toBeCloseTo(1.35, 5);
    expect(floor2Scale.atkMult).toBeCloseTo(1.22, 5);
    expect(floor2Scale.rewardMult).toBeCloseTo(1.3, 5);
    const f2Seedle = world.state.enemies.find((e) => e.enemyId === 'seedle')!;
    expect(f2Seedle.maxHp).toBe(Math.round(ENEMIES.seedle.hp * floor2Scale.hpMult));
  });

  it('triggers Defeat modal on player 0 HP and Retry Floor restores HP/MP while keeping gear/level/gold', () => {
    const world = new GameWorld('mage');
    world.startNewRun('mage');
    const p = world.state.player;
    p.gold = 555;
    applyXpGain(p, 150); // Lv 2
    const savedWeaponId = p.equipment.weapon.id;

    // Kill player with enemy telegraph
    p.hp = 5;
    world.state.telegraphs.push({
      id: 'lethal_tg',
      owner: 'enemy',
      shape: 'circle',
      x: p.x,
      y: p.y,
      radius: 5,
      elapsed: 0.99,
      duration: 1.0,
      damageMultiplier: 5.0,
      baseAtk: 200,
      element: 'shadow',
      color: '#FF2E4C',
    });
    stepWorld(world, 0.05);
    expect(p.hp).toBe(0);
    expect(world.state.mode).toBe('defeat');

    // Retry Floor restores HP/MP and resets to Room 1 while preserving progression
    world.retryCurrentFloor();
    expect(world.state.mode).toBe('playing');
    expect(world.state.room.roomIndex).toBe(1);
    expect(p.hp).toBe(p.stats.maxHp);
    expect(p.mp).toBe(p.stats.maxMp);
    expect(p.gold).toBe(555);
    expect(p.level).toBe(2);
    expect(p.equipment.weapon.id).toBe(savedWeaponId);
  });
});

describe('8. External AssetRegistry Mapping & Alias Resolution', () => {
  it('normalizes filenames, paths, and ART_SPEC <-> GDD aliases accurately', () => {
    expect(normalizeAssetKey('player_swordsman.png')).toBe('player.swordsman');
    expect(normalizeAssetKey('sprites/player_archer.webp')).toBe('player.archer');
    expect(normalizeAssetKey('SP_MAGE.PNG')).toBe('sp.mage');
    expect(normalizeAssetKey('enemy.dander')).toBe('enemy.seedle');
    expect(normalizeAssetKey('enemy_dander.png')).toBe('enemy.seedle');
    expect(normalizeAssetKey('dander.png')).toBe('enemy.seedle');
    expect(normalizeAssetKey('enemy.pii')).toBe('enemy.wild_fox');
    expect(normalizeAssetKey('enemy.mandragora')).toBe('enemy.mandra');
    expect(normalizeAssetKey('enemy.kenko')).toBe('enemy.stone_boing');
    expect(normalizeAssetKey('boss.ts_lord')).toBe('boss.dark_kenko_warlord');
    expect(normalizeAssetKey('boss_dark_kenko_warlord.png')).toBe('boss.dark_kenko_warlord');
    expect(normalizeAssetKey('pet_woolly.png')).toBe('pet.woolly');
    expect(normalizeAssetKey('portal.png')).toBe('portal.timespace');
  });

  it('registers, resolves via alias, lists, and clears image overrides', () => {
    const registry = new AssetRegistry();
    let changeCount = 0;
    const unsub = registry.onChange(() => {
      changeCount += 1;
    });

    const fakeImg = { width: 64, height: 64 } as unknown as HTMLImageElement;
    registry.registerImage('enemy_dander.png', fakeImg, { scale: 1.2 });

    expect(registry.has('enemy.seedle')).toBe(true);
    expect(registry.has('enemy.dander')).toBe(true);
    expect(registry.get('enemy.seedle')?.image).toBe(fakeImg);
    expect(registry.get('enemy.seedle')?.meta.scale).toBe(1.2);
    expect(registry.listLoadedKeys()).toContain('enemy.seedle');
    expect(changeCount).toBe(1);

    registry.clearOverride('enemy.dander');
    expect(registry.has('enemy.seedle')).toBe(false);
    expect(changeCount).toBe(2);

    registry.registerImage('player_swordsman.png', fakeImg);
    registry.clearOverrides();
    expect(registry.listLoadedKeys()).toEqual([]);
    unsub();
  });
});
