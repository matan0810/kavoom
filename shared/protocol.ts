// The online wire format for a running round, in one place.
//
// The server sends 60 snapshots a second to every player, so the messages are
// short arrays rather than objects with names. This file is the only one that
// knows which position means what: the server calls the encode functions, the
// browser calls the decode functions, and tests/protocol.test.ts checks that
// one undoes the other.
//
//   snapshot  { t: 's', ph, cd, p, it, wr, g, e, pts }
//     ph   'c' during the countdown, 'p' while playing
//     cd   seconds left in the countdown
//     p    one entry per player:   [x, y, angle, alive, radius, effects | 0]
//     it   one entry per power-up: [index in POWERUPS, x, y, seconds left]
//     wr   seconds of "open walls" left
//     g    new trail segments:     [player, x0, y0, x1, y1, radius]
//     e    events since the last snapshot: ['d', player, x, y]  knockout
//                                          ['k', player, x, y, index in POWERUPS]  pickup
//                                          ['c']  all trails cleared
//     pts  points earned so far this round, per player
//     i    how each player steers: [held, number of their last key press the server has,
//          then a step and a direction for each press waiting for its step]
//     n    simulation steps so far this round: the server's clock (120 steps a second)

import {
  BOT_LEVEL_NAMES,
  FX_KEYS,
  LEAVERS,
  LENGTH_CHOICES,
  MAX_PLAYERS,
  ON_OFF,
  PALETTE,
  POWERUPS,
  TARGET_LIMITS,
  type BotLevel,
  type FxTimes,
  type Leavers,
  type Length,
  type OnOff,
  type Powerup,
} from './config.ts';
import type { Head } from './sim/motion.ts';
import type { Item, Line, Round } from './sim/round.ts';

// ---------- the messages ----------

// The match settings a room shares with the "one device" tab.
export interface MatchChoices {
  length: Length;
  target: number; // used when length is 'custom'
  winBy2: OnOff;
  powerups: OnOff;
  botLevel: BotLevel;
}

export interface RoomSettings extends MatchChoices {
  locked: OnOff; // a locked room takes no new players
  leavers: Leavers; // a player who leaves a match: a bot plays on, or the line leaves
}

export interface RoomMember {
  id: number;
  name: string;
  color: number;
  bot: boolean;
  on: boolean;
}

export type WireSegment = [
  player: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
];
export type WireEvent =
  | [kind: 'd', player: number, x: number, y: number]
  | [kind: 'k', player: number, x: number, y: number, powerup: number]
  | [kind: 'c'];
type WirePlayer = [
  x: number,
  y: number,
  angle: number,
  alive: number,
  radius: number,
  effects: number[] | 0,
];
type WireItem = [powerup: number, x: number, y: number, life: number];

export interface JoinedMessage {
  t: 'joined';
  code: string;
  you: number;
  token: string;
}
export interface RoomMessage {
  t: 'room';
  code: string;
  host: number;
  state: 'lobby' | 'match';
  public: boolean;
  startsIn: number;
  settings: RoomSettings;
  members: RoomMember[];
}
export interface RoundMessage {
  t: 'round';
  order: number[];
  names: string[];
  colors: number[];
  scores: number[];
  target: number;
  lead?: number; // missing from a server from before this setting
  roundNo: number;
  gone?: number[];
  segs: WireSegment[];
}
export interface SnapshotMessage {
  t: 's';
  ph: 'c' | 'p';
  cd: number;
  p: WirePlayer[];
  it: WireItem[];
  wr: number;
  g: WireSegment[];
  e: WireEvent[];
  pts: number[];
  i?: number[][];
  n?: number;
}
export interface RoundEndMessage {
  t: 'roundEnd';
  winner: number;
  scores: number[];
  champion: number;
  rounds: number;
}
export interface GoneMessage {
  t: 'gone';
  i: number;
}
export interface PongMessage {
  t: 'pong';
  c: number;
}
export interface ErrorMessage {
  t: 'error';
  code: string;
}
export type ServerMessage =
  | JoinedMessage
  | RoomMessage
  | RoundMessage
  | SnapshotMessage
  | RoundEndMessage
  | GoneMessage
  | PongMessage
  | ErrorMessage;

// One setting with its new value.
type ChangeOf<T> = { [K in keyof T]: { key: K; val: T[K] } }[keyof T];
export type MatchChange = ChangeOf<MatchChoices>;

// The first message on a connection. A player's name and colour go with it.
export type FirstMessage =
  | { t: 'create' }
  | { t: 'quick' }
  | { t: 'join'; code: string }
  | { t: 'rejoin'; code: string; token: string };

// What the browser sends. The server trusts none of it and checks every field itself.
export type ClientMessage =
  | (FirstMessage & { name: string; color: number })
  | ({ t: 'set' } & ChangeOf<RoomSettings>)
  | { t: 'input'; d: number; r: number; k: number; n?: number }
  | { t: 'ping'; c: number; rtt?: number; gap?: number }
  | { t: 'name'; name: string }
  | { t: 'color'; color: number }
  | { t: 'renameBot'; id: number; name: string }
  | { t: 'removeBot' | 'kick'; id: number }
  | { t: 'alive' | 'addBot' | 'start' | 'leave' };

// Key presses of one player that may wait on the server for their step.
export const MAX_WAITING_INPUTS = 20;

const NO_EFFECTS: FxTimes = Object.freeze({
  fast: 0,
  slow: 0,
  thin: 0,
  thick: 0,
  ghost: 0,
  reverse: 0,
});

// One decimal is enough for drawing and keeps the messages short.
export const round1 = (v: number) => Math.round(v * 10) / 10;
const round3 = (v: number) => Math.round(v * 1000) / 1000;

// ---------- server side ----------

// A key press waiting for its step.
export interface Press {
  step: number;
  dir: number;
}

// How one player steers: the direction in effect, the number of their last key press the
// server has, and the presses still waiting for their step.
export interface Steering {
  held: number;
  seq: number;
  queue: readonly Press[];
}

interface SnapshotExtras {
  countingDown: boolean;
  countdown: number;
  segments: WireSegment[];
  events: WireEvent[];
  steering: Steering[]; // per player
}

export const encodeEvent = {
  death: (player: Pick<Line, 'id' | 'x' | 'y'>): WireEvent => [
    'd',
    player.id,
    round1(player.x),
    round1(player.y),
  ],
  pickup: (player: Pick<Line, 'id'>, item: Pick<Item, 'def' | 'x' | 'y'>): WireEvent => [
    'k',
    player.id,
    round1(item.x),
    round1(item.y),
    POWERUPS.indexOf(item.def),
  ],
  clear: (): WireEvent => ['c'],
};

function encodePlayer(p: Line): WirePlayer {
  const active = FX_KEYS.some((k) => p.fx[k] > 0);
  const effects = active ? FX_KEYS.map((k) => round1(p.fx[k])) : 0;
  return [round1(p.x), round1(p.y), round3(p.angle), p.alive ? 1 : 0, p.r, effects];
}

// round: the Round being played. segments and events: what happened since the last snapshot.
export function encodeSnapshot(
  round: Pick<Round, 'players' | 'items' | 'wrap' | 'points' | 'stepN'>,
  { countingDown, countdown, segments, events, steering }: SnapshotExtras,
): SnapshotMessage {
  return {
    t: 's',
    ph: countingDown ? 'c' : 'p',
    cd: round1(Math.max(0, countdown)),
    p: round.players.map(encodePlayer),
    it: round.items.map((it) => [
      POWERUPS.indexOf(it.def),
      round1(it.x),
      round1(it.y),
      round1(it.life),
    ]),
    wr: round1(round.wrap),
    g: segments,
    e: events,
    pts: round.points,
    i: steering.map((s) => [s.held, s.seq, ...s.queue.flatMap((q) => [q.step, q.dir])]),
    n: round.stepN,
  };
}

// ---------- browser side ----------

// A player as the browser knows them from the latest snapshot.
export interface SnapshotPlayer extends Head {
  id: number;
  alive: boolean;
  r: number;
  fx: FxTimes;
  steering: Steering;
}

export type SnapshotEvent =
  | { type: 'death'; player: { id: number; x: number; y: number } }
  | { type: 'pickup'; player: { id: number }; item: { x: number; y: number; def: Powerup } }
  | { type: 'clear' };

export type SegmentArgs = [
  player: { id: number },
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r: number,
];

export interface Snapshot {
  countingDown: boolean;
  countdown: number;
  players: SnapshotPlayer[];
  items: Item[];
  wrap: number;
  segments: SegmentArgs[];
  events: SnapshotEvent[];
  points: number[];
  step: number;
}

const powerupAt = (index: number): Powerup => POWERUPS[index] ?? POWERUPS[0];

function decodeEffects(times: readonly number[]): FxTimes {
  const fx = { ...NO_EFFECTS };
  FX_KEYS.forEach((k, i) => (fx[k] = times[i] ?? 0));
  return fx;
}

function decodePlayer(
  [x, y, angle, alive, r, effects]: WirePlayer,
  id: number,
): Omit<SnapshotPlayer, 'steering'> {
  const fx = effects ? decodeEffects(effects) : NO_EFFECTS;
  return { id, x, y, angle, alive: !!alive, r, fx };
}

function decodeSteering([held = 0, seq = 0, ...rest]: readonly number[]): Steering {
  const queue: Press[] = [];
  for (let i = 0; i < rest.length; i += 2)
    queue.push({ step: rest[i] ?? 0, dir: rest[i + 1] ?? 0 });
  return { held, seq, queue };
}

function decodeEvent(e: WireEvent): SnapshotEvent {
  if (e[0] === 'd') return { type: 'death', player: { id: e[1], x: e[2], y: e[3] } };
  if (e[0] === 'k')
    return {
      type: 'pickup',
      player: { id: e[1] },
      item: { x: e[2], y: e[3], def: powerupAt(e[4]) },
    };
  return { type: 'clear' };
}

// A trail segment as the arguments of the renderer's segment hook.
export function decodeSegment([id, x0, y0, x1, y1, r]: WireSegment): SegmentArgs {
  return [{ id }, x0, y0, x1, y1, r];
}

export function decodeSnapshot(m: SnapshotMessage): Snapshot {
  return {
    countingDown: m.ph === 'c',
    countdown: m.cd,
    // A server from before `i` sends none: then nobody is known to be steering.
    players: m.p.map((p, id) => ({
      ...decodePlayer(p, id),
      steering: decodeSteering(m.i?.[id] ?? []),
    })),
    items: m.it.map(([powerup, x, y, life]) => ({ def: powerupAt(powerup), x, y, life })),
    wrap: m.wr,
    segments: m.g.map(decodeSegment),
    events: m.e.map(decodeEvent),
    points: m.pts,
    step: m.n ?? 0,
  };
}

// ---------- checking what the browser receives ----------
//
// The browser trusts nothing it is sent (CLAUDE.md, section 5): every message from the
// server is checked for its shape before it is used, and a message that fails is dropped,
// so a broken or hostile message cannot crash the page. tests/protocol.test.ts checks that
// every message a real match sends passes.

type Fields = Record<string, unknown>;
type Check = (v: unknown) => boolean;

const isFields = (v: unknown): v is Fields =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown, min = -Infinity, max = Infinity) =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;
const isBool = (v: unknown) => typeof v === 'boolean';
// A list of at most max values that all pass; size: exactly that many.
const listOf = (v: unknown, check: Check, max = 10000, size?: number) =>
  Array.isArray(v) &&
  v.length <= max &&
  (size === undefined || v.length === size) &&
  v.every((x) => check(x));
const oneOf = (v: unknown, choices: readonly unknown[]) => choices.includes(v);
const colour = (v: unknown) => isInt(v, 0, PALETTE.length - 1);
const name = (v: unknown) => isStr(v, 40); // ten characters, which emoji can make longer in code units
const segment = (s: unknown) =>
  Array.isArray(s) && s.length === 6 && s.every(isNum) && isInt(s[0], 0, MAX_PLAYERS - 1);
const code = (v: unknown) => typeof v === 'string' && /^[A-Z]{4}$/.test(v);

// Every room setting but the target, which is a number, with the values it can have.
export type ChoiceKey = Exclude<keyof RoomSettings, 'target'>;
export const SETTING_CHOICES: { readonly [K in ChoiceKey]: readonly RoomSettings[K][] } = {
  length: LENGTH_CHOICES,
  winBy2: ON_OFF,
  powerups: ON_OFF,
  botLevel: BOT_LEVEL_NAMES,
  locked: ON_OFF,
  leavers: LEAVERS,
};

function settingsOk(s: unknown): boolean {
  if (!isFields(s)) return false;
  if (!isInt(s.target, TARGET_LIMITS.min, TARGET_LIMITS.max)) return false;
  return Object.entries(SETTING_CHOICES).every(([key, choices]) => oneOf(s[key], choices));
}

const member = (m: unknown) =>
  isFields(m) && isInt(m.id, 1) && name(m.name) && colour(m.color) && isBool(m.bot) && isBool(m.on);

const playerState = (a: unknown) =>
  Array.isArray(a) &&
  a.length === 6 &&
  isNum(a[0]) &&
  isNum(a[1]) &&
  isNum(a[2]) &&
  oneOf(a[3], [0, 1]) &&
  isNum(a[4]) &&
  (a[5] === 0 || listOf(a[5], isNum, FX_KEYS.length, FX_KEYS.length));

const item = (a: unknown) =>
  Array.isArray(a) &&
  a.length === 4 &&
  isInt(a[0], 0, POWERUPS.length - 1) &&
  a.slice(1).every(isNum);

const event = (e: unknown) =>
  Array.isArray(e) &&
  ((e[0] === 'd' &&
    e.length === 4 &&
    isInt(e[1], 0, MAX_PLAYERS - 1) &&
    isNum(e[2]) &&
    isNum(e[3])) ||
    (e[0] === 'k' &&
      e.length === 5 &&
      isInt(e[1], 0, MAX_PLAYERS - 1) &&
      isNum(e[2]) &&
      isNum(e[3]) &&
      isInt(e[4], 0, POWERUPS.length - 1)) ||
    (e[0] === 'c' && e.length === 1));

const direction = (v: unknown) => oneOf(v, [-1, 0, 1]);
const steering = (a: unknown) =>
  Array.isArray(a) &&
  a.length <= 2 + 2 * MAX_WAITING_INPUTS &&
  a.length % 2 === 0 &&
  a.length >= 2 &&
  a.every((v, i) => (i === 0 || (i > 1 && i % 2 === 1) ? direction(v) : isInt(v, 0)));

const CHECKS: Record<ServerMessage['t'], (m: Fields) => boolean> = {
  joined: (m) => code(m.code) && isInt(m.you, 1) && isStr(m.token, 64) && m.token !== '',
  room: (m) =>
    code(m.code) &&
    isInt(m.host, 0) &&
    oneOf(m.state, ['lobby', 'match']) &&
    isBool(m.public) &&
    isInt(m.startsIn, 0, 60) &&
    settingsOk(m.settings) &&
    listOf(m.members, member, MAX_PLAYERS),
  round: (m) => {
    const n = Array.isArray(m.order) ? m.order.length : 0;
    return (
      n >= 1 &&
      n <= MAX_PLAYERS &&
      listOf(m.order, (v) => isInt(v, 1)) &&
      listOf(m.names, name, n, n) &&
      listOf(m.colors, colour, n, n) &&
      listOf(m.scores, isNum, n, n) &&
      isInt(m.target, TARGET_LIMITS.min) &&
      (m.lead === undefined || oneOf(m.lead, [1, 2])) &&
      isInt(m.roundNo, 1) &&
      (m.gone === undefined || listOf(m.gone, (i) => isInt(i, 0, n - 1))) &&
      listOf(m.segs, segment, 200000)
    );
  },
  s: (m) =>
    oneOf(m.ph, ['c', 'p']) &&
    isNum(m.cd) &&
    listOf(m.p, playerState, MAX_PLAYERS) &&
    listOf(m.it, item, 50) &&
    isNum(m.wr) &&
    listOf(m.g, segment) &&
    listOf(m.e, event) &&
    listOf(m.pts, isNum, MAX_PLAYERS) &&
    (m.i === undefined || listOf(m.i, steering, MAX_PLAYERS)) &&
    (m.n === undefined || isInt(m.n, 0)),
  roundEnd: (m) =>
    isInt(m.winner, -1, MAX_PLAYERS - 1) &&
    listOf(m.scores, isNum, MAX_PLAYERS) &&
    isInt(m.champion, -1, MAX_PLAYERS - 1) &&
    isInt(m.rounds, 0),
  gone: (m) => isInt(m.i, 0, MAX_PLAYERS - 1),
  pong: (m) => isNum(m.c),
  error: (m) => isStr(m.code, 32),
};

// True when `m` is a message the browser knows, with every field the right shape.
export function checkServerMessage(m: unknown): m is ServerMessage {
  if (!isFields(m) || !isKnown(m.t)) return false;
  try {
    return CHECKS[m.t](m);
  } catch {
    return false;
  }
}

function isKnown(t: unknown): t is ServerMessage['t'] {
  return typeof t === 'string' && Object.hasOwn(CHECKS, t);
}
