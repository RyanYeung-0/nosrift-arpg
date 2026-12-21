import type { SpriteMeta } from '../types';
import swordsmanUrl from '../assets/sprites/player_swordsman.png';
import archerUrl from '../assets/sprites/player_archer.png';
import mageUrl from '../assets/sprites/player_mage.png';
import petFoxUrl from '../assets/sprites/pet_fox.png';
import seedleUrl from '../assets/sprites/enemy_seedle.png';
import wildFoxUrl from '../assets/sprites/enemy_wild_fox.png';
import mandraUrl from '../assets/sprites/enemy_mandra.png';
import stoneBoingUrl from '../assets/sprites/enemy_stone_boing.png';
import bossWarlordUrl from '../assets/sprites/boss_dark_kenko_warlord.png';
import spArcherUrl from '../assets/sprites/sp_archer.png';

export interface BuiltinSpriteDef {
  key: string;
  url: string;
  meta: SpriteMeta;
}

export const BUILTIN_SPRITES: BuiltinSpriteDef[] = [
  {
    key: 'player.swordsman',
    url: swordsmanUrl,
    meta: { anchorX: 0.5, anchorY: 0.93, scale: 1.28, facingDefault: 'right' },
  },
  {
    key: 'player.archer',
    url: archerUrl,
    meta: { anchorX: 0.5, anchorY: 0.93, scale: 1.28, facingDefault: 'right' },
  },
  {
    key: 'sp.archer',
    url: spArcherUrl,
    meta: { anchorX: 0.5, anchorY: 0.95, scale: 1.32, facingDefault: 'right' },
  },
  {
    key: 'player.mage',
    url: mageUrl,
    meta: { anchorX: 0.5, anchorY: 0.93, scale: 1.35, facingDefault: 'right' },
  },
  {
    key: 'pet.fox',
    url: petFoxUrl,
    meta: { anchorX: 0.5, anchorY: 0.92, scale: 0.96, facingDefault: 'right' },
  },
  {
    key: 'pet.woolly',
    url: petFoxUrl,
    meta: { anchorX: 0.5, anchorY: 0.92, scale: 0.96, facingDefault: 'right' },
  },
  {
    key: 'enemy.seedle',
    url: seedleUrl,
    meta: { anchorX: 0.5, anchorY: 0.92, scale: 0.9, facingDefault: 'right' },
  },
  {
    key: 'enemy.wild_fox',
    url: wildFoxUrl,
    meta: { anchorX: 0.5, anchorY: 0.92, scale: 1.0, facingDefault: 'right' },
  },
  {
    key: 'enemy.mandra',
    url: mandraUrl,
    meta: { anchorX: 0.5, anchorY: 0.92, scale: 1.06, facingDefault: 'right' },
  },
  {
    key: 'enemy.stone_boing',
    url: stoneBoingUrl,
    meta: { anchorX: 0.5, anchorY: 0.92, scale: 1.12, facingDefault: 'right' },
  },
  {
    key: 'boss.dark_kenko_warlord',
    url: bossWarlordUrl,
    meta: { anchorX: 0.5, anchorY: 0.93, scale: 0.95, facingDefault: 'right' },
  },
];
