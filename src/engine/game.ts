// The match state machine, for both local and online play:
//   idle -> countdown -> playing -> roundEnd -> countdown ... -> matchEnd
// Local: this class runs the simulation. Online: the server runs it and this
// class draws the snapshots it sends.
//
// No React and no DOM in here. Components read `game.ui` (a small plain object
// that is replaced whenever something visible changes) through useGameUi(),
// and call the methods below.

import {
  ARENA,
  DT,
  makeRng,
  paletteColor,
  type BotLevel,
  type KeyPair,
} from '../../shared/config.ts';
import {
  decodeSegment,
  decodeSnapshot,
  type ClientMessage,
  type GoneMessage,
  type PongMessage,
  type RoundEndMessage,
  type RoundMessage,
  type SnapshotMessage,
} from '../../shared/protocol.ts';
import { Round } from '../../shared/sim/round.ts';
import { Match } from '../../shared/sim/match.ts';
import type { Sfx } from './audio.ts';
import type { Haptics } from './haptics.ts';
import type { Input } from './input.ts';
import { Renderer, type DrawHooks, type DrawnHead, type View } from './renderer.ts';
import { Predictor } from './prediction.ts';

const ARROW_KEYS: KeyPair = ['ArrowLeft', 'ArrowRight'];
const LETTER_KEYS: KeyPair = ['KeyA', 'KeyD'];
const PING_EVERY_MS = 2000; // how often the round trip to the server is measured
// Sent at least this often, so the server knows we are still here (SILENT_LIMIT, worker/src/room.ts).
const HEARTBEAT_MS = 200;
// The connection counts as weak when no snapshot came for this long, or the round trip
// is longer than this, and for a while after, so the sign does not flicker.
const WEAK_GAP_MS = 300;
const WEAK_ROUND_TRIP_MS = 200;
const WEAK_FOR_MS = 3000;
const MAX_PADS = 4; // pairs of touch buttons that fit on one screen
const COUNTDOWN_SECONDS = 2.4; // "3, 2, 1" before a round
const COUNT_STEP = 0.8; // seconds each countdown number stays up
const ROUND_BREAK_SECONDS = 2.8; // pause between rounds
export const FAST_FORWARD = 4; // local: how much faster bots finish a round nobody here plays in

export type GameState = 'idle' | 'countdown' | 'playing' | 'roundEnd' | 'matchEnd';

export interface LocalPlayer {
  name: string;
  color: string;
  human: boolean;
  keys: KeyPair;
}

export interface LocalSetup {
  players: LocalPlayer[];
  botLevel: BotLevel;
  powerups: boolean;
  target: number;
  lead: number;
}

// The names, colours and scores around the arena. live: points earned in this round so far.
interface Hud {
  names: string[];
  colors: string[];
  scores: number[];
  live: number[] | null;
  target: number;
  lead: number;
  roundNo: number;
  gone?: Set<number>; // online: players who left the match
}

export interface UiPlayer {
  index: number;
  name: string;
  color: string;
  score: number;
  out: boolean;
  gone: boolean;
}

// Everything the components read.
export interface GameUi {
  state: GameState;
  mode: 'local' | 'online';
  paused: boolean;
  roundNo: number;
  target: number;
  lead: number;
  count: number;
  banner: { winner: number } | null;
  result: { champion: number; rounds: number } | null;
  padOwners: number[];
  me: number;
  outPlace: number;
  fast: boolean;
  weak: boolean;
  players: UiPlayer[];
}

interface GameParts {
  input: Pick<Input, 'keys' | 'padDir' | 'touchDir'>;
  sfx: Pick<Sfx, 'tick' | 'go' | 'death' | 'pickup' | 'clear' | 'round' | 'win'>;
  haptics?: Pick<Haptics, 'knockout'> | null;
  now?: () => number; // the clock, in ms. Tests pass their own.
}

export class Game {
  readonly renderer = new Renderer(ARENA.w, ARENA.h);
  // Called when a match that has a "me" ends.
  onMatchEnd: ((result: { won: boolean }) => void) | null = null;
  // Online: sends a message to the server.
  send: ((msg: ClientMessage) => void) | null = null;

  state: GameState = 'idle';
  mode: 'local' | 'online' = 'local';
  paused = false;
  ui: GameUi;

  private readonly now: () => number;
  private readonly input: GameParts['input'];
  private readonly sfx: GameParts['sfx'];
  private readonly haptics: GameParts['haptics'];
  private readonly listeners = new Set<() => void>();

  private setup: LocalSetup | null = null; // local: who plays, and by which rules
  private match: Match | null = null;
  private round: Round | null = null;
  private view: View | null = null; // what the renderer draws: a Round, or a snapshot shaped like one
  private hud: Hud = {
    names: [],
    colors: [],
    scores: [],
    live: null,
    target: 0,
    lead: 2,
    roundNo: 1,
  };
  private acc = 0;
  private timer = 0;
  private count = 0; // countdown number on screen, 0 for none
  private banner: GameUi['banner'] = null; // between rounds
  private result: GameUi['result'] = null; // when the match is over
  private outPlace = 0; // the place this device's player went out in this round, 0 while in

  // Online only.
  private readonly predictor = new Predictor(); // heads drawn ahead of the server, see prediction.ts
  private myIndex = -1; // this device's player, or -1 when watching
  private draw: DrawHooks | null = null;
  private lastDir = 0;
  private lastPing = -Infinity;
  private lastSent = -Infinity; // when our steering was last sent
  private lastNews = 0; // when the last snapshot of this round came
  private worstGap = 0; // longest wait for a snapshot since the last ping
  private weakUntil = -Infinity;
  private weak = false; // the "weak connection" sign
  private readonly trailAge = new Map<number, number>(); // player id -> snapshots since the server last drew trail for them

  constructor({ input, sfx, haptics = null, now = () => performance.now() }: GameParts) {
    this.now = now;
    this.input = input;
    this.sfx = sfx;
    this.haptics = haptics;
    this.ui = this.snapshot();
  }

  // ---------- What the components see ----------

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getUi = () => this.ui;

  private publish(): void {
    this.ui = this.snapshot();
    for (const fn of this.listeners) fn();
  }

  private snapshot(): GameUi {
    const { hud, state, view } = this;
    const live = state === 'playing' || state === 'countdown' ? hud.live : null;
    let padOwners: number[] = [];
    if (this.mode === 'online') padOwners = this.myIndex >= 0 ? [this.myIndex] : [];
    else if (this.setup)
      padOwners = this.setup.players
        .map((p, i) => (p.human ? i : -1))
        .filter((i) => i >= 0)
        .slice(0, MAX_PADS);
    return {
      state,
      mode: this.mode,
      paused: this.paused,
      roundNo: hud.roundNo,
      target: hud.target,
      lead: hud.lead,
      count: this.count,
      banner: this.banner,
      result: this.result,
      padOwners,
      me: this.myPlayer(),
      outPlace: state === 'playing' ? this.outPlace : 0,
      fast: this.fastForward(),
      weak: this.mode === 'online' && this.weak,
      players: hud.names.map((name, i) => ({
        index: i,
        name,
        color: hud.colors[i] ?? '',
        score: (hud.scores[i] ?? 0) + (live?.[i] ?? 0),
        out: state === 'playing' && view?.players[i]?.alive === false,
        gone: hud.gone?.has(i) ?? false, // left the online match; their line is out for good
      })),
    };
  }

  // ---------- Local match ----------

  startLocal(setup: LocalSetup): void {
    if (setup.players.length < 2) return;
    this.setup = setup;
    this.mode = 'local';
    this.match = new Match(setup.players.length, setup.target, setup.lead);
    this.hud = {
      names: setup.players.map((p) => p.name),
      colors: setup.players.map((p) => p.color),
      scores: this.match.scores,
      live: null,
      target: this.match.target,
      lead: this.match.lead,
      roundNo: 1,
    };
    this.startRound();
  }

  rematch(): void {
    if (this.setup) this.startLocal(this.setup);
  }

  startRound(): void {
    const { setup, match, renderer, sfx } = this;
    if (!setup || !match) return;
    renderer.reset(this.hud.colors);
    const draw = renderer.hooks();
    const round = new Round({
      w: ARENA.w,
      h: ARENA.h,
      players: setup.players.map((p) => ({ bot: p.human ? null : setup.botLevel })),
      rng: makeRng((Math.random() * 2 ** 32) >>> 0),
      powerups: setup.powerups,
      hooks: {
        segment: draw.segment,
        death: (p) => {
          draw.death(p);
          sfx.death();
          if (setup.players[p.id]?.human) this.haptics?.knockout();
          if (p.id === this.myPlayer()) this.outPlace = round.aliveCount + 1;
          this.publish();
        },
        pickup: (p, it) => {
          draw.pickup(p, it);
          sfx.pickup();
        },
        clear: () => {
          draw.clear();
          sfx.clear();
        },
      },
    });
    this.round = round;
    this.view = round;
    this.hud.live = round.points;
    this.hud.roundNo = match.roundNo + 1;
    this.state = 'countdown';
    this.paused = false;
    this.timer = COUNTDOWN_SECONDS;
    this.count = 0;
    this.acc = 0;
    this.banner = null;
    this.result = null;
    this.outPlace = 0;
    this.publish();
  }

  // Everyone on this device is out and only bots are left: the rest of the round is run
  // faster. Never online (the server keeps the time) and never in a match of bots only.
  private fastForward(): boolean {
    const { setup, round } = this;
    if (this.mode !== 'local' || this.state !== 'playing' || !setup || !round) return false;
    const humans = round.players.filter((p) => setup.players[p.id]?.human);
    return humans.length > 0 && humans.every((p) => !p.alive);
  }

  canPause(): boolean {
    return this.mode === 'local' && ['countdown', 'playing', 'roundEnd'].includes(this.state);
  }

  pause(): void {
    if (!this.canPause() || this.paused) return;
    this.paused = true;
    this.publish();
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.publish();
  }

  // Back to the menu (or, online, back to the room).
  stop(): void {
    this.state = 'idle';
    this.paused = false;
    this.round = null;
    this.view = null;
    this.count = 0;
    this.banner = null;
    this.result = null;
    this.publish();
  }

  private stepLocal(dt: number): void {
    const { input, setup, round, match } = this;
    if (!setup || !round || !match) return;
    if (this.state === 'countdown') {
      this.timer -= dt;
      this.showCount(this.timer);
      if (this.timer <= 0) {
        this.count = 0;
        this.state = 'playing';
        this.sfx.go();
        this.publish();
      }
    } else if (this.state === 'playing') {
      const humans = setup.players.filter((p) => p.human).length;
      const touch = humans === 1 ? input.touchDir() : 0; // half-screen touch only makes sense for one player
      setup.players.forEach((p, i) => {
        const line = round.players[i];
        if (p.human && line) line.input = input.keys(p.keys) || input.padDir(i) || touch;
      });
      this.acc += this.fastForward() ? dt * FAST_FORWARD : dt;
      while (this.acc >= DT && !round.over) {
        round.step();
        this.acc -= DT;
      }
      if (round.over) {
        match.applyRound(round.points);
        this.finishRound(round.winner, match.winner(), match.roundNo);
      }
    } else if (this.state === 'roundEnd') {
      this.timer -= dt;
      if (this.timer <= 0) this.startRound();
    }
  }

  // ---------- Online match (messages from the server) ----------

  onlineRound(m: RoundMessage, you: number): void {
    this.mode = 'online';
    this.myIndex = m.order.indexOf(you);
    this.lastDir = 0;
    this.lastNews = this.now();
    this.predictor.reset();
    this.trailAge.clear();
    this.outPlace = 0;
    this.hud = {
      names: m.names,
      colors: m.colors.map((c) => paletteColor(c).hex),
      scores: m.scores,
      live: m.order.map(() => 0),
      target: m.target,
      lead: m.lead ?? 2, // a server from before this setting always played to a lead of 2
      roundNo: m.roundNo,
      gone: new Set(m.gone),
    };
    this.renderer.reset(this.hud.colors);
    this.draw = this.renderer.hooks();
    this.view = { players: [], items: [], wrap: 0 };
    for (const seg of m.segs) this.draw.segment(...decodeSegment(seg)); // trails drawn before we joined
    this.state = 'countdown';
    this.count = 0;
    this.paused = false;
    this.banner = null;
    this.result = null;
    this.publish();
  }

  onlineSnapshot(m: SnapshotMessage): void {
    const { view, draw, sfx } = this;
    if (
      this.mode !== 'online' ||
      !view ||
      !draw ||
      this.state === 'idle' ||
      this.state === 'matchEnd'
    )
      return;
    if (m.p.length !== this.hud.names.length) return; // not this round's players: ignored
    const snap = decodeSnapshot(m);
    const now = this.now();
    this.worstGap = Math.max(this.worstGap, now - this.lastNews);
    this.lastNews = now;
    const first = view.players.length === 0;
    view.players = snap.players;
    view.items = snap.items;
    view.wrap = snap.wrap;
    this.hud.live = snap.points;

    const serverMs = snap.step * DT * 1000;
    this.predictor.addSnapshot(
      snap.players,
      this.myIndex,
      snap.wrap,
      !snap.countingDown,
      now,
      serverMs,
    );
    const drew = new Set(snap.segments.map(([player]) => player.id));
    for (const p of snap.players) {
      this.trailAge.set(p.id, drew.has(p.id) ? 0 : (this.trailAge.get(p.id) ?? 0) + 1);
    }

    for (const seg of snap.segments) draw.segment(...seg);
    let died = false;
    for (const e of snap.events) {
      if (e.type === 'death') {
        draw.death(e.player);
        sfx.death();
        if (e.player.id === this.myIndex) {
          this.haptics?.knockout();
          this.outPlace = snap.players.filter((p) => p.alive).length + 1;
        }
        died = true;
      } else if (e.type === 'pickup') {
        draw.pickup(e.player, e.item);
        sfx.pickup();
      } else {
        draw.clear();
        sfx.clear();
      }
    }

    if (snap.countingDown) {
      this.state = 'countdown';
      this.showCount(snap.countdown);
    } else if (this.state === 'countdown') {
      this.state = 'playing';
      this.count = 0;
      sfx.go();
      this.publish();
      return;
    } else if (this.state === 'roundEnd') {
      return; // a late snapshot must not undo the round banner
    }
    if (died || first) this.publish();
  }

  // A player left the match and their line is out of the game for good.
  onlineGone(m: GoneMessage): void {
    if (this.mode !== 'online' || !this.hud.gone || m.i >= this.hud.names.length) return;
    this.hud.gone.add(m.i);
    this.publish();
  }

  onlineRoundEnd(m: RoundEndMessage): void {
    if (this.mode !== 'online' || this.state === 'idle') return;
    if (m.scores.length !== this.hud.names.length) return; // not this match's players
    this.hud.scores = m.scores;
    this.finishRound(m.winner, m.champion, m.rounds);
  }

  private sendInput(): void {
    if (this.myIndex < 0 || !this.send) return;
    const { input } = this;
    const dir =
      input.keys(ARROW_KEYS) ||
      input.keys(LETTER_KEYS) ||
      input.padDir(this.myIndex) ||
      input.touchDir();
    const now = this.now();
    const changed = dir !== this.lastDir;
    if (!changed && now - this.lastSent < HEARTBEAT_MS) return;
    this.lastDir = dir;
    this.lastSent = now;
    const press = changed ? this.predictor.addInput(dir, now) : { k: this.predictor.seq };
    this.send({ t: 'input', d: dir, r: this.hud.roundNo, ...press });
  }

  // The round trip to the server is measured with a ping every couple of seconds.
  private sendPing(): void {
    const now = this.now();
    if (!this.send || now - this.lastPing < PING_EVERY_MS) return;
    this.lastPing = now;
    // The figures let the server log how connections do (SECURITY.md).
    const [rtt, gap] = [Math.round(this.predictor.rtt), Math.round(this.worstGap)];
    this.worstGap = 0;
    this.send({ t: 'ping', c: now, rtt, gap });
  }

  // Keep the "weak connection" sign up to date.
  private checkConnection(): void {
    const now = this.now();
    const expecting = this.state === 'playing' || this.state === 'countdown';
    const waited = expecting && now - this.lastNews > WEAK_GAP_MS;
    if (waited || this.predictor.rtt > WEAK_ROUND_TRIP_MS) this.weakUntil = now + WEAK_FOR_MS;
    const weak = now < this.weakUntil;
    if (weak === this.weak) return;
    this.weak = weak;
    this.publish();
  }

  onlinePong(m: PongMessage): void {
    this.predictor.addRttSample(this.now() - m.c);
  }

  // Every living head drawn at the same moment: ours where it will be once our
  // input reaches the server, the others moved on by the same time. Empty to
  // draw them where the server last saw them. See prediction.ts.
  predictedHeads(): DrawnHead[] {
    const { view } = this;
    if (this.mode !== 'online' || this.state !== 'playing' || !view) return [];
    return this.predictor.predictAll(this.now()).flatMap((guess) => {
      const p = view.players[guess.id];
      if (!p?.alive) return [];
      // No trail lately means a gap or the ghost effect: then the way there stays empty too.
      return [{ ...guess, r: p.r, trail: (this.trailAge.get(guess.id) ?? Infinity) <= 1 }];
    });
  }

  // Our own predicted head only, or null.
  predictedHead(): DrawnHead | null {
    return this.predictedHeads().find((h) => h.id === this.myIndex) ?? null;
  }

  // ---------- Shared ----------

  private showCount(left: number): void {
    const n = Math.ceil(left / COUNT_STEP);
    if (n === this.count || n <= 0) return;
    this.count = n;
    this.sfx.tick();
    this.publish();
  }

  // Round is over. winner and champion are player indexes, or -1.
  private finishRound(winner: number, champion: number, rounds: number): void {
    this.count = 0;
    if (champion >= 0) {
      this.state = 'matchEnd';
      this.result = { champion, rounds };
      this.sfx.win();
      const me = this.myPlayer();
      if (me >= 0 && this.onMatchEnd) this.onMatchEnd({ won: champion === me });
    } else {
      this.state = 'roundEnd';
      this.timer = ROUND_BREAK_SECONDS;
      this.banner = { winner };
      this.sfx.round();
    }
    this.publish();
  }

  // The one player this device plays as, or -1: online that is our seat, locally
  // it is the human when there is exactly one (with two on a device, nobody is "me").
  private myPlayer(): number {
    if (this.mode === 'online') return this.myIndex;
    if (!this.setup) return -1;
    const humans = this.setup.players.map((p, i) => (p.human ? i : -1)).filter((i) => i >= 0);
    return humans.length === 1 ? (humans[0] ?? -1) : -1;
  }

  // True when the key is one a player steers with, so the page should not scroll on it.
  isSteeringKey(code: string): boolean {
    if (this.mode === 'online') return [...ARROW_KEYS, ...LETTER_KEYS].includes(code);
    return !!this.setup && this.setup.players.some((p) => p.human && p.keys.includes(code));
  }

  // Called once per animation frame while the game screen is showing.
  frame(dt: number): void {
    if (this.state === 'idle') return;
    if (this.mode === 'online') {
      this.sendInput();
      this.sendPing();
      this.checkConnection();
    } else if (!this.paused) this.stepLocal(dt);
    this.renderer.me = this.myPlayer();
    this.renderer.draw(this.view, {
      dt: this.paused ? 0 : dt,
      intro: this.state === 'countdown',
      names: this.hud.names,
      predicted: this.predictedHeads(),
    });
  }
}
