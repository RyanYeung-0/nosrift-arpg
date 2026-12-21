import type { AssetKey, SpriteEntry, SpriteMeta } from '../types';
import { BUILTIN_SPRITES } from './builtinSprites';

/**
 * Canonical asset keys & alias map so both GDD enemy IDs and ART_SPEC names resolve cleanly.
 */
export const KNOWN_ASSET_KEYS: AssetKey[] = [
  'player.swordsman',
  'player.archer',
  'player.mage',
  'sp.swordsman',
  'sp.archer',
  'sp.mage',
  'wings.flame',
  'wings.frost',
  'wings.phoenix',
  'wings.holy',
  'pet.woolly',
  'pet.fox',
  'enemy.seedle',
  'enemy.wild_fox',
  'enemy.mandra',
  'enemy.stone_boing',
  'boss.dark_kenko_warlord',
  'tile.grass',
  'tile.cobble',
  'tile.ts_floor',
  'tile.wall',
  'prop.tree',
  'prop.fence',
  'prop.flower',
  'prop.pillar',
  'portal.timespace',
];

const KEY_ALIASES: Record<string, AssetKey> = {
  // Shorthand player names
  swordsman: 'player.swordsman',
  archer: 'player.archer',
  mage: 'player.mage',
  // ART_SPEC <-> GDD enemy ID aliases
  'enemy.dander': 'enemy.seedle',
  dander: 'enemy.seedle',
  seedle: 'enemy.seedle',
  'enemy.pii': 'enemy.wild_fox',
  pii: 'enemy.wild_fox',
  wild_fox: 'enemy.wild_fox',
  'enemy.mandragora': 'enemy.mandra',
  mandragora: 'enemy.mandra',
  mandra: 'enemy.mandra',
  'enemy.kenko': 'enemy.stone_boing',
  kenko: 'enemy.stone_boing',
  stone_boing: 'enemy.stone_boing',
  'boss.ts_lord': 'boss.dark_kenko_warlord',
  'enemy.dark_kenko_warlord': 'boss.dark_kenko_warlord',
  dark_kenko_warlord: 'boss.dark_kenko_warlord',
  ts_lord: 'boss.dark_kenko_warlord',
  // Pet shorthands
  woolly: 'pet.woolly',
  fox: 'pet.fox',
  // Portal shorthand
  portal: 'portal.timespace',
};

export function normalizeAssetKey(raw: string): AssetKey {
  let key = raw.trim().toLowerCase();
  // Strip path prefix if nested in sprites/tiles/etc.
  const parts = key.split(/[/\\]/);
  const filename = parts[parts.length - 1];
  key = filename.replace(/\.(png|webp|jpg|jpeg|gif|svg)$/i, '');

  // Check direct alias first
  if (KEY_ALIASES[key]) return KEY_ALIASES[key];

  // Convert first underscore to dot for category prefixes
  const prefixes = ['player_', 'sp_', 'wings_', 'pet_', 'enemy_', 'boss_', 'tile_', 'prop_', 'portal_', 'icon_'];
  for (const p of prefixes) {
    if (key.startsWith(p)) {
      const cat = p.slice(0, -1);
      const rest = key.slice(p.length);
      const dotted = `${cat}.${rest}`;
      return KEY_ALIASES[dotted] ?? dotted;
    }
  }

  return KEY_ALIASES[key] ?? key;
}

interface ManifestJson {
  version?: number;
  basePath?: string;
  sprites?: Record<string, SpriteMeta & { src: string }>;
}

export class AssetRegistry {
  private overrides = new Map<string, SpriteEntry>();
  private manifestEntries = new Map<string, SpriteEntry>();
  private builtinEntries = new Map<string, SpriteEntry>();
  private listeners = new Set<() => void>();

  constructor() {
    if (typeof window !== 'undefined' && typeof Image !== 'undefined') {
      void this.loadBuiltins();
    }
  }

  async loadBuiltins(): Promise<void> {
    if (typeof Image === 'undefined') return;
    await Promise.all(
      BUILTIN_SPRITES.map(async (def) => {
        try {
          const img = await this.loadImageUrl(def.url);
          const key = normalizeAssetKey(def.key);
          this.builtinEntries.set(key, {
            image: img,
            meta: {
              anchorX: 0.5,
              anchorY: 0.92,
              scale: 1,
              facingDefault: 'right',
              fps: 10,
              ...def.meta,
            },
            source: 'manifest',
          });
        } catch {
          // Fallback to procedural renderer
        }
      })
    );
    this.emitChange();
  }

  onChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emitChange(): void {
    this.listeners.forEach((cb) => cb());
  }

  /**
   * Attempts to load /assets/manifest.json silently.
   * Fails gracefully when missing or when running from file:// / single-file bundle.
   */
  async loadManifest(url = './assets/manifest.json'): Promise<void> {
    if (typeof window === 'undefined' || window.location.protocol === 'file:') {
      return;
    }
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('json')) return;
      const manifest = (await res.json()) as ManifestJson;
      if (!manifest?.sprites) return;

      const basePath = manifest.basePath ?? './assets/';
      const entries = Object.entries(manifest.sprites);
      await Promise.all(
        entries.map(async ([rawKey, meta]) => {
          if (!meta?.src) return;
          const key = normalizeAssetKey(rawKey);
          const fullSrc = meta.src.startsWith('http') || meta.src.startsWith('/') || meta.src.startsWith('./')
            ? meta.src
            : `${basePath}${meta.src}`;
          try {
            const img = await this.loadImageUrl(fullSrc);
            this.manifestEntries.set(key, {
              image: img,
              meta: {
                anchorX: 0.5,
                anchorY: 0.88,
                scale: 1,
                facingDefault: 'right',
                fps: 10,
                ...meta,
              },
              source: 'manifest',
            });
          } catch {
            // Silent fallback to procedural renderer
          }
        })
      );
      this.emitChange();
    } catch {
      // Manifest not present — stay silent and use procedural fallback
    }
  }

  async loadFiles(files: FileList | File[]): Promise<string[]> {
    const loaded: string[] = [];
    const list = Array.from(files);
    for (const file of list) {
      if (!file.type.startsWith('image/') && !/\.(png|webp|jpg|jpeg|gif)$/i.test(file.name)) {
        continue;
      }
      const key = await this.registerFile(file.name, file);
      if (key) loaded.push(key);
    }
    if (loaded.length > 0) this.emitChange();
    return loaded;
  }

  async registerFile(filename: string, file: File | Blob): Promise<string | null> {
    const key = normalizeAssetKey(filename);
    try {
      const url = URL.createObjectURL(file);
      const img = await this.loadImageUrl(url);
      URL.revokeObjectURL(url);
      this.registerImage(key, img, {
        anchorX: 0.5,
        anchorY: 0.88,
        scale: 1,
        facingDefault: 'right',
        fps: 10,
      });
      return key;
    } catch {
      return null;
    }
  }

  registerImage(key: string, image: HTMLImageElement | ImageBitmap, meta: SpriteMeta = {}): void {
    const normalized = normalizeAssetKey(key);
    this.overrides.set(normalized, {
      image,
      meta: {
        anchorX: 0.5,
        anchorY: 0.88,
        scale: 1,
        facingDefault: 'right',
        fps: 10,
        ...meta,
      },
      source: 'override',
    });
    this.emitChange();
  }

  has(key: string): boolean {
    const normalized = normalizeAssetKey(key);
    return (
      this.overrides.has(normalized) ||
      this.manifestEntries.has(normalized) ||
      this.builtinEntries.has(normalized)
    );
  }

  get(key: string): SpriteEntry | null {
    const normalized = normalizeAssetKey(key);
    return (
      this.overrides.get(normalized) ??
      this.manifestEntries.get(normalized) ??
      this.builtinEntries.get(normalized) ??
      null
    );
  }

  getSprite(key: string): SpriteEntry | null {
    return this.get(key);
  }

  clearOverride(key: string): void {
    const normalized = normalizeAssetKey(key);
    if (this.overrides.delete(normalized)) {
      this.emitChange();
    }
  }

  clearOverrides(): void {
    if (this.overrides.size > 0) {
      this.overrides.clear();
      this.emitChange();
    }
  }

  listLoadedKeys(): string[] {
    const keys = new Set<string>([
      ...this.builtinEntries.keys(),
      ...this.manifestEntries.keys(),
      ...this.overrides.keys(),
    ]);
    return Array.from(keys).sort();
  }

  private loadImageUrl(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = (e) => reject(e);
      img.src = url;
    });
  }
}

export const assetRegistry = new AssetRegistry();
