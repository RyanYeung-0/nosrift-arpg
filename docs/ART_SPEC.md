# Art Direction & Visual Specification
## *NosRift: Time-Space Chronicles*

> **Target Stack**: HTML5 Canvas 2D (60 FPS world renderer) + CSS/HTML overlay HUD  
> **Visual Pillar**: Bright, charming anime/chibi 2.5D fantasy inspired by *NosTale* (NosVille meadows, glowing Time-Space portals, radiant SP Card wings) paired with crisp, ultra-readable *Diablo*-style ARPG combat telegraphs, juicy VFX, and r0–r7 loot beams.  
> **Core Asset Rule**: **Use existing external art whenever available** via a first-class `AssetRegistry` / `SpriteAdapter` override pipeline, with zero-flicker seamless fallback to our built-in procedural anime-chibi Canvas renderer.

---

## 1. Visual Style & Color Palette

### 1.1 Aesthetic Direction
- **Sunny Anime Fantasy (Not Muddy Grimdark)**: Daylight-lit emerald meadows, warm sandstone cobblestones, pastel blossoms, and vibrant cyan/gold Time-Space energy. Even dungeon/boss rooms use rich twilight-indigo and amethyst tones rather than flat grey mud.
- **High Figure-Ground Contrast**:
  - **Environment tiles** stay in medium saturation and mid-to-high lightness with low internal frequency (soft painterly gradients, subtle grass tufts).
  - **Interactive entities** (chibi heroes, NosMate, enemies, boss) feature a crisp **2px dark anime ink outline (`#1E1B2E`)**, brighter saturation, specular hair/eye highlights, and a soft elliptical **ground contact shadow (`rgba(20, 24, 48, 0.32)`)**.
  - **Combat telegraphs & VFX** use maximum contrast (bright crimson/amber warning rings, additive white-core spell bursts, r5–r7 vertical loot beams) so combat stays 100% readable at 60 FPS.

### 1.2 Master Color Palette

| Category | Role | Hex | Usage |
|---|---|---|---|
| **Environment** | NosVille Meadow Base | `#6CC551` | Primary grass tile base |
| | Meadow Sunlit Highlight | `#8EE064` | Sun patches, clover clusters |
| | Meadow Shade / Tufts | `#4CA33E` | Grass blades, tree canopy edges |
| | Cobblestone Warm | `#D9C5A0` | Path stones, plaza tiles |
| | Cobblestone Mortar | `#9C8A6E` | Stone gaps, tile borders |
| | Time-Space Stone (Indoor) | `#3B4268` | Dungeon/TS chamber floor |
| | Time-Space Trim | `#586499` | Tile bevels, ruin pillars |
| **Outline & Shadow** | Anime Ink Outline | `#1E1B2E` | Character, pet, enemy, weapon outlines |
| | Contact Shadow | `rgba(20, 24, 48, 0.32)` | Grounded ellipse under all entities |
| **Portals & SP** | Time-Space Cyan | `#2CE8F5` | Active portal swirl, frost, mana accents |
| | Time-Space Gold | `#FFD166` | Portal runes, SP aura, level-up pillar |
| | Boss Rift Violet | `#B550FF` | Boss portal, shadow magic, raid aura |
| **Classes** | Swordsman Crimson | `#E63946` | Scarf, flame SP accent |
| | Archer Emerald | `#2EC4B6` | Hood/tunic, wind/ranger accent |
| | Mage Sapphire | `#3A86FF` | Hat/robe, arcane/frost accent |
| **Combat & HUD** | HUD Panel Navy | `#141B30` | Crisp dark-navy frames (`92%` opacity) |
| | HUD Gold Border | `#F5C542` | 2px beveled fantasy trim & active glow |
| | HP Ruby | `#EF476F` | Health bar/orb & player damage numbers |
| | MP Sapphire | `#3B82F6` | Mana bar/orb |
| | SP Radiant Amber | `#FF9F1C` | SP transformation gauge & wing glow |
| | Telegraph Danger Red | `#FF2E4C` | Boss/enemy AoE fill (`25%`) & border (`90%`) |
| **Loot Rarity** | `r0` Damaged | `#9CA3AF` | Muted grey |
| | `r1` Common | `#F3F4F6` | Crisp white |
| | `r2` Useful | `#4ADE80` | Fresh green |
| | `r3` High-Quality | `#38BDF8` | Sky blue |
| | `r4` Excellent | `#2DD4BF` | Bright teal |
| | `r5` Ancient | `#C084FC` | Royal purple + vertical beam |
| | `r6` Mysterious | `#FACC15` | Radiant gold + tall beam + sparkles |
| | `r7` Legendary | `#FF4D8D` -> `#FFD166` -> `#2CE8F5` | Prismatic tall pillar + floor star + pulse |

### 1.3 2.5D Projection & Render Layer Order
- **Projection**: Top-down oblique 2.5D (~45° viewing tilt). World coordinates `(x, y)` map directly to screen space minus camera offset; vertical elevation `z` subtracts from screen Y (`screenY = y - camera.y - z`).
- **Strict Layer Pipeline (per frame)**:
  1. **Ground Layer**: Tiled terrain (`64×64` logical tiles), cobblestone paths, grass tufts, scorched decals.
  2. **Telegraph & Floor Aura Layer**: Red AoE warning circles/cones, SP foot rune rings, portal floor runes, loot ground rings.
  3. **Shadow Layer**: Soft elliptical contact shadows for all characters, pets, enemies, props, and hovering loot.
  4. **Y-Sorted World Layer**: Entities, NosMate, enemies, boss, standing portals, trees/fences, and dropped items sorted ascending by `entity.y`.
  5. **Airborne VFX & Projectiles Layer**: Slash arcs, fireballs, frost arrows, meteors, particles, loot vertical light beams (`lighter` / `screen` blend where appropriate).
  6. **World-Space UI Layer**: Compact enemy HP bars, boss telegraph labels, floating damage/crit/heal numbers, pet emote bubbles.
  7. **Screen-Space HUD**: HTML/CSS overlay (skill bar, minimap, SP orb, drawers, tooltips).

---

## 2. External Asset / Sprite Override System (Use Existing Art First)

To guarantee that **existing art (e.g., unpacked NosTale PNG sprites, sprite sheets, or custom tiles) is always used when available**, all rendering flows through a single `AssetRegistry` + `SpriteAdapter` layer.

### 2.1 Loading & Override Priority
The `AssetRegistry` resolves any asset key in strict priority order:
1. **Runtime User Overrides (Highest Priority)**: PNGs or folders dropped into the in-game **Art Pack Loader** (drag-and-drop or `<input type="file" webkitdirectory>`), optionally cached in `IndexedDB` so they persist across reloads.
2. **Project Static Assets (`/assets/`)**: Loaded at startup from `/assets/manifest.json` (e.g. `/assets/sprites/player_swordsman.png`). If `manifest.json` is missing or a key is omitted, startup continues silently without errors.
3. **Procedural Anime-Chibi Renderer (Seamless Fallback)**: Whenever a key has no loaded external image (or is still loading), `SpriteAdapter` invokes the built-in Canvas 2D procedural drawer for that exact entity/tile.

### 2.2 Manifest & Sprite Metadata Schema (`/assets/manifest.json`)
```json
{
  "version": 1,
  "basePath": "/assets/",
  "sprites": {
    "player.swordsman": {
      "src": "sprites/player_swordsman.png",
      "frameWidth": 64,
      "frameHeight": 64,
      "anchorX": 0.5,
      "anchorY": 0.88,
      "scale": 1.0,
      "facingDefault": "right",
      "fps": 10,
      "rows": {
        "idle": { "row": 0, "frames": 4 },
        "walk": { "row": 1, "frames": 6 },
        "attack": { "row": 2, "frames": 4 },
        "cast": { "row": 3, "frames": 4 }
      }
    },
    "enemy.dander": {
      "src": "sprites/enemy_dander.png",
      "anchorX": 0.5,
      "anchorY": 0.9,
      "scale": 0.95
    },
    "tile.grass": {
      "src": "tiles/tile_grass.png",
      "tileSize": 64
    }
  }
}
```
> **Single-Frame Convenience**: If `frameWidth`/`rows` are omitted (e.g., a single dropped PNG), `SpriteAdapter` treats the image as a 1-frame sprite and automatically applies our procedural 2.5D walk bob, subtle tilt, attack lunge, horizontal flip, ground shadow, hit-flash, and SP aura overlays so even static PNGs feel alive in combat!

### 2.3 `AssetRegistry` & `SpriteAdapter` Interface (`src/art/AssetRegistry.ts` or `.js`)
```ts
export interface SpriteMeta {
  frameWidth?: number;
  frameHeight?: number;
  anchorX?: number;        // default 0.5 (horizontal center)
  anchorY?: number;        // default 0.88 (feet contact point)
  scale?: number;          // default 1.0
  facingDefault?: 'right' | 'left'; // default 'right'
  fps?: number;            // default 10
  rows?: Record<string, { row: number; frames: number }>;
}

export interface SpriteRenderState {
  x: number;
  y: number;
  z?: number;              // jump/hover height
  facing: 1 | -1;          // 1 = right, -1 = left
  anim: 'idle' | 'walk' | 'attack' | 'cast' | 'hit' | 'dead';
  animTime: number;        // seconds
  scale?: number;          // entity scale multiplier
  hitFlash?: number;       // 0..1 white flash intensity
  spActive?: boolean;      // render SP aura/wings layer if true
  spKey?: string;          // e.g. 'wings.flame'
}

export interface IAssetRegistry {
  loadManifest(url?: string): Promise<void>;
  registerFile(filename: string, file: File | Blob): Promise<string | null>;
  registerImage(key: string, image: HTMLImageElement | ImageBitmap, meta?: SpriteMeta): void;
  has(key: string): boolean;
  get(key: string): { image: HTMLImageElement | ImageBitmap; meta: SpriteMeta } | null;
  clearOverride(key: string): void;
  listLoadedKeys(): string[];
}

export interface ISpriteAdapter {
  /**
   * Draws external sprite if present in AssetRegistry; otherwise invokes proceduralFallback.
   * Always handles contact shadow, anchor positioning, facing flip, SP aura, and hit-flash.
   */
  drawEntity(
    ctx: CanvasRenderingContext2D,
    key: string,
    state: SpriteRenderState,
    proceduralFallback: (ctx: CanvasRenderingContext2D, state: SpriteRenderState) => void
  ): void;

  /**
   * Draws an external tile texture if available; otherwise invokes procedural tile drawer.
   */
  drawTile(
    ctx: CanvasRenderingContext2D,
    tileKey: string,
    dx: number,
    dy: number,
    size: number,
    variantSeed: number,
    proceduralFallback: (ctx: CanvasRenderingContext2D, dx: number, dy: number, size: number, seed: number) => void
  ): void;
}
```

### 2.4 Exact Asset Key Naming Convention
Both `/assets/manifest.json` keys and drag-and-drop filenames follow a deterministic convention. For drag-and-drop files, underscores `_` or slashes `/` map automatically to dots `.` after stripping `.png`/`.webp` (e.g. `player_swordsman.png` -> `player.swordsman`, `enemy/boss_ts_lord.png` -> `boss.ts_lord`).

| Category | Exact Asset Key | Drop-in Filename Example | Notes |
|---|---|---|---|
| **Player Classes** | `player.swordsman` | `player_swordsman.png` | Base Swordsman chibi |
| | `player.archer` | `player_archer.png` | Base Archer chibi |
| | `player.mage` | `player_mage.png` | Base Mage chibi |
| **SP Card Forms** | `sp.swordsman` | `sp_swordsman.png` | Flame Warrior SP form (overrides base when SP active) |
| | `sp.archer` | `sp_archer.png` | Frost Ranger SP form |
| | `sp.mage` | `sp_mage.png` | Phoenix/Holy Mage SP form |
| **SP Wings** | `wings.flame` | `wings_flame.png` | Rendered behind character if `sp.<class>` not overridden |
| | `wings.frost` | `wings_frost.png` | Ice/crystal feathered wings |
| | `wings.phoenix` | `wings_phoenix.png` | Golden-crimson radiant wings |
| | `wings.holy` | `wings_holy.png` | Archangel feathered wings |
| **NosMate Pets** | `pet.fox` | `pet_fox.png` | Chibi Oto-Fox companion |
| | `pet.woolly` | `pet_woolly.png` | Chibi Woolly Sheep companion |
| **Enemies** | `enemy.dander` | `enemy_dander.png` | Meadow sprout-slime |
| | `enemy.pii` | `enemy_pii.png` | Sunny pea-pod critter |
| | `enemy.mandragora` | `enemy_mandragora.png` | Leafy shrieking root imp |
| | `enemy.kenko` | `enemy_kenko.png` | Horned shadow bruiser |
| **Raid Boss** | `boss.ts_lord` | `boss_ts_lord.png` | Dark Castra / Time-Space Lord (2.4× scale) |
| **Ground Tiles** | `tile.grass` | `tile_grass.png` | NosVille meadow grass |
| | `tile.cobble` | `tile_cobble.png` | Warm cobblestone road |
| | `tile.ts_floor` | `tile_ts_floor.png` | Time-Space stone tile |
| | `tile.wall` | `tile_wall.png` | Mossy/stone boundary wall |
| **Props & Portals** | `prop.tree` | `prop_tree.png` | Sunlit NosVille round-canopy tree |
| | `prop.fence` | `prop_fence.png` | Wooden meadow fence |
| | `prop.flower` | `prop_flower.png` | Decorative blossom cluster |
| | `portal.timespace` | `portal_timespace.png` | Glowing cyan-gold Time-Space portal |
| **UI / Icons** | `icon.skill.<id>` | `icon_skill_slash.png` | Skill bar icons (`1–4`, `dash`, `potion`, `sp`) |
| | `icon.item.<type>` | `icon_item_sword.png` | Equipment & drop icons |

> **SP Resolution Rule**: When `state.spActive === true`, `SpriteAdapter` checks `sp.<class>` first; if absent, it renders `player.<class>` (external or procedural) **plus** the SP wings (`wings.<element>` or procedural wings), rotating foot aura ring, and golden rim glow.

---

## 3. Chibi Character Proportions & Procedural Sprite Spec

When no external PNG is supplied, `src/art/ChibiRenderer.js` draws crisp, expressive anime chibi sprites on Canvas 2D using layered vector paths.

### 3.1 Proportions & Animation Rig
- **Logical Bounding Box**: `48px` wide × `54px` tall (anchor at `(0, 0)` = center of feet).
- **Head-to-Body Ratio (~1:1.2)**:
  - **Head**: `25px` wide × `23px` tall slightly squashed oval with warm anime skin (`#FFE3C8`) and subtle blush ovals (`rgba(255, 130, 150, 0.45)`).
  - **Anime Eyes**: Large expressive dark-navy ovals (`4.5px × 6px`), colored lower iris arc matching class theme, crisp white upper-left specular dot, periodic 120ms blink every `3.2s–5.0s`. Determined angled brows during `attack`/`cast`.
  - **Hair & Secondary Motion**: Layered bangs + animated top hair tuft (ahoge) + trailing scarf/cape/ponytail driven by a 1-frame phase-lag sine wave tied to movement velocity.
  - **Body & Limbs**: Compact tapered tunic/armor (`16px × 16px`), tiny rounded hands holding weapon pivot, two alternating oval feet (`6px × 4px`).
- **Animation States**:
  - **Idle**: Gentle breathing scale (`scaleY: 1 ± 0.03` at `2.4 Hz`), subtle weapon float/bob.
  - **Walk**: Bouncy chibi hop (`offsetY = -Math.abs(Math.sin(t * 11)) * 4.5`), alternating foot stride, subtle `±4°` 2.5D forward lean, scarf/hair trailing wave.
  - **Attack / Cast**: Anticipation pullback (`0–20%`), snappy forward weapon swing arc (`20–65%`) with smear ribbon, follow-through recovery (`65–100%`).
  - **Directional Facing**: Horizontal mirror (`ctx.scale(facing, 1)`) + subtle 2.5D perspective tilt when moving diagonally.

### 3.2 Class Silhouettes
1. **Swordsman (`player.swordsman`)**:
   - **Head**: Spiky crimson-auburn hair (`#D64550`) with bright salmon highlight arc.
   - **Outfit**: Silver-steel shoulder pauldrons, navy chestplate trim, flowing **crimson scarf** (`#E63946`) trailing behind.
   - **Weapon**: Oversized chibi **Greatsword** (gleaming silver blade `#E2E8F0`, gold crossguard `#F5C542`, crimson grip) held at a ready diagonal and swung in wide 150° arcs.
2. **Archer (`player.archer`)**:
   - **Head**: Emerald ranger hood (`#1E9E89`) with golden-blonde ponytail (`#F4C95D`) peeking out and swaying.
   - **Outfit**: Layered emerald tunic (`#2EC4B6`), warm leather belt & quiver of feathered arrows on back.
   - **Weapon**: Curved **Elven Recurve Bow** with glowing cyan string tension on attack + crisp arrow nock.
3. **Mage (`player.mage`)**:
   - **Head**: Oversized **pointed sapphire wizard hat** (`#2563EB`) with bent tip, warm gold band & star emblem, silver-lavender bangs.
   - **Outfit**: Flowing sapphire-and-cream robe (`#3A86FF` / `#F8FAFC`) with golden hem runes.
   - **Weapon**: Ornate **Crystal Staff** topped with a floating diamond gem that pulses with arcane light and orbits tiny sparkles during cast.

### 3.3 SP Card Transformation Visuals
Activating the **SP Card** triggers a dramatic NosTale-iconic transformation:
- **Radiant Wings (Behind Torso)**:
  - **Swordsman (Flame Warrior)**: Layered blazing feather-flame wings (`#FF5400` -> `#FFBD00`) with rising ember sparks.
  - **Archer (Frost Ranger)**: Crystalline feathered ice wings (`#38BDF8` -> `#E0F2FE`) shedding glittering snow motes.
  - **Mage (Phoenix / Holy Archmage)**: Expansive golden-white & crimson phoenix wings (`#FFD166` -> `#FF4D8D` -> `#FFFFFF`) with soft feather particles.
  - Animated wingbeat (`±14°` flap cycle) plus soft additive outer glow.
- **Ground Elemental Aura Ring**: Perspective-squashed (`scaleY = 0.52`) rotating arcane rune circle beneath feet with pulsing radius and matching elemental color.
- **Armor Shift & Weapon Trail**: Outfit gains golden-white trim highlights, eyes glow with elemental tint, and weapon swings leave a persistent 250ms glowing ribbon trail.

---

## 4. NosMate Pet, Enemies & Raid Boss

### 4.1 NosMate Companion Pet
- **Fox (`pet.fox`)** *(default)* / **Woolly (`pet.woolly`)** *(selectable)*:
  - ~65% player scale (`32px × 32px`), oversized fluffy tail & pointed ears (Fox: warm amber `#F59E0B` with cream belly & tail tip) or cloud-like cream fleece with cute little horns (Woolly).
  - Bouncy idle hop, eager fast trot following player trail, happy pink heart / musical note bubble above head when healing or picking up loot.

### 4.2 Four Regular Enemies (Distinct Silhouettes & Colors)
1. **Dander (`enemy.dander`)** — *Melee Swarmer*
   - Plump emerald-lime seed-bulb (`#74D64A`) with a two-leaf sprout on top, wide mischievous anime eyes, bouncy squash-and-stretch hop movement.
2. **Pii (`enemy.pii`)** — *Ranged Spitter*
   - Round sunny-yellow pod creature (`#FDE047`) with soft orange cheeks and a tiny stem; puffs up slightly before firing bright green seed pellets.
3. **Mandragora (`enemy.mandragora`)** — *AoE Disrupter*
   - Chibi root-imp (`#D99B66`) wearing a crimson-and-white spotted cap (`#EF4444`) and leafy collar; winds up with a pulsing sonic ring telegraph before unleashing a stun/damage shriek.
4. **Kenko Raider (`enemy.kenko`)** — *Armored Bruiser*
   - Stocky indigo-armored horned imp (`#4C1D95` / `#8B5CF6`) with glowing amber eyes and a jagged cleaver; telegraphs a short red lunge rectangle before dashing forward.

### 4.3 Raid Boss: Time-Space Lord (`boss.ts_lord`)
- **Scale & Presence**: `2.4×` player scale (`~115px` tall) so it dominates the arena while keeping charming anime-chibi proportions.
- **Visual Design**: Floating obsidian-and-gold **horned crown**, tattered royal-violet cape, gleaming obsidian-gold pauldrons, glowing crimson-violet eyes, massive runed halberd, and a permanent pulsing dark-amethyst aura ring beneath its feet.
- **Telegraphed AoE Warnings (Crucial for Readability)**:
  - **Radial Slam / Meteor Circle**: Crisp red outer ring (`#FF2E4C`, `2.5px`), translucent crimson fill (`rgba(255, 46, 76, 0.18)`), and an **expanding inner fill circle** (`progress: 0 -> 1`) that reaches the outer ring at the exact millisecond of impact.
  - **Cleave Cone / Line Charge**: Same dual-layer outer border + advancing fill bar so players can cleanly `Space`-dash out of danger.

---

## 5. Environment Tiles, Props & Time-Space Portals

- **NosVille Meadow Tiles (`64×64`)**:
  - Subtle variation seeded by `(tileX, tileY)` hash: soft grass tufts, tiny white/pink/yellow daisies, warm rounded cobblestone path tiles with soft edge transitions.
- **Time-Space Chamber Tiles (`64×64`)**:
  - Deep twilight indigo stone flags (`#3B4268`) with carved gold/cyan corner runes and glowing border edges for crisp arena readability.
- **Props**:
  - Round painterly NosVille trees (layered emerald canopy puffs + warm bark trunk + dappled ground shadow), wooden meadow fences, glowing waystone lanterns.
- **Time-Space Portal (`portal.timespace`)**:
  - Iconic standing oval vortex (`56px × 78px`): concentric counter-rotating cyan & gold rune rings, bright white-cyan core swirl, 3 orbiting crystal shards, and a soft ground glow ellipse.
  - **States**: Locked (`#F59E0B` amber seal) -> Active/Cleared (`#2CE8F5` radiant cyan) -> Boss Rift (`#B550FF` crimson-violet vortex).

---

## 6. VFX, Combat Juice & Loot Beams

### 6.1 Skill & Event VFX (`src/art/VfxRenderer.js`)
| Effect | Visual Spec |
|---|---|
| **Sword Slash Arc** | 140° tapered crescent ribbon (`white` core + `gold/crimson` edge), 160ms lifetime, 4–6 directional spark streaks. |
| **Fireball** | Glowing `#FFF3B0` core + `#FF6B00` halo, trailing ember particles + soft fading dark-orange smoke puffs; radial fiery ring burst on impact. |
| **Frost Arrow** | Sleek `#E0F2FE` bolt with `#38BDF8` motion ribbon; shatters into 6–8 spinning diamond ice shards + frost ring on hit. |
| **Meteor Crater** | Red ground telegraph -> diagonal blazing meteor streak -> brief camera shake + white-gold shockwave + lingering cracked scorched decal (fades over 2.5s). |
| **Heal Sparkles** | Soft emerald ground ring + 8–10 rising glowing `+` symbols and golden motes around player & NosMate. |
| **Level-Up Pillar** | Tall vertical golden beam (`#FFD166` -> transparent top), expanding floor rune circle, rising star sparkles, floating golden `LEVEL UP!` banner. |
| **SP Transform Burst** | 120ms screen-edge golden vignette flash + expanding translucent wing silhouette + shockwave rune ring + radial feather/ember burst. |
| **Hit Feedback** | 60ms white silhouette hit-flash on struck enemy, subtle knockback squash (`scaleX: 1.18, scaleY: 0.85`), 2–4px micro camera shake on crits/boss slams. |

### 6.2 Floating Combat Text
- **Normal Hit**: Crisp white (`#FFFFFF`), `15px` bold rounded sans, `2.5px` `#1E1B2E` stroke, gentle upward arc.
- **Critical Hit**: Oversized `22px` gold-orange (`#FFD166` -> `#FF7B00`), pop-in elastic bounce (`scale 1.5 -> 1.0`), trailing `!` and tiny star icon.
- **Elemental Hit**: Tinted by element (Fire `#FF7B00`, Water/Frost `#38BDF8`, Light `#FDE047`, Shadow `#C084FC`).
- **Heal**: Bright mint `#4ADE80` with `+` prefix.
- **Player Damage Taken**: Vivid crimson `#FF2E4C` drifting slightly left/right so it never obscures player attack numbers.

### 6.3 r0–r7 Loot Beams & Ground Drops
- Every dropped item displays a small icon/orb with gentle vertical bob + ground shadow + compact rarity-colored nameplate pill on hover/nearby.
- **Vertical Light Beams**:
  - `r0–r2`: Ground glint ring only (no tall beam, keeps floor clean).
  - `r3–r4`: Short subtle `40px` translucent beam in blue/teal.
  - `r5` (Ancient): `95px` glowing purple beam + pulsing floor ring.
  - `r6` (Mysterious): `140px` radiant gold beam + rising sparkle particles.
  - `r7` (Legendary): `210px` prismatic multi-hue pillar (`#FF4D8D` / `#FFD166` / `#2CE8F5`) + rotating 4-point star on ground + burst ring on drop.

---

## 7. HUD, Screens & UI Styling

### 7.1 UI Design System (CSS)
- **Frame Style**: Crisp dark-navy glass (`rgba(20, 27, 48, 0.92)`), `2px solid #F5C542` warm gold outer border, `1px inset rgba(255, 255, 255, 0.14)` inner highlight, `10px` rounded corners, soft drop shadow.
- **Typography**: Clean, friendly anime-RPG geometric sans (`'Nunito', 'Fredoka', 'Segoe UI', system-ui, sans-serif`) with tabular numerals (`font-variant-numeric: tabular-nums`) for HP/MP, cooldowns, and damage stats.

### 7.2 Screens & Core HUD Components
1. **Title / Class Select Overlay**:
   - Full-viewport sunny NosVille live canvas background.
   - 3 class cards (**Swordsman**, **Archer**, **Mage**) each featuring a **live animated mini-Canvas chibi preview** (with an interactive **"Preview SP Wings"** toggle so players immediately see the SP Card fantasy).
   - **"Load Custom Art Pack"** button right on the title screen (and in-game HUD) to drop in existing NosTale/custom PNG sprites before or during play.
2. **Bottom-Center ARPG Skill Bar**:
   - **Left/Right Vital Bars**: Glossy HP (ruby) and MP (sapphire) bars (or compact ARPG orbs) with crisp numeric readouts + XP gold sliver along the bottom edge.
   - **Center SP Card Transform Orb/Badge (`R` or `Q`)**: Circular ornate gold-rimmed medallion showing the SP Card crest/wings; fills smoothly with glowing amber energy (`0–100%`), pulses with radiant rays when ready, and shows active drain ring while transformed.
   - **Action Slots**:
     - Skills `1`, `2`, `3`, `4` (`48×48px` rounded-square slots) with custom icons, keycap badges, and a **radial clockwise dark-translucent cooldown sweep** + large centered seconds countdown.
     - Utility slots: `Space` (Dash) and `F` (HP Potion with stack count badge).
3. **Top-Right Minimap & Time-Space Room Tracker**:
   - Compact `150×150px` navy-and-gold frame showing the Time-Space room node map (visited rooms in cyan, current room pulsing gold, connected portals, boss room marked with a crimson horned skull) plus live minimap dots for player, NosMate, enemies, and active portal.
4. **Top-Left Character & NosMate Portrait**:
   - Compact chibi hero portrait + level badge + active SP buff badge, paired with a mini NosMate pet portrait and HP bar right underneath.
5. **Inventory / Equipment / Upgrade Drawer (`I` or HUD button)**:
   - Slide-in navy-and-gold drawer with:
     - **Equipment Paperdoll**: Weapon, Armor, Fairy, SP Card slots showing `+0` to `+10` enhancement glow badges.
     - **Inventory Grid**: r0–r7 colored borders, hover stat comparison tooltip, one-click equip/salvage/upgrade (`+1` to `+10` anvil sparkle).
     - **Art Pack / Sprite Overrides Tab**: Lists all expected asset keys with status badges (`Custom PNG` vs `Procedural`), supports drag-and-drop PNG/folder upload and one-click reset.

---

## 8. Modular `src/art/` File Plan
To keep rendering cleanly decoupled from gameplay logic:
- `src/art/palette.js` — Master color constants, rarity table (`r0–r7`), elemental colors.
- `src/art/AssetRegistry.js` — Manifest loader, drag-and-drop/file-picker override store, filename-to-key mapper, `SpriteAdapter` (`drawEntity`, `drawTile`).
- `src/art/ChibiRenderer.js` — Procedural anime-chibi player classes, SP wings/auras, NosMate pets, enemies, and Raid Boss.
- `src/art/MapRenderer.js` — 2.5D NosVille & Time-Space ground tiles, props, and animated Time-Space portals.
- `src/art/VfxRenderer.js` — Slash arcs, projectiles, craters, telegraphs, particles, loot beams, and floating combat text.
- `src/art/IconRenderer.js` — Crisp procedural Canvas/SVG skill, item, and SP Card icons (also overrideable via `AssetRegistry`).
