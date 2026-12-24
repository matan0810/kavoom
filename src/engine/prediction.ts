// Client-side prediction for the heads in an online match.
//
// The problem: the server runs the game. A key press travels to the server,
// the server turns the line, and the picture travels back. Without help, the
// line answers one round trip late (often 60 to 150 ms), which feels heavy.
//
// The fix: every key press is stamped with the simulation step it belongs to:
// the one the server will have reached when the press arrives, plus a little
// slack. The server applies it at exactly that step (worker/src/room.ts), and the
// screen shows that same step now. So the newest server position, moved on to
// that step with the inputs in between, is where the server will have the head.
//
// The other players' heads are moved on to the same step, so every head on the
// screen shows the same moment. Without that, our own head would be a round
// trip ahead of everyone else's, and in a close call we would see ourselves
// pass first while the server, rightly, saw the other player first. Each
// snapshot says what every player is holding; when someone changes their mind,
// a later one corrects the guess, and the head slides to its new place instead
// of jumping. Trails and knockouts are still exactly what the server says: the
// server stays the only referee.
//
// No DOM and no clock in here: every method is given the time, so tests can
// run it with a made-up clock.

import { ARENA, DT, type FxTimes } from '../../shared/config.ts';
import type { Press, SnapshotPlayer, Steering } from '../../shared/protocol.ts';
import { moveHead, type Head } from '../../shared/sim/motion.ts';

const STEP_MS = DT * 1000;
const SLACK_MS = 20; // spare time for a key press that travels slower than usual
const MAX_LEAD_MS = 250; // beyond this the guess is too far ahead to trust
const MAX_STALE_MS = 150; // a server position older than this is not extrapolated further
const INPUTS_KEPT = 40;
const CLOCK_SAMPLES = 120; // about two seconds of snapshots
const SLIDE_MS = 80; // a correction fades out over about this long
const MAX_SLIDE = 40; // a larger correction (open walls, a long silence) is shown at once
const NOTHING_HELD: Steering = { held: 0, seq: 0, queue: [] };

// The newest the server said about one head.
interface HeadState {
  head: Head;
  fx: FxTimes;
  openWalls: number;
  steering: Steering;
  at: number; // our clock, when the server had it there
  step: number;
}

type Point = [x: number, y: number];

export interface PredictedHead extends Head {
  id: number;
  path: Point[]; // the way from the server's position to this place
}

// A server from before steering was sent leaves it out.
export type KnownPlayer = Pick<SnapshotPlayer, 'id' | 'x' | 'y' | 'angle' | 'alive' | 'fx'> & {
  steering?: Steering;
};

export class Predictor {
  rtt = 0; // smoothed round trip to the server in ms; 0 = not measured yet
  seq = 0; // number of our latest key press; the server says which it has
  private inputs: (Press & { seq: number })[] = []; // our recent key presses, oldest first
  private me = -1; // our player, or -1 when only watching
  private heads = new Map<number, HeadState>(); // by player id, see addSnapshot
  private slides = new Map<number, { x: number; y: number; at: number }>(); // corrections still fading out
  private playingSince: number | null = null; // when the first "playing" state of this round arrived
  private clockGaps: number[] = []; // recent (arrival time - server time) values; see serverTimeToLocal

  // A new round: forget the last one's input and positions, keep the measured round trip.
  reset(): void {
    this.inputs = [];
    this.me = -1;
    this.heads = new Map();
    this.slides = new Map();
    this.playingSince = null;
    this.clockGaps = [];
  }

  // One measurement of the round trip, in ms.
  addRttSample(ms: number): void {
    if (!(ms >= 0 && ms < 2000)) return;
    this.rtt = this.rtt ? this.rtt * 0.8 + ms * 0.2 : ms;
  }

  // How far ahead of the newest server time the screen shows, in ms.
  lead(): number {
    return Math.min(this.rtt + SLACK_MS, MAX_LEAD_MS);
  }

  // A new steering direction. Returns what to tell the server about it: its
  // number (k) and, once the clocks are lined up, the step it belongs to (n).
  addInput(dir: number, now: number): { k: number; n?: number } {
    this.seq++;
    let step = this.inputs.at(-1)?.step ?? 0;
    const timed = this.playingSince !== null && this.rtt > 0;
    if (timed) {
      const serverMs = now - Math.min(...this.clockGaps) + this.lead();
      step = Math.max(step, Math.ceil(serverMs / STEP_MS));
    }
    this.inputs.push({ seq: this.seq, step, dir });
    if (this.inputs.length > INPUTS_KEPT) this.inputs.shift();
    return timed ? { k: this.seq, n: step } : { k: this.seq };
  }

  // Messages do not arrive evenly: one comes a little late, the next a little
  // early. Timing the heads by arrival would make them stutter. The server
  // stamps each snapshot with its own clock instead, and the quickest recent
  // delivery tells us how that clock lines up with ours.
  private serverTimeToLocal(serverMs: number, now: number): number {
    this.clockGaps.push(now - serverMs);
    if (this.clockGaps.length > CLOCK_SAMPLES) this.clockGaps.shift();
    return serverMs + Math.min(...this.clockGaps);
  }

  // A snapshot arrived. players: everyone's state as decoded from it ({ id, x,
  // y, angle, alive, fx, steering }). me: our player's id, or -1. openWalls:
  // seconds of open walls left. playing: false during the countdown. serverMs:
  // the server's clock for this snapshot (simulation time in ms).
  addSnapshot(
    players: readonly KnownPlayer[],
    me: number,
    openWalls: number,
    playing: boolean,
    now: number,
    serverMs: number,
  ): void {
    const shown = new Map(this.predictAll(now).map((h) => [h.id, h]));
    this.me = me;
    if (!playing) this.playingSince = null;
    else if (this.playingSince === null) this.playingSince = now;
    const at = playing ? this.serverTimeToLocal(serverMs, now) : now;
    const step = Math.round(serverMs / STEP_MS);
    for (const p of players) {
      if (!p.alive) {
        this.heads.delete(p.id);
        continue;
      }
      const head = { x: p.x, y: p.y, angle: p.angle };
      const steering = p.steering ?? NOTHING_HELD;
      this.heads.set(p.id, { head, fx: p.fx, openWalls, steering, at, step });
    }
    // What this news changed about where each head is right now, to be faded out.
    this.slides.clear();
    for (const h of this.placeAll(now)) {
      const before = shown.get(h.id);
      if (!before) continue;
      const slide = { x: before.x - h.x, y: before.y - h.y, at: now };
      if (Math.hypot(slide.x, slide.y) <= MAX_SLIDE) this.slides.set(h.id, slide);
    }
  }

  // Which way a player steers at each step from `step` on: what the server has
  // them holding, the changes it already knows of, and for our own line the key
  // presses still on their way. One that missed its step takes effect on arrival.
  private turns(id: number, { steering, step }: HeadState): Press[] {
    const turns: Press[] = [{ step, dir: steering.held }, ...steering.queue];
    if (id === this.me) {
      for (const i of this.inputs) {
        if (i.seq > steering.seq) turns.push({ step: Math.max(i.step, step), dir: i.dir });
      }
    }
    return turns;
  }

  // Where each living head is now, corrections and all, or [] when there is
  // nothing to go by (no measurement yet, countdown).
  private placeAll(now: number): PredictedHead[] {
    if (this.playingSince === null || !this.rtt) return [];
    // Ease in over the first moments of a round, so heads do not jump at "go".
    const lead = Math.min(this.lead(), now - this.playingSince);
    return [...this.heads].map(([id, state]) => this.advance(id, state, lead, now));
  }

  // Where to draw each living head now: as placeAll, with the latest correction
  // fading out instead of showing as a jump.
  predictAll(now: number): PredictedHead[] {
    return this.placeAll(now).map((h) => {
      const slide = this.slides.get(h.id);
      if (!slide) return h;
      const left = Math.exp((slide.at - now) / SLIDE_MS);
      const [dx, dy] = [slide.x * left, slide.y * left];
      const last = h.path.length - 1;
      // The way there bends along, so the line stays in one piece.
      const path = h.path.map(([x, y], i): Point => [
        x + dx * (last ? i / last : 1),
        y + dy * (last ? i / last : 1),
      ]);
      return { ...h, x: h.x + dx, y: h.y + dy, path };
    });
  }

  // Our own head only, or null. See predictAll.
  predict(now: number): PredictedHead | null {
    return this.predictAll(now).find((h) => h.id === this.me) ?? null;
  }

  private advance(id: number, state: HeadState, lead: number, now: number): PredictedHead {
    const { head: start, fx, openWalls, at, step } = state;
    const total = (lead + Math.min(now - at, MAX_STALE_MS)) / 1000;
    const turns = this.turns(id, state);
    const head = { ...start };
    const path: Point[] = [[head.x, head.y]];
    let next = 0;
    let dir = 0;
    for (let i = 0; i * DT < total; i++) {
      for (let turn = turns[next]; turn && turn.step <= step + i; turn = turns[++next])
        dir = turn.dir;
      moveHead(head, dir, fx, Math.min(DT, total - i * DT), ARENA, openWalls > 0);
      path.push([head.x, head.y]);
    }
    return { id, ...head, path };
  }
}
