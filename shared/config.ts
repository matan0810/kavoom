// Shared constants. Everything here is plain data so the simulation can run in Node.

export interface Size {
  w: number;
  h: number;
}

export const ARENA: Size = { w: 1120, h: 720 };
export const SIM_HZ = 120;
export const DT = 1 / SIM_HZ;

export const BASE = {
  speed: 105,
  turn: 2.85,
  radius: 3,
  gapMin: 170,
  gapMax: 520,
  gapLen: 24,
};

export interface PaletteColor {
  hex: string;
  he: string;
  en: string;
}

// Twelve line colours to choose from. Players hold an index into this list.
export const PALETTE: readonly [PaletteColor, ...PaletteColor[]] = [
  { hex: '#ff5a6e', he: 'אדום', en: 'Red' },
  { hex: '#ff9f43', he: 'כתום', en: 'Orange' },
  { hex: '#ffd23f', he: 'צהוב', en: 'Yellow' },
  { hex: '#b8e62e', he: 'ליים', en: 'Lime' },
  { hex: '#3ddc97', he: 'ירוק', en: 'Green' },
  { hex: '#4cc9f0', he: 'תכלת', en: 'Sky' },
  { hex: '#5b8cff', he: 'כחול', en: 'Blue' },
  { hex: '#b28dff', he: 'סגול', en: 'Violet' },
  { hex: '#ff8ad1', he: 'ורוד', en: 'Pink' },
  { hex: '#f3f1e7', he: 'לבן', en: 'White' },
  { hex: '#c9a27a', he: 'חול', en: 'Sand' },
  { hex: '#9aa3c7', he: 'אפור', en: 'Grey' },
];
export const DEFAULT_COLORS = [0, 2, 4, 5, 7, 8];
// The colour at an index, or the first one for an index that is not on the list.
export const paletteColor = (index: number): PaletteColor => PALETTE[index] ?? PALETTE[0];
export const PLAYER_COLORS = DEFAULT_COLORS.map((i) => paletteColor(i).hex);

export const FX_KEYS = ['fast', 'slow', 'thin', 'thick', 'ghost', 'reverse'] as const;
export type Fx = (typeof FX_KEYS)[number];
// Seconds left of each timed effect.
export type FxTimes = Record<Fx, number>;

// What each match setting can be, in one place: the menu, the room and the wire format use
// these lists.
export const ON_OFF = ['on', 'off'] as const;
export type OnOff = (typeof ON_OFF)[number];
export const LEAVERS = ['bot', 'out'] as const;
export type Leavers = (typeof LEAVERS)[number];

export const MAX_PLAYERS = 6;

// The two keys one player steers with: left, right.
export type KeyPair = [left: string, right: string];

export const DEFAULT_KEYS: readonly KeyPair[] = [
  ['ArrowLeft', 'ArrowRight'],
  ['KeyA', 'KeyD'],
  ['KeyJ', 'KeyL'],
  ['KeyV', 'KeyN'],
  ['Digit1', 'KeyQ'],
  ['Digit9', 'Digit0'],
];

export const POWERUP_RADIUS = 15;
export const POWERUP_LIFE = 14;
export const POWERUP_MAX = 4;

// The value as one of the choices, or undefined when it is not on the list.
export const choiceOf = <T>(choices: readonly T[], value: unknown): T | undefined =>
  choices.find((c) => c === value);

// target: who is affected. fx: which timed effect is set on them.
interface PowerupBase {
  dur: number;
  weight: number;
}
interface LinePowerup extends PowerupBase {
  id: 'fast' | 'slow' | 'thin' | 'ghost' | 'fastOthers' | 'thickOthers' | 'reverseOthers';
  target: 'self' | 'others';
  fx: Fx;
}
interface ArenaPowerup extends PowerupBase {
  id: 'clear' | 'wrap';
  target: 'all';
  fx: null;
}
export type Powerup = LinePowerup | ArenaPowerup;

export const POWERUPS: readonly [Powerup, ...Powerup[]] = [
  { id: 'fast', target: 'self', fx: 'fast', dur: 5, weight: 3 },
  { id: 'slow', target: 'self', fx: 'slow', dur: 6, weight: 3 },
  { id: 'thin', target: 'self', fx: 'thin', dur: 8, weight: 3 },
  { id: 'ghost', target: 'self', fx: 'ghost', dur: 3.5, weight: 2 },
  { id: 'fastOthers', target: 'others', fx: 'fast', dur: 4, weight: 3 },
  { id: 'thickOthers', target: 'others', fx: 'thick', dur: 7, weight: 3 },
  { id: 'reverseOthers', target: 'others', fx: 'reverse', dur: 5, weight: 2 },
  { id: 'clear', target: 'all', fx: null, dur: 0, weight: 2 },
  { id: 'wrap', target: 'all', fx: null, dur: 8, weight: 2 },
];

export const FX_MULT = { fast: 1.6, slow: 0.6, thin: 0.5, thick: 2 };

export const TARGET_COLORS: Record<Powerup['target'], string> = {
  self: '#3ddc97',
  others: '#ff5a6e',
  all: '#4cc9f0',
};

export interface BotConfig {
  look: number;
  every: number;
  mistake: number;
  seek: boolean;
  heads: boolean;
  adapt: number;
}
export const BOT_LEVEL_NAMES = ['easy', 'medium', 'hard'] as const;
export type BotLevel = (typeof BOT_LEVEL_NAMES)[number];

export const BOT_LEVELS: Record<BotLevel, BotConfig> = {
  easy: { look: 70, every: 14, mistake: 0.08, seek: false, heads: false, adapt: 99 },
  medium: { look: 120, every: 8, mistake: 0, seek: true, heads: false, adapt: 1.5 },
  hard: { look: 190, every: 4, mistake: 0, seek: true, heads: true, adapt: 0.4 },
};

// Points to win, per rival: a match of N players is played to LENGTHS[length] x (N - 1).
// Every knockout pays a point to everyone still alive, so with more players there are
// more points in every round, and a match lasts about the same number of rounds
// whatever the number of players. 'custom' is a target the players type themselves.
export const LENGTHS = { short: 5, normal: 10, long: 15 };
export const FIXED_LENGTHS = [
  'short',
  'normal',
  'long',
] as const satisfies (keyof typeof LENGTHS)[];
export const LENGTH_CHOICES = [...FIXED_LENGTHS, 'custom'] as const;
export type Length = (typeof LENGTH_CHOICES)[number];
export const TARGET_LIMITS = { min: 1, max: 300 };
export const DEFAULT_CUSTOM_TARGET = 20;

// Any value as a usable custom target: a whole number within the limits.
export function clampTarget(value: unknown): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return DEFAULT_CUSTOM_TARGET;
  return Math.min(TARGET_LIMITS.max, Math.max(TARGET_LIMITS.min, n));
}

// The points a match is played to.
export function matchTarget(length: Length, players: number, customTarget?: number): number {
  if (length === 'custom') return clampTarget(customTarget);
  return (LENGTHS[length] ?? LENGTHS.normal) * Math.max(1, players - 1);
}

// The lead a winner needs at the target: 2 with "win by 2", otherwise 1 (simply ahead).
export const leadFor = (winBy2: OnOff): number => (winBy2 === 'off' ? 1 : 2);

// Small seedable PRNG (mulberry32).
export type Rng = () => number;

export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
