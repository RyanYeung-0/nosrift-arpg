# NosRift: Time-Space Chronicles — Game Design Document (v1.0)

**Genre:** 2.5D Isometric Action RPG (Diablo-like combat × NosTale aesthetic & progression)  
**Platform:** Web Browser (HTML5 Canvas / WebGL 2D-2.5D, Desktop Keyboard + Mouse, Single-Player v1)  
**Target Resolution:** 1280×720 minimum (scales responsively to 1920×1080+, 60 FPS target)  
**Coordinate System:** 2.5D Isometric projection (2:1 tile aspect ratio, e.g., `64×32` px world tiles or equivalent screen-space isometric units; all distances below are in **world units (u)** where `1 u = 1 meter ≈ 48 px` on screen).

---

## 1. Core Gameplay Loop & Time-Space Structure

### 1.1 High-Level Loop
```
[Title / Class Select Screen]
        │  Pick Swordsman, Archer, or Mage
        ▼
[Time-Space Floor N — Room 1: Clearing]
        │  Defeat all enemies -> Glowing Time-Space Portal activates
        ▼
[Time-Space Floor N — Room 2: Ambush]
        │  Defeat all waves -> Glowing Time-Space Portal activates
        ▼
[Time-Space Floor N — Room 3: Raid Boss Arena]
        │  Defeat Dark Kenko Warlord -> Boss Loot Fountain + Victory Modal
        ├──► [Continue to TS Floor N+1] (Endless Rift Scaling, keeps gear/level/gold)
        └──► [Return to Class Select]
```

- **Death / Defeat Flow:** If Player HP reaches `0`, a **Time-Space Fractured** modal appears with two options:
  1. **Retry Floor N** (respawns player at Room 1 of current Floor N with 100% HP/MP, keeps all gear, level, and gold; resets room spawns).
  2. **Return to Class Select** (starts a fresh run).

### 1.2 Time-Space Room Layout & Spawning (Floor 1 Baseline)
Each Time-Space (TS) Floor consists of **3 connected arena rooms** themed after **NosVille Meadows** (lush sunlit grass, stone paths, wooden fences, ancient Time-Space crystal pillars, and glowing blue-violet rift portals).

| Room | Name | Arena Size (World Units) | Encounter Structure | Portal Unlock Condition |
|---|---|---|---|---|
| **Room 1** | Sunlit Meadow | `28 u × 22 u` | **2 Waves:** Wave 1 spawns immediately (`4× Seedle`, `2× Wild Fox`). Wave 2 spawns when ≤ 1 enemy remains (`3× Seedle`, `2× Wild Fox`, `2× Mandra`). | All enemies defeated (`0` remaining). |
| **Room 2** | Whispering Ruins | `30 u × 24 u` | **2 Waves:** Wave 1 spawns immediately (`3× Wild Fox`, `2× Mandra`, `2× Stone Boing`). Wave 2 spawns when ≤ 2 enemies remain (`4× Seedle`, `2× Mandra`, `2× Stone Boing`). | All enemies defeated (`0` remaining). |
| **Room 3** | Rift Sanctum (Boss) | `32 u × 26 u` | **Boss Encounter:** `1× Dark Kenko Warlord` (spawns in center-north). Summons adds during Phase 2. | Boss HP reaches `0`. Spawns **Next Floor Portal** + Victory/Continue banner. |

- **Time-Space Portal:** Located at the north-east edge of each room (`radius = 1.6 u`). Locked state = dim stone archway with red runes. Unlocked state = swirling cyan/gold vortex with pulsing light beam + minimap beacon + floating `"ENTER PORTAL"` prompt. Walking into the portal (within `1.6 u`) or clicking it when unlocked transitions to the next room with a `0.4 s` fade.

### 1.3 Endless Rift Scaling (TS Floor `F`, where `F ≥ 1`)
Upon clearing Room 3 of Floor `F`, players can enter Floor `F + 1` infinitely:
- **Enemy HP Multiplier:** `1 + 0.35 × (F - 1)`
- **Enemy ATK Multiplier:** `1 + 0.22 × (F - 1)`
- **Enemy XP & Gold Multiplier:** `1 + 0.30 × (F - 1)`
- **Bonus Rare Loot Weight:** `+8%` shift toward higher rarity tiers per floor (capped at Floor 10).
- **Floor Theme Tint (Optional Visual Polish):** Floor 1 = Sunlit Meadows, Floor 2 = Dusk Meadows (amber tint), Floor 3 = Twilight Rift (violet tint), cycling with subtle ambient particle shifts.

---

## 2. Controls & Input Specification (Hybrid ARPG)

All controls work seamlessly together without mode switching. Mouse cursor aims all directional/targeted skills.

| Input | Action | Detailed Behavior |
|---|---|---|
| **Left-Click (Ground)** | Diablo Click-to-Move | Sets a move target at world cursor position and displays a brief green chevron ground ripple (`0.3 s`). Character pathfinds/moves directly toward target until arrival (`dist < 0.2 u`). |
| **Left-Click (Enemy)** | Target & Basic Attack | Moves into class `attackRange` of clicked enemy, then executes **Basic Attack** (`Skill 0`). |
| **Hold Left-Click** | Continuous Move / Attack | Continuously updates move target toward cursor; if hovering an enemy, auto-attacks while in range. |
| **W / A / S / D** or **Arrow Keys** | Instant Direct Movement | Moves immediately along screen-space 8-directional axes (normalized diagonal speed). **Immediately cancels** any active Click-to-Move target. |
| **1, 2, 3, 4** | Cast Skills 1–4 | Casts corresponding class skill (or upgraded SP skill while transformed) aimed toward the mouse cursor. Clicking skill icons on the HUD also triggers them. |
| **Space** | Dash / Dodge Roll | Instant burst movement (`distance = 4.2 u`, `duration = 0.22 s`, `cooldown = 3.5 s`, `MP = 0`) in movement direction (or toward cursor if stationary). Grants **i-frames** (`0.22 s` invulnerability) and leaves an afterimage trail. |
| **G** | SP Card Transform / Revert | Toggles Specialist (SP) form. Requires `SP ≥ 25` to activate. Pressing `G` again reverts to Base form immediately (preserving remaining SP). |
| **F** | Drink Recovery Potion | Consumes 1 Potion from belt: restores **45% Max HP** and **35% Max MP** instantly (`cooldown = 5.0 s`). |
| **I** or **Tab** | Toggle Inventory & Gear | Opens/closes Equipment, Bag, Fairy, and Upgrade Anvil panel. Does not hard-crash combat; slows/pauses optional (v1: **pauses game simulation** while Inventory is open so single-player upgrading is stress-free). |
| **Right-Click (Optional Alias)** | Cast Skill 1 | Mirrors Key `1` (Primary signature skill) for classic Diablo muscle memory. |
| **Esc** | Close Modal / Pause | Closes open UI panel (Inventory) or toggles Pause menu. |

> **Keybind Conflict Rule:** `W` is strictly reserved for upward movement. Never bind skills to `Q/W/E/R`.

---

## 3. Core Combat Math & Progression Formulas

### 3.1 Damage Formula
```
RawDamage    = TotalATK × SkillMultiplier
CritRoll     = (random() < CritChance) ? CritMultiplier : 1.0
ElementBonus = 1.0 + (MatchingElement ? FairyElementPct / 100 : 0)
SPBonus      = IsSPActive ? 1.20 : 1.00
Mitigation   = 100 / (100 + TargetDEF)

FinalDamage  = max(1, round(RawDamage × CritRoll × ElementBonus × SPBonus × Mitigation × random(0.95, 1.05)))
```
- **Base Crit Chance:** `8%` (Swordsman), `15%` (Archer), `10%` (Mage).
- **Base Crit Multiplier:** `1.65×`.
- **Elemental Matching:**
  - Base Class Skills are `Neutral` (except Mage Fireball/Meteor = `Fire`).
  - SP1 Flame Warrior skills = `Fire`.
  - SP1 Frost Ranger skills = `Water`.
  - SP1 Inferno Red Mage skills = `Fire` (and `Light` on Phoenix Burst — benefits from either Fire or Light Fairy).
  - If equipped Fairy matches the skill's element, `ElementBonus` applies full Fairy `%` (e.g., `30%` Fire Fairy → `1.30×` damage). Non-matching Fairy still grants `25%` of its `%` as minor universal arcane resonance so no Fairy feels useless.

### 3.2 Leveling & Stat Growth (Levels 1–20)
- **XP Required for Level `L → L+1`:** `round(100 × 1.35^(L - 1))`
  - Lv 1→2: `100 XP`, Lv 2→3: `135 XP`, Lv 3→4: `182 XP`, Lv 4→5: `246 XP`, Lv 5→6: `332 XP`.
- **On Level Up:**
  - Instant full restore of HP and MP + golden pillar VFX + `"LEVEL UP!"` floating banner.
  - Automatic stat growth per level:
    - **Swordsman:** `+28 Max HP`, `+8 Max MP`, `+4 Base ATK`, `+3 Base DEF`
    - **Archer:** `+20 Max HP`, `+12 Max MP`, `+5 Base ATK`, `+2 Base DEF`
    - **Mage:** `+16 Max HP`, `+18 Max MP`, `+6 Base ATK`, `+1.5 Base DEF`
- **Passive Regen (Out of Hit-Stun):**
  - HP Regen: `1.5% Max HP / sec`
  - MP Regen: `4.5% Max MP / sec`

### 3.3 SP Card Gauge Mechanics
- **Max SP Gauge:** `100` points (starts at `30` on new run so player can test SP quickly in Room 1).
- **SP Generation (in Base Form only):**
  - Basic Attack hit: `+3 SP`
  - Skill hit: `+5 SP` (per cast that hits ≥ 1 enemy)
  - Enemy kill: `+8 SP` (Boss kill: `+35 SP`)
- **Activation Threshold:** `SP ≥ 25`.
- **Active Drain Rate:** `-4.0 SP / sec` while transformed (`100 SP = 25 s` full duration). Auto-reverts at `0 SP`.
- **Transform Buffs (while SP active):**
  - `+20%` Final Damage (`SPBonus = 1.20`)
  - `+15%` Move Speed
  - `+15%` DEF
  - Visual transformation: Glowing elemental **SP Wings** behind character, aura ring on ground, tinted outfit/weapon VFX, and upgraded Skill 1–4 kits.
  - Transform burst: `0.35 s` flash animation that knocks back nearby enemies (`radius = 2.8 u`) and deals `1.0× ATK` elemental damage.

---

## 4. Playable Classes & Signature SP1 Cards

### 4.1 Base Class Stats (Level 1)

| Stat | Swordsman | Archer | Mage |
|---|---:|---:|---:|
| **Max HP** | `240` | `175` | `150` |
| **Max MP** | `90` | `120` | `180` |
| **Base ATK** | `24` | `26` | `28` |
| **Base DEF** | `16` | `10` | `8` |
| **Move Speed** | `5.0 u/s` | `5.6 u/s` | `5.0 u/s` |
| **Basic Attack Range** | `2.2 u` (Melee Cleave `110°`) | `7.5 u` (Bow Arrow) | `7.0 u` (Magic Bolt) |
| **Basic Attack Cooldown** | `0.55 s` | `0.42 s` | `0.50 s` |
| **Basic Attack Multiplier** | `1.00×` | `0.85×` | `0.95×` |
| **Crit Chance** | `8%` | `15%` | `10%` |
| **SP1 Card Name** | **Flame Warrior** | **Frost Ranger** | **Inferno Red Mage** |
| **SP1 Element** | `Fire` | `Water` | `Fire / Light` |

---

### 4.2 Swordsman → SP1: Flame Warrior (`Fire`)

**Base Skills (Swordsman):**
| Key | Skill Name | MP | CD | Multiplier | Range / AoE | Effect |
|---|---|---:|---:|---:|---|---|
| **LMB** | Cross Cleave | `0` | `0.55 s` | `1.00×` | `2.2 u` (`110°` cone) | Sweeping sword cleave hitting all enemies in front arc. |
| **1** | Triple Slash | `12` | `3.5 s` | `1.85×` | `2.8 u` (`120°` cone) | Rapid 3-hit melee flurry in front; brief hit-stop juice. |
| **2** | Shoulder Charge | `16` | `6.0 s` | `1.60×` | `5.5 u` dash line (`1.4 u` width) | Lunges toward cursor, damaging & stunning enemies hit for `1.2 s`. |
| **3** | Iron Provoke | `20` | `10.0 s` | `0.80×` | `4.5 u` radius | Taunts nearby enemies, grants **Shield = 30% Max HP** for `5.0 s` and `+30% DEF`. |
| **4** | Cyclone Whirlwind | `30` | `11.0 s` | `2.80×` (total) | `3.4 u` radius | Spins for `1.2 s` (4 ticks × `0.70×`), moving at `75%` speed while slicing all around. |

**SP1 Skills — Flame Warrior (`Fire`, Fiery Red/Gold Wings + Rage Aura):**
| Key | SP Skill Name | MP | CD | Multiplier | Range / AoE | Upgraded Effect |
|---|---|---:|---:|---:|---|---|
| **1** | Blazing Wave | `14` | `3.0 s` | `2.20×` | `6.0 u` shockwave (`1.8 u` width) | Launches a piercing crescent wave of fire that burns targets (`+30% ATK` over `3 s`). |
| **2** | Magma Tackle | `18` | `5.5 s` | `2.10×` | `6.0 u` dash + `2.6 u` slam | Blazing dash that erupts in a magma ring on arrival, stunning `1.5 s`. |
| **3** | Flame Morale | `22` | `9.5 s` | `1.20×` | `5.0 u` radius | Fiery roar granting **Shield = 35% Max HP** + **Rage Aura** (`+25% ATK` for `6 s`) + AoE burn. |
| **4** | Dragon Inferno Spin | `32` | `10.0 s` | `3.60×` (total) | `4.2 u` radius | Massive flame vortex (4 ticks × `0.90×`) leaving scorched ground (`0.5×` DoT for `2.5 s`). |

---

### 4.3 Archer → SP1: Frost Ranger (`Water`)

**Base Skills (Archer):**
| Key | Skill Name | MP | CD | Multiplier | Range / AoE | Effect |
|---|---|---:|---:|---:|---|---|
| **LMB** | Swift Arrow | `0` | `0.42 s` | `0.85×` | `7.5 u` (proj speed `18 u/s`) | Fast single-target arrow shot. |
| **1** | Piercing Shot | `14` | `3.5 s` | `1.95×` | `9.5 u` line (`0.9 u` width) | High-velocity arrow piercing all enemies in a line. |
| **2** | Frost Trap | `18` | `7.0 s` | `1.40×` | Cast `6.0 u`, trigger `2.4 u` radius | Places an icy rune snare; detonates immediately if enemy is inside (or waits `8 s`), slowing enemies by `45%` for `3.5 s`. |
| **3** | Evasive Volley | `18` | `6.5 s` | `1.50×` | Backstep `3.2 u` + `6.5 u` (`50°` cone) | Fires a 3-arrow fan while vaulting backward away from cursor. |
| **4** | Arrow Rain | `32` | `10.5 s` | `2.90×` (total) | Cast `8.0 u`, `3.6 u` radius | Showers arrows for `1.5 s` (5 ticks × `0.58×`) over target area. |

**SP1 Skills — Frost Ranger (`Water`, Crystalline Ice Wings + Frost Trail):**
| Key | SP Skill Name | MP | CD | Multiplier | Range / AoE | Upgraded Effect |
|---|---|---:|---:|---:|---|---|
| **1** | Glacial Lance | `16` | `3.0 s` | `2.40×` | `10.5 u` line (`1.2 u` width) | Giant piercing ice spear; applies **Chill** (`-35%` move speed for `3 s`). |
| **2** | Absolute Zero Trap | `20` | `6.5 s` | `1.85×` | Cast `6.5 u`, `3.0 u` radius | Instant frost nova that **Freezes** (stuns) regular enemies for `2.0 s` (`1.0 s` on boss). |
| **3** | Rapid Frost Volley | `20` | `5.5 s` | `2.30×` | `8.0 u` (`60°` cone) | Fires a 5-icicle fan + leaves an **Icy Trail** behind player for `3 s` (`-40%` slow to pursuers). |
| **4** | Blizzard Hailstorm | `34` | `9.5 s` | `3.75×` (total) | Cast `8.5 u`, `4.2 u` radius | Raging frost storm (5 ticks × `0.75×`) chilling all enemies inside by `50%`. |

---

### 4.4 Mage → SP1: Inferno Red Mage (`Fire / Light`)

**Base Skills (Mage):**
| Key | Skill Name | MP | CD | Multiplier | Range / AoE | Effect |
|---|---|---:|---:|---:|---|---|
| **LMB** | Arcane Bolt | `0` | `0.50 s` | `0.95×` | `7.0 u` (proj speed `15 u/s`) | Glowing mana bolt; restores `+3 MP` on hit. |
| **1** | Fireball | `18` | `3.2 s` | `2.05×` (`Fire`) | `8.0 u` range, `2.3 u` blast radius | Hurls a blazing orb that explodes on impact or at cursor. |
| **2** | Arcane Nova | `22` | `6.5 s` | `1.55×` | `3.6 u` radius around self | Radial shockwave pushing enemies back `2.8 u` and briefly slowing `30%` for `2 s`. |
| **3** | Mana Blessing | `24` | `10.0 s` | — | Self (`5.0 s` duration) | Restores `25% Max HP` instantly and wraps Mage in a `20% Max HP` Mana Barrier. |
| **4** | Meteor Shower | `42` | `11.0 s` | `3.30×` (`Fire`) | Cast `8.0 u`, `3.8 u` radius | Calls 3 staggered meteors (`0.35 s` apart, `1.10×` each) with dramatic ground impact rings. |

**SP1 Skills — Inferno Red Mage (`Fire / Light`, Blazing Phoenix Wings):**
| Key | SP Skill Name | MP | CD | Multiplier | Range / AoE | Upgraded Effect |
|---|---|---:|---:|---:|---|---|
| **1** | Hellfire Orb | `20` | `2.8 s` | `2.55×` (`Fire`) | `8.5 u` range, `2.9 u` blast | Superheated fireball leaving a `2.5 s` burning patch (`0.6×` DoT). |
| **2** | Solar Flare Nova | `24` | `6.0 s` | `2.15×` (`Light`) | `4.4 u` radius around self | Radiant knockback (`3.5 u`) + blinds/stuns regular enemies for `1.2 s`. |
| **3** | Phoenix Blessing | `26` | `9.5 s` | `1.40×` (`Fire`) | Self + `3.5 u` burst | Heals `30% Max HP`, grants `25% Max HP` Flame Barrier, and damages nearby foes. |
| **4** | Phoenix Cataclysm | `45` | `10.0 s` | `4.20×` (`Fire/Light`) | Cast `8.5 u`, `4.5 u` radius | Summons a diving spectral Phoenix dealing massive burst + `3 s` inferno burn. |

---

## 5. NosMate Pet Companion

Every player starts accompanied by a loyal chibi **NosMate** pet!
- **Default Pet:** **Woolly Ram** (fluffy white/cream chibi sheep with tiny golden horns & cute bounce walk; Swordsman/Mage) or **Baby Fox** (fluffy orange chibi fox; Archer — or selectable/randomized cosmetic variant with identical balanced stats in v1).
- **AI & Behavior:**
  - **Follow:** Orbits `1.8 u – 2.5 u` behind/beside the player; teleports to player if `dist > 12 u` or on room transition.
  - **Auto-Attack:** Automatically targets the nearest enemy within `5.5 u` of the player (prefers player's current target).
  - **Light Aggro:** Enemies within `2.0 u` of the pet have a `30%` chance to target the pet instead of the player, soaking hits naturally.
  - **Auto-Revive:** If Pet HP hits `0`, pet collapses with dizzy stars (`KO` state) and automatically revives next to the player at `100% HP` after **`12.0 s`** (circular cooldown ring shown on Pet HUD frame).
- **Pet Stats (Scales with Player Level `L`):**
  - **Max HP:** `120 + 22 × (L - 1)`
  - **ATK:** `12 + 3.0 × (L - 1)`
  - **DEF:** `10 + 2.0 × (L - 1)`
  - **Move Speed:** `5.8 u/s`
  - **Attack Range / CD:** `1.6 u` melee headbutt/bite, `1.1 s` cooldown (`1.0×` Pet ATK).

---

## 6. Loot, Rarity Tiers, Fairies & Upgrading

### 6.1 Equipment Slots (3 Active Slots + 16-Slot Bag)
1. **Weapon** (Class-locked or universal scaling: Sword / Bow / Staff) — Grants **+ATK** and **+Crit Chance** (on `r4+`).
2. **Armor** (Tunic / Plate / Robe) — Grants **+DEF** and **+Max HP**.
3. **Fairy** (Floating elemental orb/sprite orbiting player's shoulder) — Element: `Fire`, `Water`, `Light`, or `Shadow`. Grants **Elemental Damage %** (`15%` to `65%` depending on rarity & level).

### 6.2 NosTale-Style Rarity Tiers (`r0` – `r7`)

| Tier | Label | Hex Color | Drop Weight (Floor 1) | Stat Multiplier | Ground Beam Effect |
|---|---|---|---:|---:|---|
| **r0** | Damaged | `#9CA3AF` (Gray) | `22%` | `0.85×` | Small label, no beam |
| **r1** | Useful | `#F3F4F6` (White) | `28%` | `1.00×` | Small label, subtle glow |
| **r2** | Good | `#4ADE80` (Green) | `22%` | `1.15×` | Soft green shimmer |
| **r3** | High Quality | `#38BDF8` (Sky Blue) | `14%` | `1.32×` | Blue vertical sparkle |
| **r4** | Excellent | `#A855F7` (Purple) | `8%` | `1.52×` | Purple light pillar |
| **r5** | Ancient | `#F59E0B` (Amber/Gold) | `4%` | `1.75×` | Tall gold light pillar + chime |
| **r6** | Mysterious | `#FB7185` (Crimson/Rose) | `1.5%` | `2.05×` | Tall crimson pillar + chime |
| **r7** | Legendary | `#FDE047` (Radiant Gold-Prism) | `0.5%` | `2.45×` | Radiant prismatic beam + fanfare + minimap star |

- **Base Item Power (at Item Level `IL = Floor`):**
  - Weapon Base ATK: `10 + 5 × IL` (multiplied by Rarity Multiplier)
  - Armor Base DEF: `6 + 3 × IL`, Base HP: `35 + 20 × IL` (multiplied by Rarity Multiplier)
  - Fairy Base Element %: `round(18 × RarityMultiplier)` (e.g., `r1 = 18%`, `r4 = 27%`, `r7 = 44%`, plus `+3%` per upgrade level).
- **Starter Gear:** Every new character begins equipped with `r1 +0` Weapon, `r1 +0` Armor, and an `r1` matching-element Fairy (`Fire` for Swordsman/Mage, `Water` for Archer, `20%` bonus) + `3` Recovery Potions.

### 6.3 Loot Drop & Pickup Rules
- **Regular Mob Kill:**
  - `100%` chance to drop **Gold** (`12–25 × FloorScale`).
  - `22%` chance to drop a **Recovery Potion** (if player has `< 10` potions).
  - `28%` chance to drop **1 Equipment item** (Weapon `40%`, Armor `40%`, Fairy `20%`).
- **Raid Boss Kill:**
  - Guaranteed **Loot Fountain:** `150–220 × FloorScale` Gold + `2` Potions + **3 Equipment items** (at least 1 guaranteed `r4+`, Floor 2+ guarantees `r5+`).
- **Pickup Mechanics:**
  - **Gold & Potions:** **Auto-pickup** when player walks within `2.6 u` (magnetizes toward player smoothly).
  - **Equipment:** Displays glowing beam + rarity-colored pill label (e.g., `[r5] Ancient Flame Blade`). Picked up by **walking over (`dist < 1.3 u`)** OR **Left-Clicking the label**.
  - **Bag Full (`16/16`):** Clicking an item shows `"Bag Full — Salvage items in Inventory (I)"`. Players can click **Salvage** on any bag item to convert it into Gold (`25 × RarityTier × Floor`).

### 6.4 Upgrade Anvil (`+0` to `+7`) in Inventory
Players can upgrade their currently equipped **Weapon**, **Armor**, or **Fairy** directly inside the Inventory panel (`I` / `Tab`) using Gold:

| Upgrade Step | Gold Cost | Success Rate | Cumulative Stat Bonus | Failure Penalty |
|---|---:|---:|---:|---|
| `+0 → +1` | `60` | `100%` | `+12%` | None |
| `+1 → +2` | `110` | `100%` | `+25%` | None |
| `+2 → +3` | `180` | `90%` | `+40%` | Gold spent; item **never breaks or downgrades** |
| `+3 → +4` | `280` | `80%` | `+58%` | Gold spent; item safe |
| `+4 → +5` | `420` | `70%` | `+80%` | Gold spent; item safe |
| `+5 → +6` | `620` | `60%` | `+105%` | Gold spent; item safe |
| `+6 → +7` | `900` | `50%` | `+135%` | Gold spent; item safe |

- **Visual Juice:** Upgrading plays a crisp anvil spark burst + `"UPGRADE SUCCESS (+N)!"` (gold text) or `"UPGRADE FAILED (Item Safe)"` (amber text). Weapons at `+5` and `+7` gain a subtle glowing aura on the character sprite.

---

## 7. Enemies & Raid Boss Mechanics

### 7.1 Regular Enemies (Floor 1 Baseline Stats)

| Enemy | Archetype & Visual | HP | ATK | DEF | Speed | Range | XP | Behavior |
|---|---|---:|---:|---:|---:|---:|---:|---|
| **Seedle** | Bouncy green leaf-slime | `75` | `14` | `4` | `2.8 u/s` | `1.4 u` | `22` | Hops toward player/pet in packs; simple melee bump (`1.3 s` CD). |
| **Wild Fox** | Fast amber woodland fox | `65` | `18` | `3` | `4.6 u/s` | `1.5 u` | `28` | Fast rusher; performs a short lunge (`0.8 s` CD) and circles briefly. |
| **Mandra** | Screaming root-bulb caster | `80` | `22` | `5` | `2.4 u/s` | `6.8 u` | `35` | Stays at mid-range; telegraphs a `0.45 s` purple cast glow then fires a dodgeable sonic orb (`10 u/s`, `2.2 s` CD). |
| **Stone Boing** | Heavy mossy rock golem | `185` | `30` | `12` | `2.1 u/s` | `2.0 u` | `55` | Slow bruiser; every 3rd attack telegraphs a `0.9 s` red ground circle (`2.4 u` radius) for a `1.5×` Heavy Slam. |

### 7.2 Room 3 Raid Boss: **Dark Kenko Warlord**
- **Visual:** Towering armored shadow-samurai/gnoll warlord (`2.2×` player scale) wielding a glowing crimson-violet greatblade, dark horns, and floating rift embers.
- **Floor 1 Baseline Stats:**
  - **Max HP:** `1,150`
  - **ATK:** `38`
  - **DEF:** `14`
  - **Move Speed:** `3.4 u/s`
  - **XP Reward:** `250 XP`
- **Multi-Phase Combat & Telegraphed AoE Mechanics:**
  - **Phase 1 (`100% – 55% HP`):**
    1. **Dark Cleave (Basic):** `1.0× ATK` front cleave (`2.6 u` range, `1.5 s` CD).
    2. **Rift Slam (Every `6.5 s`):** Boss raises sword; **bright red telegraphed circle (`3.4 u` radius)** fills over **`1.1 s`** under player's position → explodes for `1.7× ATK` + knockback. Easily dodgeable with `Space` or walking out.
    3. **Shadow Shockwave (Every `9.0 s`):** **Red telegraphed rectangle (`10.0 u × 2.2 u`)** fills over **`1.0 s`** aimed at player → fires a dark crescent wave for `1.5× ATK`.
  - **Phase 2 Transition (`55% HP` — Enrage & Summon):**
    - Boss roars (brief `1.0 s` invulnerable cast + screen shake + banner `"DARK KENKO WARLORD ENRAGES!"`).
    - Summons **`2× Wild Fox`** and **`1× Mandra`** (once per fight).
    - Boss gains `+15%` attack speed and crimson aura.
  - **Phase 2 Additional Attack (`< 55% HP`):**
    4. **Time-Space Cataclysm (Every `11.0 s`):** Spawns **4 staggered red telegraphed rings (`2.6 u` radius each)** around the arena filling over **`1.25 s`** → detonates sequentially for `1.8× ATK` each, creating thrilling Diablo-style dodge choreography.

---

## 8. HUD & UI Requirements

### 8.1 Screen Layout (Non-Obtrusive ARPG Layout)
1. **Top-Left — Player & NosMate Frames:**
   - Class portrait + Level badge (`Lv. 1`) + current Floor indicator (`TS Floor 1 — Room 1/3`).
   - **HP Bar** (crimson, numeric `240 / 240`), **MP Bar** (azure, `90 / 90`), **SP Gauge** (golden-violet, `0–100`, pulses & glows `"READY [G]"` when `≥ 25`).
   - **NosMate Pet Mini-Frame** directly below: Pet icon, mini HP bar, or `"KO (8s)"` revive countdown.
2. **Top-Center — Raid Boss Bar (Room 3 only):**
   - Wide ornate health bar (`Dark Kenko Warlord — Lv. 3`) with phase marker notch at `55%` HP.
3. **Top-Right — Minimap & Utility:**
   - Compact `140×110 px` translucent minimap showing room bounds, player (cyan dot), pet (green dot), enemies (red dots), boss (skull), loot (`r5+` stars), and Portal (pulsing blue-gold ring when unlocked).
   - Gold counter + Inventory button `[I]` + Mute/Audio toggle button.
4. **Bottom-Center — Diablo/NosTale Action Bar:**
   - **Left:** Equipped **Fairy** icon (element badge + `%` bonus) + **SP Card** slot (`[G]`, highlights when active).
   - **Center:** 4 Skill Slots (`[1]`, `[2]`, `[3]`, `[4]`) + **Dash** (`[Space]`) + **Potion** (`[F]` with remaining count badge). Each slot shows radial/vertical cooldown sweep, numeric cooldown (`2.4`), MP cost, and hover tooltip.
   - **Bottom Edge:** Thin full-width **XP Bar** (`Lv. 1 — 45 / 100 XP`).
5. **World-Space Combat Feedback:**
   - Floating damage numbers: White (normal), **Large Gold + `!`** (Crit), Orange/Cyan (Elemental/SP), Red (Player hit), Green (Heal).
   - Enemy HP bars above damaged enemies; glowing ground rings for boss telegraphs; rarity-colored pill labels for ground loot.
6. **Inventory & Upgrade Modal (`I` / `Tab`):**
   - Left column: Character stats summary (HP, MP, ATK, DEF, Crit%, Element%) + 3 Equipped slots (Weapon, Armor, Fairy) with an **"Upgrade (+N)"** button showing Gold cost, success %, and stat gain.
   - Right column: 16-slot Bag grid. Clicking an item shows a comparison tooltip (green/red stat deltas vs equipped) + **Equip** and **Salvage** buttons.

---

## 9. QA Acceptance Criteria (AC-1 through AC-10)

Every build must pass all 10 criteria before release:

- **AC-1 — Class Selection & Start Flow:** Launching the app displays the Title/Class Select screen with all 3 classes (**Swordsman**, **Archer**, **Mage**), showing their base stats and SP1 card preview. Selecting any class enters **TS Floor 1 — Room 1** immediately at 60 FPS with zero console errors.
- **AC-2 — Hybrid Controls Integrity:** Left-clicking ground moves the character to the clicked spot; left-clicking an enemy moves into range and basic attacks; holding left-click moves/attacks continuously; pressing **WASD** or **Arrow keys** moves immediately and cancels active click-to-move; **Space** dashes with brief invulnerability; no keybind conflicts exist between movement (`WASD`) and skills (`1–4`).
- **AC-3 — Distinct Class Kits & Combat Math:** All 3 classes have distinct basic attacks and 4 functional skills on keys `1–4` with working MP costs, cooldown timers, tooltips, hit detection, and floating damage numbers (including crits and elemental bonuses).
- **AC-4 — SP Card Transformation (`G`):** Hitting/killing enemies fills the SP Gauge (`0–100`). At `≥ 25 SP`, pressing `G` transforms the character into their class SP1 (**Flame Warrior**, **Frost Ranger**, or **Inferno Red Mage**), rendering glowing SP wings/aura, applying stat boosts, swapping skills `1–4` to upgraded SP skills, draining SP over time, and allowing manual toggle-off via `G` or automatic revert at `0 SP`.
- **AC-5 — NosMate Pet Companion:** The NosMate pet follows the player across rooms, auto-attacks nearby enemies, takes damage/aggro, enters KO state at `0 HP`, and automatically revives after `12 s` with a visible HUD indicator.
- **AC-6 — Time-Space Room Progression & Portal:** Room 1 and Room 2 spawn multi-wave enemies; the Time-Space Portal stays locked until `0` enemies remain, then visually activates and transitions the player into the next room when entered.
- **AC-7 — Raid Boss & Telegraphed AoE:** Room 3 spawns the **Dark Kenko Warlord** with a top-center boss HP bar. The boss executes telegraphed red ground-ring AoE attacks that can be dodged, transitions into Phase 2 at `55% HP` (enrage + add summon + multi-ring Cataclysm), and drops a multi-item Loot Fountain on defeat.
- **AC-8 — Endless Rift & Death Recovery:** Defeating the Room 3 boss allows advancing to **TS Floor 2, 3, ...** with scaled enemy HP/ATK/rewards while retaining gear, level, and gold. Dying displays the Defeat modal with a working **Retry Floor** button.
- **AC-9 — Loot, Rarity (`r0–r7`), Fairies & Inventory Upgrade:** Defeated enemies drop auto-pickup Gold/Potions and rarity-tiered Equipment (`r0–r7`) with glowing beams/labels. Opening Inventory (`I`/`Tab`) lets the player inspect, equip, and salvage Weapons, Armor, and Fairies (updating stats & elemental damage live) and upgrade equipped items (`+0` to `+7`) using Gold with clear feedback.
- **AC-10 — Visual Clarity & Zero Soft-Locks:** HUD never overlaps critical center gameplay at `1280×720` or `1920×1080`, enemies never spawn outside walkable arena bounds, and a full Floor 1 → Floor 2 playthrough completes cleanly without soft-locks, NaN stats, or uncaught exceptions.
