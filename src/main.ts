import './style.css';
import { GameWorld } from './game/world';
import { GameRenderer } from './art/renderer';
import { HudController } from './ui/hud';
import { assetRegistry } from './art/assetRegistry';
import { sfx } from './audio/sfx';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

const world = new GameWorld('swordsman');
const renderer = new GameRenderer();
const hud = new HudController(world, renderer);

// Silently load optional static /assets/manifest.json if present
assetRegistry.loadManifest('./assets/manifest.json');

let viewWidth = window.innerWidth;
let viewHeight = window.innerHeight;

function resizeCanvas(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewWidth = window.innerWidth;
  viewHeight = window.innerHeight;
  canvas.width = Math.floor(viewWidth * dpr);
  canvas.height = Math.floor(viewHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

resizeCanvas();
window.addEventListener('resize', resizeCanvas);

// === MOUSE & HYBRID CONTROLS ===
let lastMouseScreenX = viewWidth * 0.5;
let lastMouseScreenY = viewHeight * 0.5;

function updateMouseWorldPos(): void {
  const wpos = renderer.screenToWorld(lastMouseScreenX, lastMouseScreenY, viewWidth, viewHeight, world.state);
  world.setMouseWorld(wpos.x, wpos.y);
}

canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  lastMouseScreenX = e.clientX - rect.left;
  lastMouseScreenY = e.clientY - rect.top;
  updateMouseWorldPos();
});

canvas.addEventListener('mousedown', (e) => {
  sfx.unlock();
  const rect = canvas.getBoundingClientRect();
  lastMouseScreenX = e.clientX - rect.left;
  lastMouseScreenY = e.clientY - rect.top;
  const wpos = renderer.screenToWorld(lastMouseScreenX, lastMouseScreenY, viewWidth, viewHeight, world.state);

  if (e.button === 0) {
    world.lmbHeld = true;
    world.handleLeftClick(wpos.x, wpos.y);
  } else if (e.button === 2) {
    world.handleRightClick(wpos.x, wpos.y);
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) {
    world.lmbHeld = false;
  }
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// === KEYBOARD CONTROLS ===
window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();

  if (key === 'tab' || key === 'i') {
    e.preventDefault();
    if (world.state.mode === 'playing' || world.state.mode === 'inventory') {
      world.toggleInventory();
    }
    return;
  }

  if (key === 'escape') {
    e.preventDefault();
    if (world.state.mode === 'playing' || world.state.mode === 'inventory' || world.state.mode === 'paused') {
      world.togglePause();
    }
    return;
  }

  if (world.state.mode !== 'playing') return;
  sfx.unlock();

  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
    if (key.startsWith('arrow')) e.preventDefault();
    world.keys.add(key);
    return;
  }

  if (e.repeat) return;

  if (key === '1') world.castSkill(0);
  else if (key === '2') world.castSkill(1);
  else if (key === '3') world.castSkill(2);
  else if (key === '4') world.castSkill(3);
  else if (key === ' ' || e.code === 'Space') {
    e.preventDefault();
    world.dash();
  } else if (key === 'g') {
    world.toggleSp();
  } else if (key === 'f') {
    world.drinkPotion();
  }
});

window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  world.keys.delete(key);
});

window.addEventListener('blur', () => {
  world.keys.clear();
  world.lmbHeld = false;
});

// === DRAG-AND-DROP CUSTOM ART PACK SUPPORT ===
window.addEventListener('dragover', (e) => {
  e.preventDefault();
});

window.addEventListener('drop', async (e) => {
  e.preventDefault();
  if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
    const loaded = await assetRegistry.loadFiles(e.dataTransfer.files);
    if (loaded.length > 0 && world.state.mode === 'playing') {
      world.showBanner(`Loaded ${loaded.length} Custom Sprite(s)!`, loaded.slice(0, 4).join(', '), '#4ADE80', 2.4);
    }
  }
});

// === MAIN 60FPS LOOP ===
let lastTimestamp = performance.now();

function frame(now: number): void {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;

  if (world.state.mode === 'playing') {
    updateMouseWorldPos();
  }

  world.update(dt);
  renderer.render(ctx, viewWidth, viewHeight, world.state);
  hud.update(now / 1000);

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
