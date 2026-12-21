import type { ClassId, EquipmentItem, EquipmentSlot, WingStyle } from '../types';
import {
  CLASSES,
  DASH_COOLDOWN,
  ELEMENT_COLORS,
  ELEMENT_LABELS,
  getSpUpgradeStats,
  MAX_BAG_SIZE,
  POTION_COOLDOWN,
  RARITY_BY_TIER,
  SP_MAX_UPGRADE,
  WING_STYLES,
} from '../game/data';
import { getEffectiveItemStats, getSalvageValue, getUpgradeStep } from '../game/combat';
import type { GameWorld } from '../game/world';
import type { GameRenderer } from '../art/renderer';
import { assetRegistry, KNOWN_ASSET_KEYS } from '../art/assetRegistry';
import { sfx } from '../audio/sfx';

export class HudController {
  private world: GameWorld;
  private renderer: GameRenderer;

  // Screens
  private titleScreen = document.getElementById('title-screen')!;
  private hudRoot = document.getElementById('hud-root')!;
  private inventoryModal = document.getElementById('inventory-modal')!;
  private pauseModal = document.getElementById('pause-modal')!;
  private victoryModal = document.getElementById('victory-modal')!;
  private defeatModal = document.getElementById('defeat-modal')!;
  private artFileInput = document.getElementById('art-file-input') as HTMLInputElement;

  // Title preview state
  private titleSpToggle = document.getElementById('title-sp-toggle') as HTMLInputElement;
  private titleWingTierWrap = document.getElementById('title-wing-tier-wrap')!;
  private titleWingSlider = document.getElementById('title-wing-slider') as HTMLInputElement;
  private titleWingLevelBadge = document.getElementById('title-wing-level-badge')!;
  private titleWingStylePills = document.getElementById('title-wing-style-pills')!;
  private titleArtCount = document.getElementById('title-art-count')!;
  private previewCanvases: { classId: ClassId; canvas: HTMLCanvasElement }[] = [];
  private previewWingLevel = 15;
  private previewWingStyle: WingStyle | 'default' = 'default';

  // HUD elements
  private hudClassBadge = document.getElementById('hud-class-badge')!;
  private hudLevel = document.getElementById('hud-level')!;
  private hudFloorRoom = document.getElementById('hud-floor-room')!;
  private hudHpFill = document.getElementById('hud-hp-fill')!;
  private hudShieldFill = document.getElementById('hud-shield-fill')!;
  private hudHpText = document.getElementById('hud-hp-text')!;
  private hudMpFill = document.getElementById('hud-mp-fill')!;
  private hudMpText = document.getElementById('hud-mp-text')!;
  private hudSpFill = document.getElementById('hud-sp-fill')!;
  private hudSpText = document.getElementById('hud-sp-text')!;

  private hudPetName = document.getElementById('hud-pet-name')!;
  private hudPetStatus = document.getElementById('hud-pet-status')!;
  private hudPetHpFill = document.getElementById('hud-pet-hp-fill')!;
  private hudPetHpText = document.getElementById('hud-pet-hp-text')!;

  private bossBarWrap = document.getElementById('boss-bar-wrap')!;
  private bossName = document.getElementById('boss-name')!;
  private bossPhaseTag = document.getElementById('boss-phase-tag')!;
  private bossHpFill = document.getElementById('boss-hp-fill')!;
  private bossHpText = document.getElementById('boss-hp-text')!;

  private eventBanner = document.getElementById('event-banner')!;
  private bannerTitle = document.getElementById('banner-title')!;
  private bannerSub = document.getElementById('banner-sub')!;

  private hudRoomName = document.getElementById('hud-room-name')!;
  private hudEnemiesLeft = document.getElementById('hud-enemies-left')!;
  private minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
  private nodeR1 = document.getElementById('node-r1')!;
  private nodeR2 = document.getElementById('node-r2')!;
  private nodeR3 = document.getElementById('node-r3')!;
  private hudGold = document.getElementById('hud-gold')!;
  private btnMute = document.getElementById('btn-mute')!;

  private hudFairySlot = document.getElementById('hud-fairy-slot')!;
  private hudFairyPct = document.getElementById('hud-fairy-pct')!;
  private btnSpOrb = document.getElementById('btn-sp-orb')!;
  private spOrbFill = document.getElementById('sp-orb-fill')!;
  private spOrbLabel = document.getElementById('sp-orb-label')!;
  private spOrbUpgrade = document.getElementById('sp-orb-upgrade')!;
  private skillSlotsWrap = document.getElementById('skill-slots')!;
  private skillTooltip = document.getElementById('skill-tooltip')!;

  private dashCdOverlay = document.getElementById('dash-cd-overlay')!;
  private dashCdText = document.getElementById('dash-cd-text')!;
  private potionCount = document.getElementById('potion-count')!;
  private potionCdOverlay = document.getElementById('potion-cd-overlay')!;
  private potionCdText = document.getElementById('potion-cd-text')!;
  private hudXpFill = document.getElementById('hud-xp-fill')!;
  private hudXpText = document.getElementById('hud-xp-text')!;

  // Inventory
  private invGold = document.getElementById('inv-gold')!;
  private invStats = document.getElementById('inv-stats')!;
  private invSpPanel = document.getElementById('inv-sp-panel')!;
  private invEquippedList = document.getElementById('inv-equipped-list')!;
  private invBagCount = document.getElementById('inv-bag-count')!;
  private invBagGrid = document.getElementById('inv-bag-grid')!;
  private invItemDetail = document.getElementById('inv-item-detail')!;
  private anvilFeedback = document.getElementById('anvil-feedback')!;
  private invGearView = document.getElementById('inv-gear-view')!;
  private invArtView = document.getElementById('inv-art-view')!;
  private tabGear = document.getElementById('tab-gear')!;
  private tabArt = document.getElementById('tab-art')!;
  private artKeyList = document.getElementById('art-key-list')!;

  // Modals
  private victoryTitle = document.getElementById('victory-title')!;
  private victoryStats = document.getElementById('victory-stats')!;
  private defeatTitle = document.getElementById('defeat-title')!;

  private lastMode: string = '';
  private lastSpState = false;
  private lastClassId: ClassId | null = null;
  private selectedBagId: string | null = null;
  private skillSlotEls: {
    btn: HTMLButtonElement;
    icon: HTMLElement;
    mp: HTMLElement;
    cdOverlay: HTMLElement;
    cdText: HTMLElement;
  }[] = [];

  constructor(world: GameWorld, renderer: GameRenderer) {
    this.world = world;
    this.renderer = renderer;

    this.buildClassCards();
    this.buildSkillSlots();
    this.bindEvents();
    this.updateArtCountBadge();

    assetRegistry.onChange(() => {
      this.updateArtCountBadge();
      if (this.world.state.mode === 'inventory') {
        this.renderArtKeyList();
      }
    });
  }

  private buildClassCards(): void {
    const container = document.getElementById('class-cards')!;
    container.innerHTML = '';
    this.previewCanvases = [];

    const order: ClassId[] = ['swordsman', 'archer', 'mage'];
    for (const id of order) {
      const cls = CLASSES[id];
      const card = document.createElement('div');
      card.className = 'class-card';
      card.innerHTML = `
        <canvas class="class-preview-canvas" width="240" height="175"></canvas>
        <h2 style="color:${cls.themeColor}">${cls.name}</h2>
        <div class="class-sp-tag" style="color:${cls.spColor}">SP1: ${cls.spName} (${ELEMENT_LABELS[cls.spElement]})</div>
        <div class="class-stats-mini">
          <div>HP: <b>${cls.baseHp}</b></div>
          <div>MP: <b>${cls.baseMp}</b></div>
          <div>ATK: <b>${cls.baseAtk}</b></div>
          <div>DEF: <b>${cls.baseDef}</b></div>
          <div>Crit: <b>${Math.round(cls.critChance * 100)}%</b></div>
          <div>Range: <b>${cls.attackRange}u</b></div>
        </div>
        <button class="btn-primary" type="button" data-pick-class="${id}">Play ${cls.name}</button>
      `;
      const canvas = card.querySelector('canvas') as HTMLCanvasElement;
      this.previewCanvases.push({ classId: id, canvas });

      const btn = card.querySelector('button')!;
      btn.addEventListener('click', () => {
        sfx.unlock();
        sfx.play('uiClick');
        const pickedStyle = this.previewWingStyle === 'default' ? undefined : this.previewWingStyle;
        this.world.startNewRun(id, pickedStyle);
        this.syncScreenVisibility();
      });

      container.appendChild(card);
    }
  }

  private buildSkillSlots(): void {
    this.skillSlotsWrap.innerHTML = '';
    this.skillSlotEls = [];

    for (let i = 0; i < 4; i++) {
      const idx = i as 0 | 1 | 2 | 3;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'skill-slot';
      btn.innerHTML = `
        <span class="slot-key">${i + 1}</span>
        <span class="slot-icon">⚔️</span>
        <span class="slot-mp">0</span>
        <div class="cd-overlay"></div>
        <span class="cd-text"></span>
      `;
      btn.addEventListener('click', () => {
        sfx.unlock();
        this.world.castSkill(idx);
      });
      btn.addEventListener('mouseenter', () => this.showSkillTooltip(idx));
      btn.addEventListener('mouseleave', () => this.skillTooltip.classList.add('hidden'));

      this.skillSlotsWrap.appendChild(btn);
      this.skillSlotEls.push({
        btn,
        icon: btn.querySelector('.slot-icon')!,
        mp: btn.querySelector('.slot-mp')!,
        cdOverlay: btn.querySelector('.cd-overlay')!,
        cdText: btn.querySelector('.cd-text')!,
      });
    }
  }

  private showSkillTooltip(idx: 0 | 1 | 2 | 3): void {
    const skill = this.world.getActiveSkills()[idx];
    if (!skill) return;
    const elColor = ELEMENT_COLORS[skill.element];
    this.skillTooltip.innerHTML = `
      <div style="font-weight:900;color:${skill.isSpSkill ? '#FFD166' : '#FFFFFF'};margin-bottom:3px;">
        [${skill.key}] ${skill.name} ${skill.isSpSkill ? '(SP)' : ''}
      </div>
      <div style="color:#cbd5e1;margin-bottom:5px;">${skill.description}</div>
      <div style="display:flex;gap:10px;font-size:11px;color:#94a3b8;">
        <span>MP: <b style="color:#93c5fd">${skill.mpCost}</b></span>
        <span>CD: <b style="color:#fff">${skill.cooldown}s</b></span>
        <span>Elem: <b style="color:${elColor}">${ELEMENT_LABELS[skill.element]}</b></span>
      </div>
    `;
    this.skillTooltip.classList.remove('hidden');
  }

  private bindEvents(): void {
    const openArtPicker = () => {
      sfx.unlock();
      this.artFileInput.value = '';
      this.artFileInput.click();
    };

    document.getElementById('title-art-btn')!.addEventListener('click', openArtPicker);

    // Title screen SP Wing preview controls
    const syncWingPreviewControls = () => {
      const enabled = this.titleSpToggle.checked;
      this.titleWingTierWrap.classList.toggle('disabled', !enabled);
      this.titleWingStylePills.classList.toggle('disabled', !enabled);
      this.titleWingSlider.disabled = !enabled;
    };
    this.titleSpToggle.addEventListener('change', () => {
      sfx.unlock();
      sfx.play('uiClick');
      syncWingPreviewControls();
    });
    this.titleWingSlider.addEventListener('input', () => {
      this.previewWingLevel = Math.max(1, Math.min(SP_MAX_UPGRADE, Number(this.titleWingSlider.value) || 1));
      this.titleWingLevelBadge.textContent = `+${this.previewWingLevel}`;
    });
    this.titleWingStylePills.querySelectorAll<HTMLButtonElement>('.wing-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        sfx.unlock();
        sfx.play('uiClick');
        const styleVal = (pill.dataset.wingStyle ?? 'default') as WingStyle | 'default';
        this.previewWingStyle = styleVal;
        this.titleWingStylePills.querySelectorAll('.wing-pill').forEach((el) => {
          el.classList.toggle('active', el === pill);
        });
      });
    });
    syncWingPreviewControls();
    document.getElementById('btn-art-pack')!.addEventListener('click', openArtPicker);
    document.getElementById('inv-art-upload')!.addEventListener('click', openArtPicker);
    document.getElementById('inv-art-clear')!.addEventListener('click', () => {
      assetRegistry.clearOverrides();
      this.renderArtKeyList();
      sfx.play('uiClick');
    });

    this.artFileInput.addEventListener('change', async () => {
      if (this.artFileInput.files && this.artFileInput.files.length > 0) {
        const loaded = await assetRegistry.loadFiles(this.artFileInput.files);
        if (loaded.length > 0 && this.world.state.mode === 'playing') {
          this.world.showBanner(`Loaded ${loaded.length} Custom Sprite(s)!`, loaded.slice(0, 4).join(', '), '#4ADE80', 2.4);
        }
      }
    });

    document.getElementById('btn-inventory')!.addEventListener('click', () => this.world.toggleInventory());
    document.getElementById('btn-close-inv')!.addEventListener('click', () => this.world.toggleInventory());
    document.getElementById('btn-mute')!.addEventListener('click', () => {
      sfx.unlock();
      const muted = sfx.toggleMute();
      this.btnMute.textContent = muted ? '🔇' : '🔊';
    });

    this.btnSpOrb.addEventListener('click', () => {
      sfx.unlock();
      this.world.toggleSp();
    });
    document.getElementById('btn-dash')!.addEventListener('click', () => {
      sfx.unlock();
      this.world.dash();
    });
    document.getElementById('btn-potion')!.addEventListener('click', () => {
      sfx.unlock();
      this.world.drinkPotion();
    });

    // Inventory tabs
    this.tabGear.addEventListener('click', () => {
      this.tabGear.classList.add('active');
      this.tabArt.classList.remove('active');
      this.invGearView.classList.remove('hidden');
      this.invArtView.classList.add('hidden');
      sfx.play('uiClick');
    });
    this.tabArt.addEventListener('click', () => {
      this.tabArt.classList.add('active');
      this.tabGear.classList.remove('active');
      this.invArtView.classList.remove('hidden');
      this.invGearView.classList.add('hidden');
      this.renderArtKeyList();
      sfx.play('uiClick');
    });

    // Pause / Victory / Defeat modal actions
    document.getElementById('btn-resume')!.addEventListener('click', () => this.world.togglePause());
    document.getElementById('btn-pause-inv')!.addEventListener('click', () => {
      this.world.state.mode = 'inventory';
      this.syncScreenVisibility();
    });
    document.getElementById('btn-pause-title')!.addEventListener('click', () => this.world.returnToTitle());

    document.getElementById('btn-next-floor')!.addEventListener('click', () => this.world.advanceToNextFloor());
    document.getElementById('btn-collect-loot')!.addEventListener('click', () => this.world.resumeFromVictoryToCollect());
    document.getElementById('btn-victory-title')!.addEventListener('click', () => this.world.returnToTitle());

    document.getElementById('btn-retry-floor')!.addEventListener('click', () => this.world.retryCurrentFloor());
    document.getElementById('btn-defeat-title')!.addEventListener('click', () => this.world.returnToTitle());
  }

  private updateArtCountBadge(): void {
    const keys = assetRegistry.listLoadedKeys();
    this.titleArtCount.textContent =
      keys.length > 0 ? `${keys.length} Custom Sprite(s) Active` : 'Procedural Anime-Chibi Art';
  }

  public syncScreenVisibility(): void {
    const mode = this.world.state.mode;
    this.titleScreen.classList.toggle('hidden', mode !== 'title');
    this.hudRoot.classList.toggle('hidden', mode === 'title');
    this.inventoryModal.classList.toggle('hidden', mode !== 'inventory');
    this.pauseModal.classList.toggle('hidden', mode !== 'paused');
    this.victoryModal.classList.toggle('hidden', mode !== 'victory');
    this.defeatModal.classList.toggle('hidden', mode !== 'defeat');

    if (mode === 'inventory') {
      this.anvilFeedback.textContent = '';
      this.renderInventory();
    } else if (mode === 'victory') {
      const s = this.world.state;
      this.victoryTitle.textContent = `TS Floor ${s.floor} Conquered!`;
      this.victoryStats.textContent = `Level ${s.player.level} • ${s.statsSummary.enemiesKilled} Foes Defeated • ${s.player.gold} Gold`;
    } else if (mode === 'defeat') {
      this.defeatTitle.textContent = `Defeated on TS Floor ${this.world.state.floor}`;
    }
  }

  public update(time: number): void {
    const state = this.world.state;

    if (state.mode !== this.lastMode) {
      this.lastMode = state.mode;
      this.syncScreenVisibility();
    }

    if (state.mode === 'title') {
      const spPreview = this.titleSpToggle.checked;
      const previewStyle = this.previewWingStyle === 'default' ? undefined : this.previewWingStyle;
      for (const item of this.previewCanvases) {
        this.renderer.renderClassPreview(
          item.canvas,
          item.classId,
          spPreview,
          time,
          this.previewWingLevel,
          previewStyle
        );
      }
      return;
    }

    const p = state.player;
    const cls = CLASSES[p.classId];

    // Top-left vitals
    this.hudClassBadge.textContent = p.spActive ? `${cls.spName} (SP)` : cls.name;
    this.hudClassBadge.style.color = p.spActive ? cls.spColor : cls.themeColor;
    this.hudLevel.textContent = `Lv. ${p.level}`;
    this.hudFloorRoom.textContent = `TS Floor ${state.floor} — Room ${state.room.roomIndex}/3`;

    const hpPct = Math.max(0, Math.min(100, (p.hp / p.stats.maxHp) * 100));
    const shieldPct = Math.max(0, Math.min(100, (p.shield / p.stats.maxHp) * 100));
    this.hudHpFill.style.width = `${hpPct}%`;
    this.hudShieldFill.style.width = `${shieldPct}%`;
    this.hudHpText.textContent =
      p.shield > 0
        ? `${Math.ceil(p.hp)} + ${Math.ceil(p.shield)} / ${p.stats.maxHp}`
        : `${Math.ceil(p.hp)} / ${p.stats.maxHp}`;

    const mpPct = Math.max(0, Math.min(100, (p.mp / p.stats.maxMp) * 100));
    this.hudMpFill.style.width = `${mpPct}%`;
    this.hudMpText.textContent = `${Math.floor(p.mp)} / ${p.stats.maxMp}`;

    const spPct = Math.max(0, Math.min(100, p.sp));
    this.hudSpFill.style.width = `${spPct}%`;
    this.hudSpText.textContent = p.spActive
      ? `ACTIVE (${Math.floor(p.sp)})`
      : p.sp >= 25
        ? `${Math.floor(p.sp)} / 100 READY [G]`
        : `${Math.floor(p.sp)} / 100`;

    // NosMate Pet Frame
    const pet = state.pet;
    this.hudPetName.textContent = `${pet.petType === 'fox' ? '🦊' : '🐑'} ${pet.name}`;
    if (pet.ko) {
      this.hudPetStatus.textContent = `KO (${Math.ceil(pet.reviveTimer)}s)`;
      this.hudPetStatus.classList.add('ko');
      this.hudPetHpFill.style.width = '0%';
      this.hudPetHpText.textContent = `Reviving in ${Math.ceil(pet.reviveTimer)}s`;
    } else {
      this.hudPetStatus.textContent = 'Active';
      this.hudPetStatus.classList.remove('ko');
      this.hudPetHpFill.style.width = `${(pet.hp / pet.maxHp) * 100}%`;
      this.hudPetHpText.textContent = `${Math.ceil(pet.hp)} / ${pet.maxHp}`;
    }

    // Boss Bar
    const boss = state.enemies.find((e) => e.isBoss);
    if (boss) {
      this.bossBarWrap.classList.remove('hidden');
      this.bossName.textContent = `${boss.name} — Lv. ${boss.level}`;
      this.bossPhaseTag.textContent = boss.phase === 2 ? 'PHASE 2 • ENRAGED' : 'PHASE 1';
      this.bossHpFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
      this.bossHpText.textContent = `${Math.ceil(boss.hp)} / ${boss.maxHp}`;
    } else {
      this.bossBarWrap.classList.add('hidden');
    }

    // Event Banner
    if (state.banner) {
      this.eventBanner.classList.remove('hidden');
      this.bannerTitle.textContent = state.banner.text;
      this.bannerTitle.style.color = state.banner.color;
      this.bannerSub.textContent = state.banner.subtext ?? '';
    } else {
      this.eventBanner.classList.add('hidden');
    }

    // Top-Right Minimap & Room Tracker
    this.hudRoomName.textContent = state.room.name;
    const remainingCount =
      state.enemies.length +
      state.room.pendingWaves.reduce((sum, w) => sum + w.reduce((s2, g) => s2 + g.count, 0), 0);
    this.hudEnemiesLeft.textContent = state.room.portal.unlocked ? 'Portal Open!' : `${remainingCount} foes`;
    this.hudEnemiesLeft.style.color = state.room.portal.unlocked ? '#2CE8F5' : '#fda4af';

    this.renderer.renderMinimap(this.minimapCanvas, state);
    this.updateRoomNode(this.nodeR1, 1, state.room.roomIndex);
    this.updateRoomNode(this.nodeR2, 2, state.room.roomIndex);
    this.updateRoomNode(this.nodeR3, 3, state.room.roomIndex);
    this.hudGold.textContent = `${p.gold}`;

    // Bottom Action Bar: Fairy & SP Orb
    const fCol = ELEMENT_COLORS[p.stats.fairyElement];
    this.hudFairySlot.style.borderColor = fCol;
    this.hudFairyPct.textContent = `${p.stats.fairyElementPct}%`;
    this.hudFairyPct.style.color = fCol;
    this.hudFairySlot.title = `${p.equipment.fairy.name} (${ELEMENT_LABELS[p.stats.fairyElement]} +${p.stats.fairyElementPct}%)`;

    this.spOrbFill.style.height = `${spPct}%`;
    this.btnSpOrb.classList.toggle('ready', !p.spActive && p.sp >= 25);
    this.btnSpOrb.classList.toggle('active', p.spActive);
    this.spOrbLabel.textContent = p.spActive ? 'ON' : p.sp >= 25 ? 'READY' : `${Math.floor(p.sp)}%`;
    this.spOrbUpgrade.textContent = `+${p.spUpgrade}`;
    this.spOrbUpgrade.classList.toggle('tier-high', p.spUpgrade >= 10 && p.spUpgrade < SP_MAX_UPGRADE);
    this.spOrbUpgrade.classList.toggle('tier-max', p.spUpgrade >= SP_MAX_UPGRADE);

    // Refresh skill icons when SP state or class changes
    const skills = this.world.getActiveSkills();
    if (this.lastSpState !== p.spActive || this.lastClassId !== p.classId) {
      this.lastSpState = p.spActive;
      this.lastClassId = p.classId;
      skills.forEach((sk, i) => {
        const el = this.skillSlotEls[i];
        el.icon.textContent = sk.icon;
        el.mp.textContent = `${sk.mpCost}`;
        el.btn.classList.toggle('sp-mode', sk.isSpSkill);
      });
    }

    // Skill Cooldowns
    skills.forEach((sk, i) => {
      const el = this.skillSlotEls[i];
      const cd = p.skillCooldowns[i];
      el.btn.classList.toggle('no-mp', p.mp < sk.mpCost);
      if (cd > 0) {
        const ratio = Math.min(1, cd / sk.cooldown);
        el.cdOverlay.style.transform = `scaleY(${ratio})`;
        el.cdText.textContent = cd >= 1 ? cd.toFixed(1) : cd.toFixed(1);
      } else {
        el.cdOverlay.style.transform = 'scaleY(0)';
        el.cdText.textContent = '';
      }
    });

    // Dash & Potion Cooldowns
    if (p.dashCooldown > 0) {
      this.dashCdOverlay.style.transform = `scaleY(${Math.min(1, p.dashCooldown / DASH_COOLDOWN)})`;
      this.dashCdText.textContent = p.dashCooldown.toFixed(1);
    } else {
      this.dashCdOverlay.style.transform = 'scaleY(0)';
      this.dashCdText.textContent = '';
    }

    this.potionCount.textContent = `${p.potions}`;
    if (p.potionCooldown > 0) {
      this.potionCdOverlay.style.transform = `scaleY(${Math.min(1, p.potionCooldown / POTION_COOLDOWN)})`;
      this.potionCdText.textContent = p.potionCooldown.toFixed(1);
    } else {
      this.potionCdOverlay.style.transform = 'scaleY(0)';
      this.potionCdText.textContent = '';
    }

    // XP Bar
    const xpPct = Math.min(100, (p.xp / Math.max(1, p.xpToNext)) * 100);
    this.hudXpFill.style.width = `${xpPct}%`;
    this.hudXpText.textContent = `Lv. ${p.level} — ${p.xp} / ${p.xpToNext} XP`;
  }

  private updateRoomNode(el: HTMLElement, idx: number, current: number): void {
    el.classList.toggle('active', idx === current);
    el.classList.toggle('cleared', idx < current);
  }

  // === INVENTORY & UPGRADE ANVIL RENDERING ===
  private renderInventory(): void {
    const p = this.world.state.player;
    this.invGold.textContent = `${p.gold}`;
    this.invBagCount.textContent = `${p.bag.length}`;

    this.invStats.innerHTML = `
      <div>Max HP<b>${p.stats.maxHp}</b></div>
      <div>Max MP<b>${p.stats.maxMp}</b></div>
      <div>Total ATK<b>${p.stats.atk}</b></div>
      <div>Total DEF<b>${p.stats.def}</b></div>
      <div>Crit Chance<b>${Math.round(p.stats.critChance * 100)}%</b></div>
      <div>Fairy Bonus<b style="color:${ELEMENT_COLORS[p.stats.fairyElement]}">${ELEMENT_LABELS[p.stats.fairyElement]} +${p.stats.fairyElementPct}%</b></div>
    `;

    // Specialist Card & Wings (+1 -> +15) Panel
    this.renderSpUpgradePanel();

    // Equipped Slots + Upgrade Anvil
    this.invEquippedList.innerHTML = '';
    const slots: { slot: EquipmentSlot; label: string; icon: string }[] = [
      { slot: 'weapon', label: 'Weapon', icon: '⚔️' },
      { slot: 'armor', label: 'Armor', icon: '🛡️' },
      { slot: 'fairy', label: 'Fairy', icon: '🧚' },
    ];

    for (const s of slots) {
      const item = p.equipment[s.slot];
      const rDef = RARITY_BY_TIER[item.rarity];
      const eff = getEffectiveItemStats(item);
      const step = getUpgradeStep(item.upgradeLevel);

      const statSummary =
        s.slot === 'weapon'
          ? `+${eff.atk} ATK${eff.critChance ? ` • +${Math.round(eff.critChance * 100)}% Crit` : ''}`
          : s.slot === 'armor'
            ? `+${eff.def} DEF • +${eff.hp} HP`
            : `${ELEMENT_LABELS[item.element ?? 'neutral']} +${eff.elementPct}%`;

      const row = document.createElement('div');
      row.className = 'equip-row';
      row.style.borderColor = rDef.color;
      row.innerHTML = `
        <div class="equip-info">
          <div style="font-size:11px;color:#94a3b8">${s.icon} ${s.label} • [${item.rarity}]</div>
          <div class="equip-name" style="color:${rDef.color}">${item.name} ${item.upgradeLevel > 0 ? `+${item.upgradeLevel}` : ''}</div>
          <div>${statSummary}</div>
        </div>
        <button class="upgrade-btn" type="button" ${!step || p.gold < step.goldCost ? 'disabled' : ''}>
          ${step ? `🔨 +${step.toLevel} (${step.goldCost}g • ${Math.round(step.successRate * 100)}%)` : '★ MAX (+7)'}
        </button>
      `;

      const btn = row.querySelector('button')!;
      btn.addEventListener('click', () => {
        const res = this.world.upgradeEquipped(s.slot);
        this.anvilFeedback.textContent = res.message;
        this.anvilFeedback.style.color = res.success ? '#FFD166' : '#FBBF24';
        this.renderInventory();
      });
      this.invEquippedList.appendChild(row);
    }

    // 16-Slot Bag Grid
    this.invBagGrid.innerHTML = '';
    for (let i = 0; i < MAX_BAG_SIZE; i++) {
      const item = p.bag[i];
      const cell = document.createElement('div');
      if (!item) {
        cell.className = 'bag-slot empty';
        cell.textContent = '—';
      } else {
        const rDef = RARITY_BY_TIER[item.rarity];
        cell.className = `bag-slot${this.selectedBagId === item.id ? ' selected' : ''}`;
        cell.style.borderColor = rDef.color;
        const icon = item.slot === 'weapon' ? '⚔️' : item.slot === 'armor' ? '🛡️' : '🧚';
        cell.innerHTML = `
          <div style="font-size:16px">${icon}</div>
          <div style="color:${rDef.color};font-weight:800;font-size:10px;line-height:1.1">[${item.rarity}] ${item.upgradeLevel > 0 ? `+${item.upgradeLevel}` : ''}</div>
        `;
        cell.addEventListener('click', () => {
          this.selectedBagId = item.id;
          sfx.play('uiClick');
          this.renderInventory();
        });
      }
      this.invBagGrid.appendChild(cell);
    }

    // Selected Item Comparison Tooltip
    const selected = p.bag.find((i) => i.id === this.selectedBagId);
    if (!selected) {
      this.invItemDetail.innerHTML =
        '<p class="muted">Select an item from your bag to compare stats, equip, or salvage for Gold.</p>';
    } else {
      this.renderItemDetail(selected);
    }
  }

  private renderSpUpgradePanel(): void {
    const p = this.world.state.player;
    const cls = CLASSES[p.classId];
    const curStep = getSpUpgradeStats(p.spUpgrade);
    const isMax = p.spUpgrade >= SP_MAX_UPGRADE;
    const nextLevel = Math.min(SP_MAX_UPGRADE, p.spUpgrade + 1);
    const canAfford = !isMax && p.gold >= curStep.goldCost;

    const wingButtonsHtml = WING_STYLES.map((w) => {
      const active = p.wingStyle === w.id;
      return `<button class="sp-wing-btn${active ? ' active' : ''}" type="button" data-sp-wing="${w.id}" style="--wing-accent:${w.color}">${w.label}</button>`;
    }).join('');

    this.invSpPanel.innerHTML = `
      <div class="sp-panel-top">
        <div class="sp-panel-info">
          <div class="sp-panel-name" style="color:${cls.spColor}">
            ${cls.spName} <span class="sp-lv-pill">+${p.spUpgrade}</span>
          </div>
          <div class="sp-panel-bonuses">
            SP Active: <b>+${curStep.bonusAtk} ATK</b> • <b>+${curStep.bonusDef} DEF</b> • <b>+${curStep.bonusElementPct}% Elem</b> • <b>+${Math.round(curStep.bonusCrit * 100)}% Crit</b>
          </div>
        </div>
        <button id="btn-upgrade-sp" class="upgrade-btn sp-upgrade-btn" type="button" ${!canAfford ? 'disabled' : ''}>
          ${isMax ? `★ MAX (+${SP_MAX_UPGRADE})` : `✨ +${p.spUpgrade} → +${nextLevel} (${curStep.goldCost}g • ${Math.round(curStep.successRate * 100)}%)`}
        </button>
      </div>
      <div class="sp-wing-row">
        <span class="sp-wing-lbl">Wing Style:</span>
        <div class="sp-wing-btns">${wingButtonsHtml}</div>
      </div>
    `;

    const upgBtn = this.invSpPanel.querySelector<HTMLButtonElement>('#btn-upgrade-sp');
    upgBtn?.addEventListener('click', () => {
      const res = this.world.upgradeSpCard();
      this.anvilFeedback.textContent = res.message;
      this.anvilFeedback.style.color = res.succeeded ? '#FFD166' : res.ok ? '#FBBF24' : '#FCA5A5';
      this.renderInventory();
    });

    this.invSpPanel.querySelectorAll<HTMLButtonElement>('[data-sp-wing]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const style = btn.dataset.spWing as WingStyle;
        this.world.setWingStyle(style);
        this.renderInventory();
      });
    });
  }

  private renderItemDetail(item: EquipmentItem): void {
    const p = this.world.state.player;
    const eq = p.equipment[item.slot];
    const rDef = RARITY_BY_TIER[item.rarity];
    const cur = getEffectiveItemStats(eq);
    const nxt = getEffectiveItemStats(item);
    const salvageGold = getSalvageValue(item);

    const fmtDelta = (d: number, suffix = '') => {
      if (d === 0) return '';
      return d > 0
        ? ` <span class="delta-pos">(+${d}${suffix})</span>`
        : ` <span class="delta-neg">(${d}${suffix})</span>`;
    };

    let statsHtml = '';
    if (item.slot === 'weapon') {
      statsHtml = `ATK: <b>${nxt.atk}</b>${fmtDelta(nxt.atk - cur.atk)}`;
      if (nxt.critChance || cur.critChance) {
        const dc = Math.round((nxt.critChance - cur.critChance) * 100);
        statsHtml += ` • Crit: <b>${Math.round(nxt.critChance * 100)}%</b>${fmtDelta(dc, '%')}`;
      }
    } else if (item.slot === 'armor') {
      statsHtml = `DEF: <b>${nxt.def}</b>${fmtDelta(nxt.def - cur.def)} • HP: <b>${nxt.hp}</b>${fmtDelta(nxt.hp - cur.hp)}`;
    } else {
      statsHtml = `Element: <b style="color:${ELEMENT_COLORS[item.element ?? 'neutral']}">${ELEMENT_LABELS[item.element ?? 'neutral']} +${nxt.elementPct}%</b>${fmtDelta(nxt.elementPct - cur.elementPct, '%')}`;
    }

    this.invItemDetail.innerHTML = `
      <div style="font-weight:900;color:${rDef.color};font-size:15px;">[${item.rarity}] ${item.name} ${item.upgradeLevel > 0 ? `+${item.upgradeLevel}` : ''}</div>
      <div style="margin:4px 0;">${statsHtml}</div>
      <div class="detail-actions">
        <button id="btn-equip-item" class="btn-primary" type="button">Equip</button>
        <button id="btn-salvage-item" class="btn-danger" type="button">Salvage (+${salvageGold} Gold)</button>
      </div>
    `;

    document.getElementById('btn-equip-item')!.addEventListener('click', () => {
      this.world.equipItem(item.id);
      this.selectedBagId = null;
      this.renderInventory();
    });
    document.getElementById('btn-salvage-item')!.addEventListener('click', () => {
      this.world.salvageItem(item.id);
      this.selectedBagId = null;
      this.renderInventory();
    });
  }

  private renderArtKeyList(): void {
    this.artKeyList.innerHTML = '';
    const loadedSet = new Set(assetRegistry.listLoadedKeys());
    const allKeys = Array.from(new Set([...KNOWN_ASSET_KEYS, ...loadedSet])).sort();

    for (const key of allKeys) {
      const hasCustom = loadedSet.has(key);
      const row = document.createElement('div');
      row.className = 'art-key-row';
      row.innerHTML = `
        <span><code>${key}</code></span>
        <span class="${hasCustom ? 'art-status-custom' : 'art-status-proc'}">${hasCustom ? 'Custom PNG' : 'Procedural'}</span>
      `;
      this.artKeyList.appendChild(row);
    }
  }
}
