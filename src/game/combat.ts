import type {
  ClassId,
  ComputedPlayerStats,
  ElementType,
  EquipmentItem,
  EquipmentSlot,
  PlayerState,
  RarityTier,
  UpgradeStep,
} from '../types';
import {
  ARMOR_NAMES,
  CLASSES,
  FAIRY_NAMES,
  getCumulativeUpgradeBonus,
  getSpUpgradeStats,
  RARITY_BY_TIER,
  RARITY_TABLE,
  SP_ACTIVATION_THRESHOLD,
  SP_DRAIN_PER_SEC,
  SP_MAX,
  SP_MAX_UPGRADE,
  UPGRADE_TABLE,
  WEAPON_NAMES,
} from './data';

let nextItemUid = 1;
export function createUid(prefix = 'id'): string {
  return `${prefix}_${nextItemUid++}_${Math.random().toString(36).slice(2, 6)}`;
}

export interface FloorScale {
  hpMult: number;
  atkMult: number;
  rewardMult: number;
  rareShift: number; // 0..0.72
}

export function getFloorScale(floor: number): FloorScale {
  const f = Math.max(1, Math.floor(floor));
  const fMinus1 = f - 1;
  return {
    hpMult: 1 + 0.35 * fMinus1,
    atkMult: 1 + 0.22 * fMinus1,
    rewardMult: 1 + 0.30 * fMinus1,
    rareShift: Math.min(9, fMinus1) * 0.08,
  };
}

export function getEffectiveItemStats(item: EquipmentItem): {
  atk: number;
  def: number;
  hp: number;
  critChance: number;
  elementPct: number;
} {
  const bonusMult = 1 + getCumulativeUpgradeBonus(item.upgradeLevel);
  return {
    atk: item.atk ? Math.round(item.atk * bonusMult) : 0,
    def: item.def ? Math.round(item.def * bonusMult) : 0,
    hp: item.hp ? Math.round(item.hp * bonusMult) : 0,
    critChance: item.critChance ?? 0,
    elementPct: item.elementPct ? Math.round(item.elementPct + item.upgradeLevel * 3) : 0,
  };
}

export function computePlayerStats(player: PlayerState): ComputedPlayerStats {
  const cls = CLASSES[player.classId];
  const lvlBonus = Math.max(0, player.level - 1);

  const wStats = getEffectiveItemStats(player.equipment.weapon);
  const aStats = getEffectiveItemStats(player.equipment.armor);
  const fStats = getEffectiveItemStats(player.equipment.fairy);

  let maxHp = Math.round(cls.baseHp + cls.hpPerLevel * lvlBonus + aStats.hp);
  let maxMp = Math.round(cls.baseMp + cls.mpPerLevel * lvlBonus);
  let atk = Math.round(cls.baseAtk + cls.atkPerLevel * lvlBonus + wStats.atk);
  let def = Math.round(cls.baseDef + cls.defPerLevel * lvlBonus + aStats.def);
  let moveSpeed = cls.moveSpeed;
  let critChance = Math.min(0.75, cls.critChance + wStats.critChance);
  let fairyElement: ElementType = player.equipment.fairy.element ?? 'neutral';
  let fairyElementPct = fStats.elementPct;

  if (player.rageBuffTimer > 0) {
    atk = Math.round(atk * 1.25);
  }
  if (player.defBuffTimer > 0) {
    def = Math.round(def * 1.3);
  }
  if (player.spActive) {
    const spBonus = getSpUpgradeStats(player.spUpgrade ?? 0);
    moveSpeed *= 1.15;
    atk += spBonus.bonusAtk;
    def = Math.round(def * 1.15) + spBonus.bonusDef;
    critChance = Math.min(0.85, critChance + spBonus.bonusCrit);
    fairyElementPct += spBonus.bonusElementPct;
    if (fairyElement === 'neutral' && spBonus.bonusElementPct > 0) {
      fairyElement = cls.spElement;
    }
  }

  return {
    maxHp,
    maxMp,
    atk,
    def,
    moveSpeed,
    critChance,
    critMultiplier: 1.65,
    fairyElement,
    fairyElementPct,
  };
}

export interface DamageInput {
  attackerAtk: number;
  skillMultiplier: number;
  targetDef: number;
  critChance: number;
  critMultiplier?: number;
  skillElement?: ElementType;
  skillSecondaryElement?: ElementType;
  fairyElement?: ElementType;
  fairyElementPct?: number;
  isSpActive?: boolean;
  rng?: () => number;
}

export interface DamageResult {
  damage: number;
  isCrit: boolean;
  elementalMatch: boolean;
  elementBonus: number;
}

export function calculateDamage(input: DamageInput): DamageResult {
  const rng = input.rng ?? Math.random;
  const rawDamage = input.attackerAtk * input.skillMultiplier;
  const isCrit = rng() < input.critChance;
  const critRoll = isCrit ? (input.critMultiplier ?? 1.65) : 1.0;

  const skillEl = input.skillElement ?? 'neutral';
  const skillEl2 = input.skillSecondaryElement;
  const fairyEl = input.fairyElement ?? 'neutral';
  const fairyPct = input.fairyElementPct ?? 0;

  const matching =
    fairyEl !== 'neutral' &&
    fairyPct > 0 &&
    (skillEl === fairyEl || (skillEl2 !== undefined && skillEl2 === fairyEl));

  // Matching element gets full fairy %, non-matching gets 25% universal resonance
  const elementBonus =
    fairyPct > 0 ? 1.0 + (matching ? fairyPct / 100 : (fairyPct * 0.25) / 100) : 1.0;

  const spBonus = input.isSpActive ? 1.2 : 1.0;
  const mitigation = 100 / (100 + Math.max(0, input.targetDef));
  const variance = 0.95 + rng() * 0.1;

  const finalDamage = Math.max(
    1,
    Math.round(rawDamage * critRoll * elementBonus * spBonus * mitigation * variance)
  );

  return {
    damage: finalDamage,
    isCrit,
    elementalMatch: matching,
    elementBonus,
  };
}

export function xpForNextLevel(level: number): number {
  return Math.round(100 * Math.pow(1.35, Math.max(0, level - 1)));
}

export function applyXpGain(player: PlayerState, amount: number): { leveledUp: boolean; newLevel: number } {
  player.xp += Math.max(0, Math.round(amount));
  let leveledUp = false;

  while (player.xp >= player.xpToNext && player.level < 20) {
    player.xp -= player.xpToNext;
    player.level += 1;
    player.xpToNext = xpForNextLevel(player.level);
    leveledUp = true;
  }

  if (leveledUp) {
    player.stats = computePlayerStats(player);
    player.hp = player.stats.maxHp;
    player.mp = player.stats.maxMp;
  }

  return { leveledUp, newLevel: player.level };
}

export function gainSp(player: PlayerState, amount: number): number {
  if (player.spActive) return player.sp;
  player.sp = Math.min(SP_MAX, Math.max(0, player.sp + amount));
  return player.sp;
}

export function canActivateSp(player: PlayerState): boolean {
  return !player.spActive && player.sp >= SP_ACTIVATION_THRESHOLD;
}

export function drainSp(player: PlayerState, dt: number): boolean {
  if (!player.spActive) return false;
  player.sp = Math.max(0, player.sp - SP_DRAIN_PER_SEC * dt);
  if (player.sp <= 0) {
    player.spActive = false;
    player.stats = computePlayerStats(player);
    return true; // auto-reverted
  }
  return false;
}

export function rollRarity(floor: number, minTier: RarityTier = 'r0', rng: () => number = Math.random): RarityTier {
  const scale = getFloorScale(floor);
  const minIdx = RARITY_BY_TIER[minTier].index;

  // Shift weights upward slightly on higher floors
  const weighted = RARITY_TABLE.filter((r) => r.index >= minIdx).map((r) => {
    const boost = 1 + scale.rareShift * (r.index / 3.5);
    const lowPenalty = r.index <= 1 ? Math.max(0.4, 1 - scale.rareShift * 0.7) : 1;
    return {
      tier: r.tier,
      weight: r.dropWeight * boost * lowPenalty,
    };
  });

  const total = weighted.reduce((sum, w) => sum + w.weight, 0);
  let roll = rng() * total;
  for (const w of weighted) {
    roll -= w.weight;
    if (roll <= 0) return w.tier;
  }
  return weighted[weighted.length - 1].tier;
}

export function createStarterEquipment(classId: ClassId): {
  weapon: EquipmentItem;
  armor: EquipmentItem;
  fairy: EquipmentItem;
} {
  const cls = CLASSES[classId];
  const weapon: EquipmentItem = {
    id: createUid('eq'),
    name: `Useful ${WEAPON_NAMES[classId][0]}`,
    slot: 'weapon',
    rarity: 'r1',
    itemLevel: 1,
    upgradeLevel: 0,
    classRestriction: classId,
    atk: 15,
  };
  const armor: EquipmentItem = {
    id: createUid('eq'),
    name: `Useful ${ARMOR_NAMES[classId][0]}`,
    slot: 'armor',
    rarity: 'r1',
    itemLevel: 1,
    upgradeLevel: 0,
    classRestriction: classId,
    def: 9,
    hp: 55,
  };
  const fairyElement: ElementType = cls.spElement;
  const fairy: EquipmentItem = {
    id: createUid('eq'),
    name: `Useful ${FAIRY_NAMES[fairyElement]}`,
    slot: 'fairy',
    rarity: 'r1',
    itemLevel: 1,
    upgradeLevel: 0,
    element: fairyElement,
    elementPct: 20,
  };
  return { weapon, armor, fairy };
}

export function generateEquipment(
  floor: number,
  classId: ClassId,
  forcedSlot?: EquipmentSlot,
  minTier: RarityTier = 'r0',
  rng: () => number = Math.random
): EquipmentItem {
  const itemLevel = Math.max(1, Math.floor(floor));
  const rarity = rollRarity(itemLevel, minTier, rng);
  const rDef = RARITY_BY_TIER[rarity];

  let slot: EquipmentSlot = forcedSlot ?? 'weapon';
  if (!forcedSlot) {
    const r = rng();
    if (r < 0.4) slot = 'weapon';
    else if (r < 0.8) slot = 'armor';
    else slot = 'fairy';
  }

  if (slot === 'weapon') {
    const names = WEAPON_NAMES[classId];
    const nameIdx = Math.min(names.length - 1, Math.floor(rDef.index / 2));
    const baseAtk = 10 + 5 * itemLevel;
    const atk = Math.max(1, Math.round(baseAtk * rDef.statMultiplier));
    const critChance = rDef.index >= 4 ? Number(((rDef.index - 3) * 0.025).toFixed(3)) : 0;
    return {
      id: createUid('eq'),
      name: `${rDef.label} ${names[nameIdx]}`,
      slot: 'weapon',
      rarity,
      itemLevel,
      upgradeLevel: 0,
      classRestriction: classId,
      atk,
      critChance: critChance > 0 ? critChance : undefined,
    };
  }

  if (slot === 'armor') {
    const names = ARMOR_NAMES[classId];
    const nameIdx = Math.min(names.length - 1, Math.floor(rDef.index / 2));
    const baseDef = 6 + 3 * itemLevel;
    const baseHp = 35 + 20 * itemLevel;
    return {
      id: createUid('eq'),
      name: `${rDef.label} ${names[nameIdx]}`,
      slot: 'armor',
      rarity,
      itemLevel,
      upgradeLevel: 0,
      classRestriction: classId,
      def: Math.max(1, Math.round(baseDef * rDef.statMultiplier)),
      hp: Math.max(10, Math.round(baseHp * rDef.statMultiplier)),
    };
  }

  // Fairy
  const elements: ElementType[] = ['fire', 'water', 'light', 'shadow'];
  const element = elements[Math.floor(rng() * elements.length)];
  const elementPct = Math.min(65, Math.round(18 * rDef.statMultiplier));
  return {
    id: createUid('eq'),
    name: `${rDef.label} ${FAIRY_NAMES[element]}`,
    slot: 'fairy',
    rarity,
    itemLevel,
    upgradeLevel: 0,
    element,
    elementPct,
  };
}

export function getUpgradeStep(currentLevel: number): UpgradeStep | null {
  if (currentLevel < 0 || currentLevel >= UPGRADE_TABLE.length) return null;
  return UPGRADE_TABLE[currentLevel];
}

export interface UpgradeAttemptResult {
  attempted: boolean;
  success: boolean;
  goldSpent: number;
  newLevel: number;
  reason?: string;
}

export function attemptUpgrade(
  item: EquipmentItem,
  availableGold: number,
  rng: () => number = Math.random
): UpgradeAttemptResult {
  const step = getUpgradeStep(item.upgradeLevel);
  if (!step) {
    return {
      attempted: false,
      success: false,
      goldSpent: 0,
      newLevel: item.upgradeLevel,
      reason: 'Max upgrade level (+7) reached.',
    };
  }
  if (availableGold < step.goldCost) {
    return {
      attempted: false,
      success: false,
      goldSpent: 0,
      newLevel: item.upgradeLevel,
      reason: `Need ${step.goldCost} Gold.`,
    };
  }

  const success = rng() <= step.successRate;
  if (success) {
    item.upgradeLevel = step.toLevel;
  }
  return {
    attempted: true,
    success,
    goldSpent: step.goldCost,
    newLevel: item.upgradeLevel,
  };
}

export function getSalvageValue(item: EquipmentItem): number {
  const tierFactor = Math.max(1, RARITY_BY_TIER[item.rarity].index + 1);
  return Math.round(25 * tierFactor * Math.max(1, item.itemLevel));
}

export interface SpUpgradeResult {
  ok: boolean;
  succeeded: boolean;
  newLevel: number;
  cost: number;
  message: string;
}

export function upgradeSpCard(
  player: PlayerState,
  rng: () => number = Math.random
): SpUpgradeResult {
  const curLevel = Math.max(0, Math.min(SP_MAX_UPGRADE, Math.floor(player.spUpgrade ?? 0)));
  if (curLevel >= SP_MAX_UPGRADE) {
    return {
      ok: false,
      succeeded: false,
      newLevel: curLevel,
      cost: 0,
      message: `SP Card already at max (+${SP_MAX_UPGRADE})!`,
    };
  }

  const step = getSpUpgradeStats(curLevel);
  if (player.gold < step.goldCost) {
    return {
      ok: false,
      succeeded: false,
      newLevel: curLevel,
      cost: step.goldCost,
      message: `Need ${step.goldCost} Gold to upgrade SP.`,
    };
  }

  player.gold -= step.goldCost;
  const succeeded = rng() <= step.successRate;
  if (succeeded) {
    player.spUpgrade = Math.min(SP_MAX_UPGRADE, curLevel + 1);
    player.stats = computePlayerStats(player);
    return {
      ok: true,
      succeeded: true,
      newLevel: player.spUpgrade,
      cost: step.goldCost,
      message: `SP UPGRADE SUCCESS! Wings evolved to +${player.spUpgrade}!`,
    };
  }

  return {
    ok: true,
    succeeded: false,
    newLevel: curLevel,
    cost: step.goldCost,
    message: `SP Upgrade Failed — Card Safe (+${curLevel})`,
  };
}
