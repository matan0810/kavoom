// The player's saved choices: language, players, keys, match options, sound.
// Kept in localStorage inside try/catch, so the game also works without it.

import {
  PALETTE,
  BOT_LEVEL_NAMES,
  DEFAULT_COLORS,
  DEFAULT_KEYS,
  LENGTH_CHOICES,
  DEFAULT_CUSTOM_TARGET,
  ON_OFF,
  choiceOf,
  clampTarget,
  MAX_PLAYERS,
  type KeyPair,
  type OnOff,
} from '../../shared/config.ts';
import type { MatchChoices } from '../../shared/protocol.ts';
import type { Identity } from '../engine/net.ts';
import { LANGS, type Lang } from '../i18n/strings.ts';
import { fieldsOf } from './fields.ts';
import { loadSession } from './session.ts';

const TABS = ['local', 'online'] as const;
const MODES = ['human', 'bot', 'off'] as const;
const PADS = ['auto', 'on', 'off'] as const;
export type Tab = (typeof TABS)[number];
export type PlayerMode = (typeof MODES)[number];

// One of the six rows of the "one device" tab.
export interface PlayerSettings {
  mode: PlayerMode;
  name: string; // empty = show the colour's name
  color: number;
  keys: KeyPair;
}

export interface Settings extends MatchChoices {
  lang: Lang;
  tab: Tab;
  players: PlayerSettings[];
  sound: OnOff;
  volume: number;
  shake: OnOff;
  pads: (typeof PADS)[number];
  online: Identity;
}

const STORE_KEY = 'kavoom.settings.v1';

// A shared link carries the room code in the hash: https://.../#ABCD
const linked = typeof location !== 'undefined' ? /^#([A-Za-z]{4})$/.exec(location.hash) : null;
export const LINKED_ROOM = (linked?.[1] ?? '').toUpperCase();

// Hebrew for anyone whose browser prefers Hebrew or whose clock is set to Israel;
// English for everyone else. A language picked in the menu is remembered.
function detectLang(): Lang {
  const langs = navigator.languages?.length ? navigator.languages : [navigator.language ?? ''];
  if (langs.some((l) => /^(he|iw)\b/i.test(l))) return 'he';
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone === 'Asia/Jerusalem' || zone === 'Asia/Tel_Aviv') return 'he';
  } catch {
    /* no Intl: fall through */
  }
  return 'en';
}

function defaults(): Settings {
  return {
    lang: detectLang(),
    tab: 'local',
    players: DEFAULT_KEYS.map(([left, right], i) => ({
      mode: i === 0 ? 'human' : i < 3 ? 'bot' : 'off',
      name: '',
      color: DEFAULT_COLORS[i] ?? i,
      keys: [left, right],
    })),
    length: 'normal',
    target: DEFAULT_CUSTOM_TARGET, // used when length is 'custom'
    winBy2: 'on',
    botLevel: 'medium',
    powerups: 'on',
    sound: 'on',
    volume: 0.7,
    shake: 'on',
    pads: 'auto',
    online: { name: '', color: 0 },
  };
}

// Every saved value is checked against these closed lists before it is used.
type ChoiceKey =
  'lang' | 'tab' | 'length' | 'winBy2' | 'botLevel' | 'powerups' | 'sound' | 'shake' | 'pads';
const CHOICES: { readonly [K in ChoiceKey]: readonly Settings[K][] } = {
  lang: LANGS,
  tab: TABS,
  length: LENGTH_CHOICES,
  winBy2: ON_OFF,
  botLevel: BOT_LEVEL_NAMES,
  powerups: ON_OFF,
  sound: ON_OFF,
  shake: ON_OFF,
  pads: PADS,
};
const CHOICE_KEYS = [
  'lang',
  'tab',
  'length',
  'winBy2',
  'botLevel',
  'powerups',
  'sound',
  'shake',
  'pads',
] as const satisfies ChoiceKey[];

function readChoice<K extends ChoiceKey>(settings: Settings, key: K, value: unknown): void {
  settings[key] = choiceOf(CHOICES[key], value) ?? settings[key];
}

const validColor = (c: unknown): c is number =>
  typeof c === 'number' && Number.isInteger(c) && c >= 0 && c < PALETTE.length;

const isKeyPair = (keys: unknown): keys is KeyPair =>
  Array.isArray(keys) && keys.length === 2 && keys.every((c) => typeof c === 'string');

function readPlayer(slot: PlayerSettings, value: unknown): void {
  const saved = fieldsOf(value);
  slot.mode = choiceOf(MODES, saved.mode) ?? slot.mode;
  if (typeof saved.name === 'string') slot.name = saved.name.slice(0, 10);
  if (validColor(saved.color)) slot.color = saved.color;
  if (isKeyPair(saved.keys)) slot.keys = saved.keys;
}

export function loadSettings(): Settings {
  const base = defaults();
  try {
    const saved = fieldsOf(JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null'));
    for (const key of CHOICE_KEYS) readChoice(base, key, saved[key]);
    if (typeof saved.volume === 'number') base.volume = Math.min(1, Math.max(0, saved.volume));
    if (typeof saved.target === 'number') base.target = clampTarget(saved.target);
    const players: unknown[] = Array.isArray(saved.players) ? saved.players : [];
    base.players.forEach((slot, i) => readPlayer(slot, players[i]));
    if (new Set(base.players.map((p) => p.color)).size < MAX_PLAYERS)
      base.players.forEach((p, i) => (p.color = DEFAULT_COLORS[i] ?? i));
    const online = fieldsOf(saved.online);
    if (typeof online.name === 'string') base.online.name = online.name.slice(0, 10);
    if (validColor(online.color)) base.online.color = online.color;
  } catch {
    /* storage unavailable: defaults are fine */
  }
  if (LINKED_ROOM || loadSession()) base.tab = 'online'; // going back into a room
  return base;
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}
