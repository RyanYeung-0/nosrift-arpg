# NosRift: Time-Space Chronicles — QA Report

**Date:** 2026-12-16  
**Scope:** Automated verification (`tsc`, `vitest`, `vite build`) + full code & gameplay audit against `docs/GDD.md` (AC-1 through AC-10).  
**Test Suite:** `src/game/__tests__/game.test.ts`

---

## 1. Verification Summary

| Check | Command | Status | Details |
|---|---|---|---|
| TypeScript Typecheck | `npx tsc --noEmit` | **PASS** | 0 type errors |
| Automated Unit & Sim Tests | `npx vitest run` | **PASS** | 26 / 26 tests passed (114 ms) |
| Production Bundle Build | `npm run build` | **PASS** | `dist/index.html` 159.24 kB (gzip 44.43 kB) via `vite-plugin-singlefile` |

**Bug Totals:** **0 P0 (Blocker)** • **3 P1 (High)** • **5 P2 (Medium/Low)**

---

## 2. Acceptance Criteria Status (AC-1 – AC-10)

| ID | Criterion | Status | Notes / Evidence |
|---|---|---|---|
| **AC-1** | Class Selection & Start Flow | **PASS** | `HudController.buildClassCards()` renders Swordsman, Archer, and Mage with base stats, SP1 card preview, and SP wings toggle. Selecting any class enters TS Floor 1 Room 1 cleanly. (See P2-1 for minor double `enterRoom` call in `startNewRun`.) |
| **AC-2** | Hybrid Controls Integrity | **PASS** | Verified in Vitest: LMB click-to-move sets `moveTarget`, LMB enemy chases & attacks, hold LMB continuous move/attack, WASD/Arrows immediately cancel `moveTarget` and `attackTargetId`, Space dashes with `0.22 s` i-frames, no `W` vs skill keybind conflicts. |
| **AC-3** | Distinct Class Kits & Combat Math | **PASS** | All 3 classes have distinct basic attacks + 4 base skills + 4 SP skills (`1–4`), MP costs, cooldowns, tooltips, floating damage numbers, crits (`1.65×`), defense mitigation, and elemental fairy bonuses (full on match, 25% universal resonance on non-match). No NaN or negative damage. |
| **AC-4** | SP Card Transformation (`G`) | **PASS** | Verified in Vitest: starts at `30 SP`, gains SP in Base form only (capped at `100`), blocks activation `< 25 SP`, transforms at `>= 25 SP` with `+20%` damage, `+15%` move speed/DEF, skill swap `1–4`, transform burst, `-4.0 SP/s` drain, auto-revert at `0 SP`, and manual toggle off preserving SP. |
| **AC-5** | NosMate Pet Companion | **PASS** | Verified in Vitest: orbits player, teleports if `dist > 12 u`, auto-attacks enemies within `5.5 u`, scales with player level, takes light aggro, enters KO at `0 HP`, and auto-revives after `12.0 s` with HUD countdown. |
| **AC-6** | Time-Space Room Progression & Portal | **PASS** | Verified in Vitest: Room 1 & Room 2 spawn multi-wave encounters (`Wave 1` → `Wave 2` at threshold), portal remains locked until `0` enemies remain, then unlocks and transitions Room 1 → 2 → 3 with `0.4 s` fade. |
| **AC-7** | Raid Boss & Telegraphed AoE | **PASS (with P1-2)** | Room 3 spawns `Dark Kenko Warlord` with top-center boss HP bar + `55%` notch, red telegraphed Rift Slam / Shadow Wave / Phase 2 Cataclysm rings, enrages + summons `2× Wild Fox + 1× Mandra` at `<= 55% HP`, and drops 3+ equipment Loot Fountain (`r4+` F1 / `r5+` F2+). **Caveat (P1-2):** Portal stays locked if Phase 2 adds survive after Boss dies, even though Victory modal triggers after `1.6 s`. |
| **AC-8** | Endless Rift & Death Recovery | **PASS (with P1-1)** | Defeating Room 3 boss unlocks Victory modal and `advanceToNextFloor()` scales Floor 2+ enemy HP (`+35%`), ATK (`+22%`), XP/Gold (`+30%`) while preserving gear/level/gold. Dying triggers Defeat modal and `retryCurrentFloor()` restores full HP/MP at Room 1. **Caveat (P1-1):** Dying while SP is active leaves `+15%` SP speed/DEF baked into `player.stats` after Retry. |
| **AC-9** | Loot, Rarity (`r0–r7`), Fairies & Upgrade Anvil | **PASS** | Verified in Vitest: `r0–r7` rarity tiers, auto-pickup gold/potions, 16-slot bag cap with overflow protection, live stat updates on equip, salvage-for-gold, and `+0` to `+7` Upgrade Anvil with exact gold costs (`60..900`) and safe-on-fail behavior. |
| **AC-10** | Visual Clarity & Zero Soft-Locks | **PASS** | HUD uses `pointer-events: none` on overlay layer with `pointer-events: auto` only on interactive buttons/slots; non-overlapping corner/bottom framing works at `1280×720` and `1920×1080`; enemies clamp strictly inside `[3.0, width-3.0] × [3.0, height-3.0]`; zero soft-locks or NaN stats in full Floor 1 → Floor 2 simulation. |

---

## 3. Bugs & GDD Discrepancies Found

### P0 — Blocker
*None found.*

---

### P1 — High Severity

#### **P1-1: `retryCurrentFloor()` retains SP / Rage / DEF buff stats if player dies while buffed**
- **Location:** `src/game/world.ts:235-250`
- **Repro Steps:**
  1. Start a run, press `G` to activate SP form (granting `+15%` Move Speed and `+15%` DEF) or cast `Flame Morale` / `Iron Provoke`.
  2. Let enemies reduce Player HP to `0` while `spActive === true`.
  3. Click **Retry Current Floor** (`retryCurrentFloor()`).
- **Expected:** Player respawns in Base form with Base stats and all temporary buff timers cleared.
- **Actual:** `p.stats = computePlayerStats(p)` is executed on line 237 **before** `p.spActive = false` on line 242, and `p.rageBuffTimer`, `p.defBuffTimer`, `p.hitStunTimer`, `p.dashTimer`, `p.knockbackVx/Vy` are not reset. The player permanently keeps `+15%` Move Speed and `+15%` DEF in Base form until stats are next recomputed (e.g., level up or gear swap).
- **Recommended Fix:** Clear `p.spActive = false`, `p.rageBuffTimer = 0`, `p.defBuffTimer = 0`, `p.dashTimer = 0`, `p.hitStunTimer = 0`, `p.knockbackVx = 0`, `p.knockbackVy = 0` **before** calling `p.stats = computePlayerStats(p)`.

#### **P1-2: Room 3 Boss death triggers Victory modal while Phase 2 adds remain alive and Next Floor Portal stays locked**
- **Location:** `src/game/world.ts:1500-1516`, `src/game/world.ts:1568-1575`
- **Repro Steps:**
  1. Enter Room 3 (`Rift Sanctum`), drop `Dark Kenko Warlord` below `55%` HP so it summons `2× Wild Fox` and `1× Mandra`.
  2. Kill the Boss while at least 1 add is still alive.
  3. Wait `1.6 s` for the Victory modal, then click **Collect Remaining Loot**.
- **Expected (GDD §1.2):** When Boss HP reaches `0`, the Next Floor Portal unlocks immediately (and adds should be cleared or non-blocking).
- **Actual:** `victoryDelayTimer` opens the Victory modal after `1.6 s`, but `checkWaveAndPortalProgress()` requires `this.state.enemies.length === 0` to unlock `room.portal.unlocked`. Surviving adds keep the portal locked and can kill the player while collecting boss loot.
- **Recommended Fix:** In `handleEnemyDeath()`, when `enemy.isBoss`, either auto-defeat/despawn remaining boss adds or unlock `room.portal.unlocked = true` directly on boss kill.

#### **P1-3: `sfx.unlock()` throws `ReferenceError: window is not defined` in non-browser / headless environments**
- **Location:** `src/audio/sfx.ts:28-38`
- **Repro Steps:**
  1. Instantiate `GameWorld` in a Node/Vitest environment without stubbing `globalThis.window`.
  2. Call `world.startNewRun('swordsman')` or `world.handleLeftClick(10, 10)`.
- **Expected:** Audio layer fails silently when `window` is undefined (consistent with `assetRegistry.ts:112`).
- **Actual:** `sfx.unlock()` directly accesses `window.AudioContext`, throwing `ReferenceError: window is not defined` (even when `sfx.setMuted(true)`, because `handleLeftClick` and `handleRightClick` call `sfx.unlock()` unconditionally).
- **Recommended Fix:** Add `if (typeof window === 'undefined') return;` at the top of `SfxManager.unlock()`.

---

### P2 — Medium / Low Severity

#### **P2-1: `startNewRun()` invokes `enterRoom(1, false)` twice**
- **Location:** `src/game/world.ts:212-224`
- **Details:** `createInitialState(classId, 'playing')` already calls `this.enterRoom(1, false)` at line 213, and `startNewRun()` immediately calls `this.enterRoom(1, false)` again at line 223. This generates Room 1 twice and leaves orphaned spawn burst particles from the discarded first spawn.

#### **P2-2: Skill projectiles (`Piercing Shot`, `Evasive Volley`) grant `+3 SP` per enemy hit instead of `+5 SP` per cast**
- **Location:** `src/game/world.ts:2317`
- **Details:** Per GDD §3.3, Basic Attack hits grant `+3 SP` while Skill hits grant `+5 SP` per cast that hits `>= 1` enemy. `updateProjectiles()` awards `+3 SP` for every enemy hit by any non-exploding projectile, so piercing/multi-shot skills can over-generate SP on packs.

#### **P2-3: Base Mage `Meteor Shower` (`mg_meteor`) erroneously matches a `Light` Fairy**
- **Location:** `src/game/world.ts:2391`
- **Details:** `updateTelegraphs()` hardcodes `'light'` as `secondaryElement` for all player telegraphs. Per GDD §4.4, base `Meteor Shower` is `Fire` only (only SP1 `Phoenix Cataclysm` is `Fire / Light`).

#### **P2-4: Minor enemy & skill behavior gaps vs GDD**
- **Location:** `src/game/world.ts:2139-2163`, `src/game/world.ts:806-816`
- **Details:**
  - `Mandra` fires sonic orbs immediately when off cooldown without the GDD §7.1 `0.45 s` purple cast wind-up (`castTimer` is declared on `EnemyState` but unused).
  - Swordsman `Iron Provoke` (`sw_iron_provoke`) applies Shield + DEF buff + AoE damage but does not apply a taunt flag forcing enemies off the NosMate pet.

#### **P2-5: `KNOWN_ASSET_KEYS` omits `'prop.pillar'`**
- **Location:** `src/art/assetRegistry.ts:6-32`
- **Details:** `src/types.ts:30` defines `prop.pillar` and Rooms 2–3 spawn `pillar` props, but `KNOWN_ASSET_KEYS` only lists `prop.tree`, `prop.fence`, and `prop.flower`, so `prop.pillar` does not appear in the Inventory Art Pack override list until manually uploaded.

---

## 4. Automated Test Coverage (`src/game/__tests__/game.test.ts`)

All 26 test cases pass across 8 test suites:
1. **Combat Math & Damage Formulas (6 tests):** Base damage, DEF mitigation, crits (`1.65×`), elemental fairy match vs 25% non-match resonance, secondary element matching, SP `1.20×` bonus, extreme/zero/negative inputs (no NaN/negative).
2. **Leveling Curve & Stat Scaling (3 tests):** GDD XP curve Lv 1–6, per-class stat growth & Lv 20 cap & full HP/MP restore, NosMate pet level scaling.
3. **SP Card Gauge & Transformation Rules (3 tests):** Gain/cap/no-gain-while-active, `< 25` rejection, `>= 25` transform buffs & skill swap, manual toggle off, `-4.0 SP/s` drain & auto-revert at `0`.
4. **Hybrid Controls & Simulation (5 tests):** Click-to-move + WASD cancel, Skills `1–4` MP & cooldowns across all 3 classes, Space dash & i-frames blocking enemy telegraph damage, `F` potion recovery & cooldown, `I`/`Tab` inventory simulation pause.
5. **NosMate Pet Companion (1 test):** Follow/teleport (`> 12 u`), auto-attack nearby enemy, `12.0 s` KO auto-revive.
6. **Loot, Rarity (`r0–r7`), Equipping, Salvaging & Upgrade Anvil (3 tests):** `r0–r7` rolls & `minTier`, equip live stat update + salvage gold + 16-slot bag overflow protection, `+0` to `+7` upgrade costs (`60..900`) + safe-on-fail + max cap.
7. **Time-Space Progression, Raid Boss & Death Recovery (3 tests):** Wave 1 → Wave 2 → Portal unlock → Room 1 → 2 → 3 transition, Dark Kenko Warlord Phase 2 enrage/summons at `<= 55% HP` + Loot Fountain + Floor 2 scaling, Player defeat → Retry Floor recovery.
8. **External AssetRegistry Mapping & Alias Resolution (2 tests):** Filename/path normalization (`player_swordsman.png` → `player.swordsman`), ART_SPEC alias resolution (`enemy.dander` → `enemy.seedle`, `boss.ts_lord` → `boss.dark_kenko_warlord`), register/get/list/clear/onChange lifecycle.
