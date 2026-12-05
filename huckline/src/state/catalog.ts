// Every unlockable item. Level unlocks are implicit; season / challenge rewards are explicit unlocks.
import type { SkiStats } from '../game/physics/skier';
import type { Outfit } from '../game/render/skierModel';

export type Slot = 'skis' | 'topsheet' | 'jacket' | 'pants' | 'helmet' | 'goggles' | 'gloves';

export interface Item {
  id: string;
  slot: Slot;
  name: string;
  /** level needed (0 = available from the start) */
  level: number;
  /** only obtainable through the season pass / challenges */
  exclusive?: 'season' | 'challenge';
  color?: string;
  accent?: string;
  pattern?: string;
  stats?: SkiStats;
  blurb?: string;
}

const S = (speed: number, spin: number, flip: number, rail: number, landing: number, pop: number): SkiStats => ({ speed, spin, flip, rail, landing, pop });

export const ITEMS: Item[] = [
  // ---- skis: base colour + stats. The topsheet graphic is chosen separately.
  { id: 'ski_twin', slot: 'skis', name: 'Park Twin 172', level: 0, color: '#1d2433', accent: '#3fd0ff', stats: S(1, 1, 1, 1, 1, 1), blurb: 'Balanced all-rounder. Does everything well.' },
  { id: 'ski_spinner', slot: 'skis', name: 'Whirl 164', level: 3, color: '#f2f2f2', accent: '#ff4f9a', stats: S(0.98, 1.08, 1, 1.04, 0.98, 0.98), blurb: 'Short and light: faster spins, a bit twitchy at speed.' },
  { id: 'ski_charger', slot: 'skis', name: 'Freight 184', level: 5, color: '#2b2b2b', accent: '#ffcc00', stats: S(1.06, 0.94, 0.97, 0.96, 1.06, 1.02), blurb: 'Stiff and stable. Holds speed and stomps landings.' },
  { id: 'ski_rail', slot: 'skis', name: 'Grindstone 168', level: 7, color: '#3a2f6b', accent: '#9bff5a', stats: S(0.97, 1.03, 1, 1.25, 1, 0.97), blurb: 'Detuned edges and a soft flex: locks onto rails.' },
  { id: 'ski_air', slot: 'skis', name: 'Updraft 176', level: 10, color: '#0f5c73', accent: '#ffffff', stats: S(1.01, 1, 1.07, 0.98, 0.97, 1.07), blurb: 'Poppy tails for more height and faster flips.' },
  { id: 'ski_butter', slot: 'skis', name: 'Soft Serve 160', level: 13, color: '#ffd6e5', accent: '#6b4cff', stats: S(0.95, 1.06, 1.02, 1.12, 1.02, 0.98), blurb: 'Noodly butter machine. Slow but playful.' },
  { id: 'ski_big', slot: 'skis', name: 'Summit 190', level: 16, color: '#7a1020', accent: '#f0f0f0', stats: S(1.1, 0.9, 0.95, 0.92, 1.1, 1.04), blurb: 'Big-mountain charger. Fastest ski on the hill.' },
  { id: 'ski_pro', slot: 'skis', name: 'Firstline Pro', level: 0, exclusive: 'season', color: '#0b0f18', accent: '#ff7a1a', stats: S(1.04, 1.04, 1.04, 1.04, 1.04, 1.04), blurb: 'Season exclusive. Everything, slightly better.' },

  // ---- topsheet graphics
  { id: 'top_stripes', slot: 'topsheet', name: 'Racing Stripes', level: 0, pattern: 'stripes' },
  { id: 'top_split', slot: 'topsheet', name: 'Split', level: 2, pattern: 'split' },
  { id: 'top_dots', slot: 'topsheet', name: 'Polka', level: 4, pattern: 'dots' },
  { id: 'top_chevron', slot: 'topsheet', name: 'Chevron', level: 8, pattern: 'chevron' },
  { id: 'top_flame', slot: 'topsheet', name: 'Hot Rod', level: 0, exclusive: 'season', pattern: 'flame' },
  { id: 'top_plain', slot: 'topsheet', name: 'Blank', level: 0, pattern: 'default' },

  // ---- jackets (colour + accent)
  { id: 'jk_coral', slot: 'jacket', name: 'Coral', level: 0, color: '#ff4f5e', accent: '#ffffff' },
  { id: 'jk_navy', slot: 'jacket', name: 'Midnight', level: 0, color: '#22305a', accent: '#ffcc33' },
  { id: 'jk_mint', slot: 'jacket', name: 'Mint', level: 2, color: '#59e3b5', accent: '#1d2433' },
  { id: 'jk_mustard', slot: 'jacket', name: 'Mustard', level: 4, color: '#e8b923', accent: '#2a2a2a' },
  { id: 'jk_violet', slot: 'jacket', name: 'Ultraviolet', level: 6, color: '#7a4dff', accent: '#ff9ad5' },
  { id: 'jk_forest', slot: 'jacket', name: 'Pine', level: 9, color: '#2f5d3a', accent: '#f2e9d8' },
  { id: 'jk_white', slot: 'jacket', name: 'Whiteout', level: 12, color: '#f4f6fa', accent: '#ff4f5e' },
  { id: 'jk_black', slot: 'jacket', name: 'Stealth', level: 15, color: '#16181d', accent: '#3a3f4a' },
  { id: 'jk_orange', slot: 'jacket', name: 'Blaze', level: 18, color: '#ff7a1a', accent: '#16181d' },
  { id: 'jk_aurora', slot: 'jacket', name: 'Aurora', level: 0, exclusive: 'season', color: '#14b8c4', accent: '#c3ff4f' },
  { id: 'jk_gold', slot: 'jacket', name: 'Podium Gold', level: 0, exclusive: 'challenge', color: '#d4a72c', accent: '#fff6d8' },

  // ---- pants
  { id: 'pt_navy', slot: 'pants', name: 'Navy', level: 0, color: '#24314a' },
  { id: 'pt_black', slot: 'pants', name: 'Black', level: 0, color: '#1a1c22' },
  { id: 'pt_sand', slot: 'pants', name: 'Sand', level: 3, color: '#c9b48a' },
  { id: 'pt_olive', slot: 'pants', name: 'Olive', level: 5, color: '#5a6338' },
  { id: 'pt_white', slot: 'pants', name: 'White', level: 8, color: '#e9edf3' },
  { id: 'pt_red', slot: 'pants', name: 'Signal Red', level: 11, color: '#c4262e' },
  { id: 'pt_lilac', slot: 'pants', name: 'Lilac', level: 14, color: '#b9a3ff' },
  { id: 'pt_camo', slot: 'pants', name: 'Snow Camo', level: 0, exclusive: 'season', color: '#8f9aa8' },

  // ---- helmets
  { id: 'hm_white', slot: 'helmet', name: 'Arctic', level: 0, color: '#f5f7fa' },
  { id: 'hm_black', slot: 'helmet', name: 'Matte Black', level: 0, color: '#1b1d22' },
  { id: 'hm_red', slot: 'helmet', name: 'Cherry', level: 2, color: '#d7263d' },
  { id: 'hm_blue', slot: 'helmet', name: 'Glacier', level: 5, color: '#4aa8ff' },
  { id: 'hm_yellow', slot: 'helmet', name: 'Hi-Vis', level: 9, color: '#f7e733' },
  { id: 'hm_chrome', slot: 'helmet', name: 'Chrome', level: 0, exclusive: 'season', color: '#c0c8d4' },

  // ---- goggles
  { id: 'gg_amber', slot: 'goggles', name: 'Amber', level: 0, color: '#ffb347' },
  { id: 'gg_ice', slot: 'goggles', name: 'Ice Blue', level: 0, color: '#6fd6ff' },
  { id: 'gg_rose', slot: 'goggles', name: 'Rose', level: 3, color: '#ff6fa8' },
  { id: 'gg_green', slot: 'goggles', name: 'Toxic', level: 6, color: '#7dff6f' },
  { id: 'gg_smoke', slot: 'goggles', name: 'Smoke', level: 10, color: '#3b3f4a' },
  { id: 'gg_rainbow', slot: 'goggles', name: 'Oil Slick', level: 0, exclusive: 'season', color: '#a05cff' },

  // ---- gloves
  { id: 'gl_black', slot: 'gloves', name: 'Black', level: 0, color: '#1b1f27' },
  { id: 'gl_tan', slot: 'gloves', name: 'Leather', level: 4, color: '#a0703c' },
  { id: 'gl_white', slot: 'gloves', name: 'White', level: 7, color: '#eef1f6' },
  { id: 'gl_orange', slot: 'gloves', name: 'Orange', level: 12, color: '#ff8a2a' },
];

export const ITEM_BY_ID = new Map(ITEMS.map((i) => [i.id, i]));

export const SLOT_LABELS: Record<Slot, string> = {
  skis: 'Skis',
  topsheet: 'Graphic',
  jacket: 'Jacket',
  pants: 'Pants',
  helmet: 'Helmet',
  goggles: 'Goggles',
  gloves: 'Gloves',
};

export type Loadout = Record<Slot, string>;

export const DEFAULT_LOADOUT: Loadout = {
  skis: 'ski_twin',
  topsheet: 'top_stripes',
  jacket: 'jk_coral',
  pants: 'pt_navy',
  helmet: 'hm_white',
  goggles: 'gg_amber',
  gloves: 'gl_black',
};

export function isUnlocked(item: Item, level: number, explicit: readonly string[]): boolean {
  if (item.exclusive) return explicit.includes(item.id);
  return level >= item.level || explicit.includes(item.id);
}

/** Resolve a loadout to the outfit used by the 3D model and the stats used by physics. */
export function resolveLoadout(l: Loadout): { outfit: Outfit; stats: SkiStats; skiName: string } {
  const get = (slot: Slot) => ITEM_BY_ID.get(l[slot]) ?? ITEM_BY_ID.get(DEFAULT_LOADOUT[slot])!;
  const ski = get('skis');
  const jacket = get('jacket');
  return {
    outfit: {
      jacket: jacket.color!,
      jacketAccent: jacket.accent!,
      pants: get('pants').color!,
      helmet: get('helmet').color!,
      goggles: get('goggles').color!,
      gloves: get('gloves').color!,
      skiBase: ski.color!,
      skiAccent: ski.accent!,
      skiPattern: get('topsheet').pattern!,
      poles: '#c9d2df',
    },
    stats: { ...ski.stats! },
    skiName: ski.name,
  };
}

export const TAG_COLORS = ['#ff4f5e', '#3fd0ff', '#ffcc33', '#59e3b5', '#b28cff', '#ff8a2a', '#ff6fa8', '#f4f6fa'];
