export type ClassId = 'swordsman' | 'archer' | 'mage';

export type WingStyle = 'angel' | 'demon' | 'fire' | 'ice';

export type ElementType = 'neutral' | 'fire' | 'water' | 'light' | 'shadow';

export type RarityTier = 'r0' | 'r1' | 'r2' | 'r3' | 'r4' | 'r5' | 'r6' | 'r7';

export type EquipmentSlot = 'weapon' | 'armor' | 'fairy';

export type PetType = 'woolly' | 'fox';

export type EnemyId =
  | 'seedle'
  | 'wild_fox'
  | 'mandra'
  | 'stone_boing'
  | 'dark_kenko_warlord';

export type AnimState = 'idle' | 'walk' | 'attack' | 'cast' | 'hit' | 'dead';

export type GameMode = 'title' | 'playing' | 'paused' | 'inventory' | 'victory' | 'defeat';

export type AssetKey =
  | `player.${ClassId}`
  | `sp.${ClassId}`
  | `wings.${'flame' | 'frost' | 'phoenix' | 'holy'}`
  | `pet.${PetType}`
  | `enemy.${EnemyId}`
  | 'boss.dark_kenko_warlord'
  | `tile.${'grass' | 'cobble' | 'ts_floor' | 'wall'}`
  | `prop.${'tree' | 'fence' | 'flower' | 'pillar'}`
  | 'portal.timespace'
  | string;

export interface SpriteMeta {
  src?: string;
  frameWidth?: number;
  frameHeight?: number;
  anchorX?: number;
  anchorY?: number;
  scale?: number;
  facingDefault?: 'right' | 'left';
  fps?: number;
  tileSize?: number;
  rows?: Record<string, { row: number; frames: number }>;
}

export interface SpriteEntry {
  image: HTMLImageElement | ImageBitmap;
  meta: SpriteMeta;
  source: 'override' | 'manifest';
}

export interface SpriteRenderState {
  x: number;
  y: number;
  z?: number;
  facing: 1 | -1;
  anim: AnimState;
  animTime: number;
  scale?: number;
  hitFlash?: number;
  spActive?: boolean;
  spKey?: string;
  upgradeLevel?: number;
  enraged?: boolean;
}

export interface EquipmentItem {
  id: string;
  name: string;
  slot: EquipmentSlot;
  rarity: RarityTier;
  itemLevel: number;
  upgradeLevel: number; // 0..7
  classRestriction?: ClassId;
  atk?: number;
  def?: number;
  hp?: number;
  critChance?: number; // 0..1
  element?: ElementType;
  elementPct?: number; // e.g., 20 for 20%
}

export interface SkillDef {
  id: string;
  key: '0' | '1' | '2' | '3' | '4';
  name: string;
  description: string;
  mpCost: number;
  cooldown: number; // seconds
  multiplier: number;
  element: ElementType;
  secondaryElement?: ElementType;
  range: number; // world units
  radius?: number;
  width?: number;
  coneDeg?: number;
  isSpSkill: boolean;
  icon: string;
  color: string;
}

export interface ClassDef {
  id: ClassId;
  name: string;
  title: string;
  spName: string;
  spElement: ElementType;
  spSecondaryElement?: ElementType;
  spWingsKey: 'wings.flame' | 'wings.frost' | 'wings.phoenix';
  themeColor: string;
  spColor: string;
  defaultPet: PetType;
  baseHp: number;
  baseMp: number;
  baseAtk: number;
  baseDef: number;
  moveSpeed: number; // u/s
  attackRange: number;
  attackCooldown: number;
  attackMultiplier: number;
  critChance: number;
  hpPerLevel: number;
  mpPerLevel: number;
  atkPerLevel: number;
  defPerLevel: number;
  basicSkill: SkillDef;
  baseSkills: [SkillDef, SkillDef, SkillDef, SkillDef];
  spSkills: [SkillDef, SkillDef, SkillDef, SkillDef];
}

export interface EnemyDef {
  id: EnemyId;
  name: string;
  isBoss: boolean;
  hp: number;
  atk: number;
  def: number;
  speed: number;
  range: number;
  attackCooldown: number;
  xp: number;
  radius: number;
  scale: number;
  color: string;
  accentColor: string;
  assetKey: AssetKey;
}

export interface RarityDef {
  tier: RarityTier;
  index: number;
  label: string;
  color: string;
  dropWeight: number;
  statMultiplier: number;
  beamHeight: number;
}

export interface UpgradeStep {
  fromLevel: number;
  toLevel: number;
  goldCost: number;
  successRate: number; // 0..1
  cumulativeBonus: number; // e.g. 0.12 for +12%
}

export interface SpUpgradeStep {
  level: number; // 0..15
  goldCost: number; // Gold cost to upgrade from level -> level + 1 (0 at max +15)
  successRate: number; // 0..1 success chance to upgrade to level + 1
  bonusAtk: number;
  bonusDef: number;
  bonusElementPct: number;
  bonusCrit: number; // 0..1
}

export interface Entity {
  id: string;
  x: number; // world units
  y: number; // world units
  z: number; // vertical jump/hover offset in world units
  vx: number;
  vy: number;
  radius: number;
  facing: 1 | -1;
  anim: AnimState;
  animTime: number;
  hitFlash: number;
  knockbackVx: number;
  knockbackVy: number;
}

export interface ComputedPlayerStats {
  maxHp: number;
  maxMp: number;
  atk: number;
  def: number;
  moveSpeed: number;
  critChance: number;
  critMultiplier: number;
  fairyElement: ElementType;
  fairyElementPct: number;
}

export interface PlayerState extends Entity {
  classId: ClassId;
  level: number;
  xp: number;
  xpToNext: number;
  hp: number;
  mp: number;
  shield: number;
  shieldTimer: number;
  sp: number; // 0..100
  spActive: boolean;
  spTransformTimer: number; // brief transform burst anim
  spUpgrade: number; // 0..15
  wingStyle: WingStyle;
  gold: number;
  potions: number;
  potionCooldown: number;
  dashCooldown: number;
  dashTimer: number;
  dashDirX: number;
  dashDirY: number;
  invulnTimer: number;
  basicCooldown: number;
  skillCooldowns: [number, number, number, number];
  rageBuffTimer: number; // +25% ATK
  defBuffTimer: number; // +30% DEF
  hitStunTimer: number;
  // Channeling (e.g. Whirlwind / Dragon Inferno Spin)
  channelSkillId: string | null;
  channelTimer: number;
  channelTickTimer: number;
  channelMultiplier: number;
  channelRadius: number;
  channelElement: ElementType;
  // Equipment & Bag
  equipment: {
    weapon: EquipmentItem;
    armor: EquipmentItem;
    fairy: EquipmentItem;
  };
  bag: EquipmentItem[];
  // Controls state
  moveTarget: { x: number; y: number } | null;
  attackTargetId: string | null;
  aimAngle: number;
  stats: ComputedPlayerStats;
}

export interface PetState extends Entity {
  petType: PetType;
  name: string;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  moveSpeed: number;
  attackCooldown: number;
  ko: boolean;
  reviveTimer: number; // counts down from 12.0s
  targetId: string | null;
  emoteTimer: number;
  emoteText: string;
}

export interface EnemyState extends Entity {
  enemyId: EnemyId;
  name: string;
  isBoss: boolean;
  level: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  speed: number;
  range: number;
  attackCooldown: number;
  baseAttackCooldown: number;
  xpReward: number;
  scale: number;
  assetKey: AssetKey;
  // Status effects
  stunTimer: number;
  slowTimer: number;
  slowPct: number;
  burnTimer: number;
  burnDps: number;
  burnTickTimer: number;
  // AI counters
  attackCount: number;
  aiTimer: number;
  castTimer: number;
  tauntTimer?: number;
  // Boss state
  phase: 1 | 2;
  enraged: boolean;
  bossSummonedAdds: boolean;
  bossSlamCooldown: number;
  bossWaveCooldown: number;
  bossCataclysmCooldown: number;
  invulnTimer: number;
}

export interface Projectile {
  id: string;
  owner: 'player' | 'enemy';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  speed: number;
  maxDist: number;
  traveled: number;
  damageMultiplier: number;
  baseAtk: number;
  element: ElementType;
  secondaryElement?: ElementType;
  pierce: boolean;
  hitIds: string[];
  color: string;
  coreColor: string;
  style: 'arrow' | 'bolt' | 'fireball' | 'wave' | 'lance' | 'sonic' | 'shadow_wave';
  explodeRadius?: number;
  leavesBurnPatch?: boolean;
  appliesSlowPct?: number;
  appliesSlowDur?: number;
  restoresMp?: number;
  fromSp?: boolean;
  critChance?: number;
  fairyElement?: ElementType;
  fairyElementPct?: number;
  spGainOnHit?: number;
  spAwarded?: boolean;
}

export interface TelegraphZone {
  id: string;
  owner: 'enemy' | 'player';
  shape: 'circle' | 'rect';
  x: number;
  y: number;
  radius: number; // for circle
  width?: number; // for rect
  length?: number; // for rect
  angle?: number; // radians for rect
  elapsed: number;
  duration: number;
  damageMultiplier: number;
  baseAtk: number;
  element: ElementType;
  secondaryElement?: ElementType;
  color: string;
  knockback?: number;
  stunDuration?: number;
  label?: string;
  sourceId?: string;
  // For player delayed impacts (e.g. Meteor)
  isPlayerSkill?: boolean;
  fromSp?: boolean;
  leavesBurnPatch?: boolean;
}

export interface HazardZone {
  id: string;
  owner: 'player' | 'enemy';
  kind: 'burn' | 'arrow_rain' | 'blizzard' | 'frost_trap' | 'icy_trail';
  x: number;
  y: number;
  radius: number;
  remaining: number;
  duration: number;
  tickInterval: number;
  tickTimer: number;
  damageMultiplier: number;
  element: ElementType;
  slowPct?: number;
  slowDur?: number;
  freezeDur?: number;
  triggered?: boolean;
  color: string;
}

export interface LootDrop {
  id: string;
  kind: 'gold' | 'potion' | 'equipment';
  x: number;
  y: number;
  z: number;
  vz: number;
  age: number;
  goldAmount?: number;
  item?: EquipmentItem;
}

export interface FloatingText {
  id: string;
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  size: number;
  isCrit?: boolean;
  age: number;
  lifetime: number;
  vx: number;
  vy: number;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  alpha: number;
  age: number;
  lifetime: number;
  gravity?: number;
  additive?: boolean;
  shape?: 'circle' | 'spark' | 'ring' | 'plus' | 'diamond';
}

export interface SlashEffect {
  x: number;
  y: number;
  angle: number;
  arcRad: number;
  radius: number;
  color: string;
  coreColor: string;
  age: number;
  lifetime: number;
}

export interface GroundClickMarker {
  x: number;
  y: number;
  age: number;
  lifetime: number;
}

export interface Afterimage {
  x: number;
  y: number;
  facing: 1 | -1;
  color: string;
  age: number;
  lifetime: number;
}

export interface PropObj {
  id: string;
  kind: 'tree' | 'fence' | 'flower' | 'pillar';
  x: number;
  y: number;
  radius: number;
  solid: boolean;
  variant: number;
}

export interface PortalState {
  x: number;
  y: number;
  radius: number;
  unlocked: boolean;
  isNextFloor: boolean;
  pulseTime: number;
}

export interface WaveSpawn {
  enemyId: EnemyId;
  count: number;
}

export interface RoomTemplate {
  roomIndex: number; // 1, 2, 3
  name: string;
  theme: 'meadow' | 'ruins' | 'sanctum';
  width: number; // world units
  height: number; // world units
  waves: WaveSpawn[][];
  wave2Threshold?: number;
  isBossRoom: boolean;
}

export interface RoomState {
  roomIndex: number;
  name: string;
  theme: 'meadow' | 'ruins' | 'sanctum';
  width: number;
  height: number;
  currentWave: number;
  totalWaves: number;
  pendingWaves: WaveSpawn[][];
  wave2Threshold: number;
  isBossRoom: boolean;
  cleared: boolean;
  props: PropObj[];
  portal: PortalState;
}

export interface BannerMessage {
  text: string;
  subtext?: string;
  color: string;
  age: number;
  duration: number;
}

export interface GameState {
  mode: GameMode;
  floor: number;
  time: number;
  player: PlayerState;
  pet: PetState;
  room: RoomState;
  enemies: EnemyState[];
  projectiles: Projectile[];
  telegraphs: TelegraphZone[];
  hazards: HazardZone[];
  loot: LootDrop[];
  floatingTexts: FloatingText[];
  particles: Particle[];
  slashes: SlashEffect[];
  clickMarkers: GroundClickMarker[];
  afterimages: Afterimage[];
  banner: BannerMessage | null;
  camera: {
    x: number;
    y: number;
    shakeTime: number;
    shakeIntensity: number;
  };
  transition: {
    active: boolean;
    alpha: number;
    phase: 'out' | 'in';
    pendingAction: (() => void) | null;
  };
  hitStopTimer: number;
  mouseWorldX: number;
  mouseWorldY: number;
  hoveredEnemyId: string | null;
  hoveredLootId: string | null;
  statsSummary: {
    enemiesKilled: number;
    bossesKilled: number;
    goldEarned: number;
    highestFloor: number;
  };
}
