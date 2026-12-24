// One online room: lobby, then a match that the server simulates and broadcasts.
// No sockets here. Each member has a send(string) function, so the room can be
// tested with plain arrays standing in for connections.

import {
  ARENA,
  DT,
  DEFAULT_CUSTOM_TARGET,
  PALETTE,
  BOT_LEVELS,
  MAX_PLAYERS,
  choiceOf,
  clampTarget,
  leadFor,
  makeRng,
  matchTarget,
  type Rng,
} from '../../shared/config.ts';
import {
  MAX_WAITING_INPUTS,
  SETTING_CHOICES,
  encodeEvent,
  encodeSnapshot,
  round1,
  type ChoiceKey,
  type Press,
  type RoomMessage,
  type RoomSettings,
  type RoundMessage,
  type ServerMessage,
  type SnapshotMessage,
  type WireEvent,
  type WireSegment,
} from '../../shared/protocol.ts';
import { Round } from '../../shared/sim/round.ts';
import { Match } from '../../shared/sim/match.ts';

const COUNTDOWN = 2.4;
const ROUND_PAUSE = 3;
const MAX_STEPS_PER_TICK = 8;
const AUTO_START = 10; // seconds a public room waits once two people are in it
// A player whose connection drops keeps their seat this long, in the lobby too,
// so a locked phone or a change of network does not cost them their place.
export const SEAT_GRACE = 60;
// The host keeps the role this long while away, then it passes to someone present.
export const HOST_GRACE = 30;
// A browser in a match sends something at least every 0.2 seconds (src/engine/game.ts).
// Silent this long, a bot steers their line until they are heard again.
export const SILENT_LIMIT = 0.6;
// The next round waits for a player who was lost less than this many seconds ago.
export const WAIT_FOR_LOST = 5;
// A key press may name a step at most this far ahead (0.3 seconds).
const MAX_STEPS_AHEAD = 36;
const MAX_REPORT_MS = 10000; // connection figures from a browser are capped here

// How a member steers. held: the direction in effect; queue: presses waiting for their
// step; seq: the last press received; silent: seconds since anything was heard; beats:
// their browser sends the regular sign of life (older saved copies of the game do not).
interface MemberSteering {
  input: number;
  queue: Press[];
  seq: number;
  silent: number;
  beats: boolean;
}
const steeringAtRest = (): MemberSteering => ({
  input: 0,
  queue: [],
  seq: 0,
  silent: 0,
  beats: false,
});

// Control characters, angle brackets, and the invisible characters that can
// reorder or hide text (so a name cannot be made to look like another one).
const UNSAFE_IN_NAME =
  // eslint-disable-next-line no-control-regex -- control characters are exactly what this removes
  /[\u0000-\u001f\u007f-\u009f<>\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;
const NAME_LENGTH = 10;

const isStep = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);

export function cleanName(name: unknown): string {
  const text = typeof name === 'string' ? name : '';
  // Array.from counts whole characters, so an emoji is never cut in half.
  const s = Array.from(text.replace(UNSAFE_IN_NAME, '').trim())
    .slice(0, NAME_LENGTH)
    .join('')
    .trim();
  return s || 'Player';
}

// How the players' connections did since the last health line (roomHost.ts). Counts only.
interface NetFigures {
  roundTrips: number[];
  pauses: number[];
  presses: number;
  latePresses: number;
}
const newNetFigures = (): NetFigures => ({
  roundTrips: [],
  pauses: [],
  presses: 0,
  latePresses: 0,
});

type Send = (text: string) => void;

// Someone with a seat: a person, or a bot (which has no connection and no token).
interface Member extends MemberSteering {
  id: number;
  name: string;
  color: number;
  bot: boolean;
  connected: boolean;
  away: number; // seconds since the connection dropped; only counts while not connected
  token: string | null;
  send: Send | null;
}

// One line of the match. It outlives its member's seat.
interface Entry {
  id: number;
  name: string;
  color: number;
  bot: boolean;
  m: Member;
  out: boolean; // left the game for good
}

// A message from a browser: nothing in it is known but that it has a type.
export type IncomingMessage = Record<string, unknown> & { t: string };

const isChoiceKey = (key: unknown): key is ChoiceKey =>
  typeof key === 'string' && Object.hasOwn(SETTING_CHOICES, key);

function setChoice<K extends ChoiceKey>(settings: RoomSettings, key: K, val: unknown): boolean {
  const found = choiceOf(SETTING_CHOICES[key], val);
  if (found === undefined) return false;
  settings[key] = found;
  return true;
}

export class Room {
  readonly code: string;
  readonly public: boolean;
  autoStart: number | null = null; // seconds until a public room starts, or null
  private readonly rng: Rng;
  members: Member[] = [];
  private nextId = 1;
  hostId = 0;
  readonly settings: RoomSettings = {
    length: 'normal',
    target: DEFAULT_CUSTOM_TARGET,
    winBy2: 'on',
    powerups: 'on',
    botLevel: 'medium',
    locked: 'off',
    leavers: 'bot',
  };
  state: 'lobby' | 'match' = 'lobby';
  phase: 'countdown' | 'playing' | 'roundEnd' | null = null;
  emptyFor = 0;
  order: Entry[] = [];
  match: Match | null = null;
  round: Round | null = null;
  net = newNetFigures();
  timer = 0; // seconds left in the countdown or the pause between rounds
  private acc = 0;
  private ticks = 0;
  private pending: WireSegment[] = []; // trail since the last snapshot
  private events: WireEvent[] = [];
  private segLog: WireSegment[] = []; // the round's trail, for anyone who joins mid-round

  // A public room is one that "quick game" puts strangers into. Nobody there is
  // waiting for a friend, so it starts by itself once two people are in.
  constructor(code: string, seed = (Math.random() * 2 ** 32) >>> 0, { isPublic = false } = {}) {
    this.code = code;
    this.public = isPublic;
    this.rng = makeRng(seed);
  }

  // ---------- membership ----------

  private freeColor(pref?: unknown): number {
    const taken = new Set(this.members.map((m) => m.color));
    if (
      typeof pref === 'number' &&
      Number.isInteger(pref) &&
      pref >= 0 &&
      pref < PALETTE.length &&
      !taken.has(pref)
    )
      return pref;
    for (let i = 0; i < PALETTE.length; i++) if (!taken.has(i)) return i;
    return 0;
  }

  // Why a newcomer cannot come in right now ('full' or 'locked'), or null if they can.
  refusal(): 'full' | 'locked' | null {
    if (this.members.length >= MAX_PLAYERS) return 'full';
    if (this.settings.locked === 'on') return 'locked';
    return null;
  }

  add(name: unknown, color: unknown, send: Send): Member | null {
    if (this.refusal()) return null;
    const m: Member = {
      id: this.nextId++,
      name: cleanName(name),
      color: this.freeColor(color),
      bot: false,
      connected: true,
      away: 0,
      token: crypto.randomUUID(),
      send,
      ...steeringAtRest(),
    };
    this.members.push(m);
    this.pickHost();
    this.welcome(m, send);
    return m;
  }

  // Tell a member who just came in (or back) what is going on.
  private welcome(m: Member, send: Send): void {
    send(JSON.stringify({ t: 'joined', code: this.code, you: m.id, token: m.token }));
    this.broadcast(this.info());
    if (this.state === 'match' && this.match)
      send(JSON.stringify(this.roundMsg(this.match, this.segLog)));
  }

  addBot(): void {
    if (this.members.length >= MAX_PLAYERS) return;
    const n = this.members.filter((m) => m.bot).length + 1;
    this.members.push({
      id: this.nextId++,
      name: `BOT ${n}`,
      color: this.freeColor(-1),
      bot: true,
      connected: true,
      away: 0,
      token: null,
      send: null,
      ...steeringAtRest(),
    });
  }

  remove(id: number): void {
    const m = this.members.find((x) => x.id === id);
    if (!m) return;
    this.takeOut(m);
    m.connected = false;
    m.send = null;
    this.members = this.members.filter((x) => x !== m);
    this.pickHost();
    this.broadcast(this.info());
  }

  // A dropped connection. The seat is kept for SEAT_GRACE seconds, shown as
  // away; during a match a bot steers the line until the player comes back.
  // `send` is the connection that dropped. If the member has since come back on
  // a newer connection, the old one closing must not throw them out.
  disconnect(id: number, send?: Send): void {
    const m = this.members.find((x) => x.id === id);
    if (!m || (send && m.send !== send)) return;
    m.connected = false;
    m.away = 0;
    m.send = null;
    m.input = 0;
    m.queue = [];
    this.broadcast(this.info());
  }

  reconnect(token: string, send: Send): Member | null {
    const m = this.members.find((x) => x.token === token && !x.bot);
    if (!m) return null;
    m.connected = true;
    m.away = 0;
    m.send = send;
    Object.assign(m, steeringAtRest());
    this.pickHost();
    this.welcome(m, send);
    return m;
  }

  // People who are here right now.
  humans(): Member[] {
    return this.members.filter((m) => !m.bot && m.connected);
  }

  // True once no person holds a seat, not even one who is away: nobody can come back.
  abandoned(): boolean {
    return this.members.every((m) => m.bot);
  }

  // The host stays host through a short drop. After HOST_GRACE seconds away, or
  // once gone, the role passes to whoever has been in the room longest.
  private pickHost(): void {
    const host = this.members.find((m) => m.id === this.hostId);
    if (host && !host.bot && (host.connected || host.away < HOST_GRACE)) return;
    const next = this.humans()[0];
    if (next) this.hostId = next.id;
    else if (!host) this.hostId = 0;
  }

  // Count time away, free the seats of those away too long (in the lobby), and
  // hand over the host role when its holder has been away too long.
  private tickAway(dt: number): void {
    let changed = false;
    for (const m of this.members) {
      m.silent += dt;
      if (m.bot || m.connected) continue;
      const before = m.away;
      m.away += dt;
      if (before < HOST_GRACE && m.away >= HOST_GRACE) changed = true;
      if (before < SEAT_GRACE && m.away >= SEAT_GRACE) this.takeOut(m); // gone for good
    }
    if (this.state === 'lobby') {
      const kept = this.members.filter((m) => m.bot || m.connected || m.away < SEAT_GRACE);
      if (kept.length !== this.members.length) {
        this.members = kept;
        changed = true;
      }
    }
    if (!changed) return;
    this.pickHost();
    this.broadcast(this.info());
  }

  info(): RoomMessage {
    return {
      t: 'room',
      code: this.code,
      host: this.hostId,
      state: this.state,
      public: this.public,
      startsIn: this.autoStart === null ? 0 : Math.ceil(this.autoStart),
      settings: this.settings,
      members: this.members.map((m) => ({
        id: m.id,
        name: m.name,
        color: m.color,
        bot: m.bot,
        on: m.connected,
      })),
    };
  }

  broadcast(msg: ServerMessage): void {
    const s = JSON.stringify(msg);
    for (const m of this.members) if (m.send) m.send(s);
  }

  // ---------- messages from clients ----------

  handle(id: number, msg: IncomingMessage): void {
    const m = this.members.find((x) => x.id === id);
    if (!m) return;
    m.silent = 0;
    const host = id === this.hostId;
    const lobby = this.state === 'lobby';
    switch (msg.t) {
      case 'input':
        this.steer(m, msg);
        return;
      case 'ping':
        // Echoed straight back: the browser measures the round trip with it, and reports
        // the last result (rtt) and its longest wait for a snapshot (gap).
        this.addReport(msg);
        m.send?.(JSON.stringify({ t: 'pong', c: Number.isFinite(msg.c) ? msg.c : 0 }));
        return;
      case 'name':
        m.name = cleanName(msg.name);
        break;
      case 'color':
        {
          const color = this.freeColor(msg.color);
          if (color !== msg.color) return;
          m.color = color;
        }
        break;
      case 'set':
        if (!host || !lobby) return;
        if (msg.key === 'target') {
          // The one number a host can type: any number is accepted, then clamped.
          if (!Number.isFinite(msg.val)) return;
          this.settings.target = clampTarget(msg.val);
        } else {
          if (!isChoiceKey(msg.key) || (msg.key === 'locked' && this.public)) return;
          if (!setChoice(this.settings, msg.key, msg.val)) return;
        }
        break;
      case 'addBot':
        if (!host || !lobby) return;
        this.addBot();
        break;
      case 'renameBot': {
        const bot = this.members.find((x) => x.id === msg.id && x.bot);
        if (!host || !lobby || !bot) return;
        bot.name = cleanName(msg.name);
        break;
      }
      case 'removeBot': {
        const bot = this.members.find((x) => x.id === msg.id && x.bot);
        if (!host || !lobby || !bot) return;
        this.members = this.members.filter((x) => x !== bot);
        break;
      }
      case 'kick': {
        const target = this.members.find((x) => x.id === msg.id && !x.bot);
        if (!host || !lobby || !target || target === m) return;
        target.send?.(JSON.stringify({ t: 'error', code: 'kicked' }));
        this.remove(target.id);
        return;
      }
      case 'start':
        if (!host || !lobby || this.members.length < 2) return;
        this.start();
        return;
      case 'leave':
        this.remove(id);
        return;
      default:
        return;
    }
    this.broadcast(this.info());
  }

  // An input message: { d: direction, k: number of the key press, n: the step it belongs
  // to, r: round number }. The same k again is only a sign of life. Without k it is an
  // older copy of the game, whose presses take effect on arrival.
  private steer(m: Member, { d, k, n, r }: IncomingMessage): void {
    const dir = d === 1 || d === -1 ? d : 0;
    if (!isStep(k) || k < 0) {
      m.input = dir;
      return;
    }
    m.beats = true;
    if (k <= m.seq) {
      if (k === m.seq && !m.queue.length) m.input = dir;
      return;
    }
    m.seq = k;
    const { round, match } = this;
    const running = this.phase === 'playing' && round && r === (match?.roundNo ?? 0) + 1;
    if (!running || !isStep(n)) {
      m.queue = [];
      m.input = dir;
      return;
    }
    const now = round.stepN;
    this.net.presses++;
    if (n < now) this.net.latePresses++;
    const step = Math.max(m.queue.at(-1)?.step ?? 0, Math.min(now + MAX_STEPS_AHEAD, n), now);
    if (m.queue.length >= MAX_WAITING_INPUTS) m.queue.pop();
    m.queue.push({ step, dir });
  }

  private addReport({ rtt, gap }: IncomingMessage): void {
    if (this.state !== 'match') return;
    const ok = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
    if (ok(rtt)) this.net.roundTrips.push(Math.min(MAX_REPORT_MS, rtt));
    if (ok(gap)) this.net.pauses.push(Math.min(MAX_REPORT_MS, gap));
  }

  // The figures since the last call.
  takeNetFigures(): NetFigures {
    const figures = this.net;
    this.net = newNetFigures();
    return figures;
  }

  // True while a person's line is steered by a stand-in: gone, or not heard from.
  private isLost(m: Member): boolean {
    return !m.connected || (m.beats && m.silent > SILENT_LIMIT);
  }

  // Someone in the match dropped a moment ago and may be right back.
  private waitingForLost(): boolean {
    return this.order.some(
      ({ m, bot, out }) =>
        !bot && !out && this.members.includes(m) && this.isLost(m) && m.silent < WAIT_FOR_LOST,
    );
  }

  // ---------- match ----------

  // A player left the match (on purpose, or away past the seat grace). With
  // "leavers: out" their line leaves the game: out of this round at once, with
  // no point for anyone, and out of every round after, its score kept on the
  // board. With "bot" (the default) a bot plays their line to the end.
  private takeOut(m: Member): void {
    if (this.state !== 'match' || this.settings.leavers !== 'out') return;
    const i = this.order.findIndex((e) => e.m === m);
    const line = this.order[i];
    if (!line || line.out) return;
    line.out = true;
    this.round?.retire(i);
    this.broadcast({ t: 'gone', i });
  }

  // The line with the most points, among those still in the game if any are.
  private leader(match: Match): number {
    const lines = this.order.map((_, i) => i);
    const still = lines.filter((i) => !this.order[i]?.out);
    const pool = still.length ? still : lines;
    return pool.reduce((best, i) => (match.score(i) > match.score(best) ? i : best));
  }

  // Lines still in the game.
  private activeLines(): number {
    return this.order.filter((e) => !e.out).length;
  }

  start(): void {
    this.order = this.members.map((m) => ({
      id: m.id,
      name: m.name,
      color: m.color,
      bot: m.bot,
      m,
      out: false,
    }));
    const { length, target, winBy2 } = this.settings;
    const n = this.order.length;
    const match = new Match(n, matchTarget(length, n, target), leadFor(winBy2));
    this.match = match;
    this.state = 'match';
    this.autoStart = null;
    this.broadcast(this.info());
    this.startRound(match);
  }

  private startRound(match: Match): void {
    this.pending = [];
    this.events = [];
    this.segLog = [];
    const round = new Round({
      w: ARENA.w,
      h: ARENA.h,
      players: this.order.map((e) => ({ bot: e.bot ? this.settings.botLevel : null })),
      rng: this.rng,
      powerups: this.settings.powerups === 'on',
      hooks: {
        segment: (p, x0, y0, x1, y1, r) =>
          this.addSegment(p.id, round1(x0), round1(y0), round1(x1), round1(y1), r),
        death: (p) => this.events.push(encodeEvent.death(p)),
        pickup: (p, it) => this.events.push(encodeEvent.pickup(p, it)),
        clear: () => {
          this.events.push(encodeEvent.clear());
          this.pending = [];
          this.segLog = [];
        },
      },
    });
    this.round = round;
    this.order.forEach((e, i) => {
      if (e.out) round.retire(i, { silent: true });
    });
    for (const { m } of this.order) m.queue = []; // steps count from zero again
    this.phase = 'countdown';
    this.timer = COUNTDOWN;
    this.acc = 0;
    this.ticks = 0;
    this.broadcast(this.roundMsg(match, []));
    this.broadcast(this.snapshot(round));
  }

  // Consecutive pieces of the same line are merged into one segment per snapshot.
  private addSegment(id: number, x0: number, y0: number, x1: number, y1: number, r: number): void {
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const s = this.pending[i];
      if (s?.[0] !== id) continue;
      if (s[3] === x0 && s[4] === y0 && s[5] === r) {
        s[3] = x1;
        s[4] = y1;
        return;
      }
      break;
    }
    this.pending.push([id, x0, y0, x1, y1, r]);
  }

  // log: the trails drawn so far, for someone who comes in mid-round.
  private roundMsg(match: Match, log: WireSegment[]): RoundMessage {
    return {
      t: 'round',
      order: this.order.map((e) => e.id),
      names: this.order.map((e) => e.name),
      colors: this.order.map((e) => e.color),
      scores: match.scores,
      target: match.target,
      lead: match.lead,
      roundNo: match.roundNo + 1,
      gone: this.order.flatMap((e, i) => (e.out ? [i] : [])),
      segs: log,
    };
  }

  // Everything that changed since the last snapshot. The segments move to the
  // round's log, which is replayed to anyone who joins mid-round.
  private snapshot(round: Round): SnapshotMessage {
    const msg = encodeSnapshot(round, {
      countingDown: this.phase === 'countdown',
      countdown: this.timer,
      segments: this.pending,
      events: this.events,
      steering: this.order.map(({ m }, i) => {
        const line = round.players[i];
        return { held: line?.bot ? line.input : m.input, seq: m.seq, queue: m.queue };
      }),
    });
    for (const s of this.pending) this.segLog.push(s);
    this.pending = [];
    this.events = [];
    return msg;
  }

  tick(dt: number): void {
    this.emptyFor = this.humans().length ? 0 : this.emptyFor + dt;
    this.tickAway(dt);
    // With nobody here the match waits: bots do not play on to an empty room.
    if (this.state === 'match' && this.emptyFor > 0) return;
    if (this.state !== 'match') {
      if (this.public) this.tickAutoStart(dt);
      return;
    }
    const { match, round } = this;
    if (!match || !round) return;
    this.ticks++;
    if (this.phase === 'countdown') {
      this.timer -= dt;
      const go = this.timer <= 0;
      if (go) this.phase = 'playing';
      if (this.ticks % 6 === 0 || go) this.broadcast(this.snapshot(round));
    } else if (this.phase === 'playing') {
      this.order.forEach((e, i) => {
        if (e.bot) return;
        const p = round.players[i];
        if (p) p.bot = this.isLost(e.m) ? BOT_LEVELS.medium : null; // a stand-in until they are back
      });
      this.acc += dt;
      let n = 0;
      while (this.acc >= DT && n < MAX_STEPS_PER_TICK && !round.over) {
        this.applyInputs();
        round.step();
        this.acc -= DT;
        n++;
      }
      if (n === MAX_STEPS_PER_TICK) this.acc = 0;
      // A snapshot every tick, 60 a second. Measured: at 30 the other players'
      // heads needed visible corrections in about one frame in ten, and the
      // server's CPU hardly changed.
      this.broadcast(this.snapshot(round));
      if (round.over) this.endRound(match, round);
    } else if (this.phase === 'roundEnd') {
      this.timer -= dt;
      if (this.timer <= 0 && !(this.timer > -WAIT_FOR_LOST && this.waitingForLost()))
        this.startRound(match);
    }
  }

  // Each person's key presses take effect at the step they name.
  applyInputs(): void {
    const { round } = this;
    if (!round) return;
    this.order.forEach(({ m, bot }, i) => {
      if (bot) return;
      for (let press = m.queue[0]; press && press.step <= round.stepN; press = m.queue[0]) {
        m.input = press.dir;
        m.queue.shift();
      }
      const line = round.players[i];
      if (line && !line.bot) line.input = m.input;
    });
  }

  // Public lobby: count down while at least two people are here, and tell the
  // room each time the number of whole seconds left changes.
  private tickAutoStart(dt: number): void {
    const before = this.info().startsIn;
    if (this.humans().length < 2) this.autoStart = null;
    else this.autoStart = (this.autoStart ?? AUTO_START) - dt;
    if (this.autoStart !== null && this.autoStart <= 0) return this.start();
    if (this.info().startsIn !== before) this.broadcast(this.info());
  }

  private endRound(match: Match, round: Round): void {
    match.applyRound(round.points);
    let champion = match.winner();
    // Fewer than two lines left in the game: the match is over. The best of those
    // still in wins; if nobody is (only watchers stayed), the best of all.
    if (champion < 0 && this.activeLines() < 2) champion = this.leader(match);
    this.broadcast({
      t: 'roundEnd',
      winner: round.winner,
      scores: match.scores,
      champion,
      rounds: match.roundNo,
    });
    if (champion < 0) {
      this.phase = 'roundEnd';
      this.timer = ROUND_PAUSE;
      return;
    }
    this.state = 'lobby';
    this.phase = null;
    // Players away for longer than the grace leave on the next tick; the rest keep their seats.
    this.pickHost();
    this.broadcast(this.info());
  }
}
