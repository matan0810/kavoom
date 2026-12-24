// Online play over a bad line, end to end: the real room and real predictors, with
// messages that arrive late, unevenly and sometimes all at once. Virtual time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA, BASE, DT, makeRng, type Rng } from '../shared/config.ts';
import { decodeSnapshot } from '../shared/protocol.ts';
import { Room } from '../worker/src/room.ts';
import { Predictor, type PredictedHead } from '../src/engine/prediction.ts';
import { checkServerMessage } from '../shared/protocol.ts';
import { must } from './helpers.ts';

const FRAME = 1000 / 60;
const PLAYERS = 4;

// One direction of an ordered connection (WebSocket): a late message holds up the rest.
interface Quality {
  oneWay: number;
  jitter: number;
  stalls?: [from: number, to: number][];
}

class Line {
  private readonly rng: Rng;
  private readonly net: Quality;
  private readonly waiting: [at: number, text: string][] = [];
  private last = 0;

  constructor(rng: Rng, net: Quality) {
    this.rng = rng;
    this.net = net;
  }
  send(now: number, text: string) {
    let at = now + this.net.oneWay + this.rng() * this.net.jitter;
    for (const [from, to] of this.net.stalls ?? []) if (now >= from && now < to) at += to - now;
    this.last = Math.max(this.last, at);
    this.waiting.push([this.last, text]);
  }
  arrived(now: number) {
    const count = this.waiting.filter(([at]) => at <= now).length;
    return this.waiting.splice(0, count).map(([, text]) => JSON.parse(text));
  }
}

function play(net: Quality, { seconds = 25, seed = 4 } = {}) {
  let now = 0;
  const rng = makeRng(seed);
  const room = new Room('ABCD', seed);
  const players = Array.from({ length: PLAYERS }, (_, i) => {
    const [up, down] = [new Line(rng, net), new Line(rng, net)];
    const predictor = new Predictor();
    predictor.addRttSample(2 * net.oneWay + net.jitter);
    const member = must(room.add(`P${i}`, i, (text) => down.send(now, text)));
    const shown = new Map<number, PredictedHead>();
    return { i, dir: 0, until: 0, beat: 0, shown, predictor, up, down, member };
  });
  room.handle(players[0].member.id, { t: 'set', key: 'powerups', val: 'off' });
  room.handle(players[0].member.id, { t: 'start' });
  // Nobody is knocked out: this is about where heads are, not about who wins.
  const round = must(room.round);
  Object.assign(round, { hitsTrail: () => false, w: 1e9, h: 1e9 });
  round.players.forEach((p, i) =>
    Object.assign(p, { x: 300 + i * 150, y: 200 + i * 90, wrapped: false }),
  );

  const truth: { x: number; y: number }[][] = []; // step -> where every head was
  const step = round.step.bind(room.round);
  round.step = () => {
    truth[round.stepN] = round.players.map(({ x, y }) => ({ x, y }));
    step();
  };
  const drawn: { mine: boolean; id: number; x: number; y: number; step: number }[] = [];
  const jumps: number[] = [];
  let standIns = 0;
  for (; now < seconds * 1000; now += FRAME) {
    for (const p of players) for (const m of p.up.arrived(now)) room.handle(p.member.id, m);
    room.tick(FRAME / 1000);
    assert.equal(room.round, round, 'still the first round');
    if (round.players.some((p) => p.bot)) standIns++;
    for (const p of players) {
      const { predictor } = p;
      for (const m of p.down.arrived(now)) {
        if (!checkServerMessage(m) || m.t !== 's') continue;
        const snap = decodeSnapshot(m);
        predictor.addSnapshot(snap.players, p.i, 0, !snap.countingDown, now, snap.step * DT * 1000);
      }
      if (now >= p.until) {
        // Presses of a person: hold something for a while. Near the edge, turn back.
        const me = predictor.predict(now);
        const x = me ? me.x + Math.cos(me.angle) * 120 : 0;
        const y = me ? me.y + Math.sin(me.angle) * 120 : 0;
        const out = x < 0 || y < 0 || x > ARENA.w || y > ARENA.h;
        const dir = out ? 1 : Math.floor(rng() * 3) - 1;
        p.until = now + (out ? 300 : 120 + rng() * 600);
        if (dir !== p.dir) {
          p.dir = dir;
          p.beat = now;
          const press = predictor.addInput(dir, now);
          p.up.send(now, JSON.stringify({ t: 'input', d: dir, r: 1, ...press }));
        }
      }
      if (now - p.beat >= 200) {
        p.beat = now;
        p.up.send(now, JSON.stringify({ t: 'input', d: p.dir, r: 1, k: predictor.seq }));
      }
      const since = predictor['playingSince'];
      if (since === null || now - since < 1000) continue;
      const at = now - Math.min(...predictor['clockGaps']) + predictor.lead();
      for (const h of predictor.predictAll(now)) {
        const last = p.shown.get(h.id);
        p.shown.set(h.id, h);
        drawn.push({ mine: h.id === p.i, id: h.id, x: h.x, y: h.y, step: at / (DT * 1000) });
        const even = (BASE.speed * FRAME) / 1000;
        if (last) jumps.push(Math.abs(Math.hypot(h.x - last.x, h.y - last.y) - even));
      }
    }
  }
  const errors = (mine: boolean) =>
    drawn
      .filter((d) => d.mine === mine && truth[Math.ceil(d.step)])
      .map((d) => {
        const [a, b] = [truth[Math.floor(d.step)][d.id], truth[Math.ceil(d.step)][d.id]];
        const f = d.step % 1;
        return Math.hypot(d.x - a.x - (b.x - a.x) * f, d.y - a.y - (b.y - a.y) * f);
      })
      .sort((x, y) => x - y);
  return {
    mine: errors(true),
    others: errors(false),
    jumps: jumps.filter((j) => j > 3).length,
    frames: jumps.length,
    standIns,
    net: room.takeNetFigures(),
  };
}
const at = (sorted: number[], share: number) => sorted[Math.floor((sorted.length - 1) * share)];

test('over a mobile connection, your own line goes exactly where you steered it', () => {
  const r = play({ oneWay: 40, jitter: 15 });
  assert.ok(r.mine.length > 3000);
  assert.ok(at(r.mine, 0.99) < 0.5, `own head within ${at(r.mine, 0.99).toFixed(2)} of the truth`);
  assert.ok(at(r.others, 0.95) < BASE.radius * 2, `others: ${at(r.others, 0.95).toFixed(2)}`);
  assert.equal(r.jumps, 0, `no head jumps in ${r.frames} drawn heads`);
  assert.equal(r.standIns, 0, 'nobody is taken for lost');
  assert.ok(r.net.presses > 50 && r.net.latePresses === 0);
});

test('short breaks in the connection are ridden out without a stand-in', () => {
  const stalls = [6000, 11000, 17000].map((t): [number, number] => [t, t + 250]);
  const r = play({ oneWay: 45, jitter: 20, stalls });
  assert.equal(r.standIns, 0);
  assert.ok(at(r.mine, 0.95) < BASE.radius, `own head: ${at(r.mine, 0.95).toFixed(2)}`);
  assert.ok(r.jumps / r.frames < 0.005, `${r.jumps} jumps in ${r.frames} drawn heads`);
});

test('a long break hands the line to a bot, and back', () => {
  const r = play({ oneWay: 40, jitter: 10, stalls: [[8000, 10000]] });
  const seconds = r.standIns / 60;
  assert.ok(seconds > 1 && seconds < 2, `a bot steered for ${seconds.toFixed(1)} s`);
});
