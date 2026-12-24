import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA, BASE, DT, makeRng, type FxTimes } from '../shared/config.ts';
import type { Press } from '../shared/protocol.ts';
import { Round } from '../shared/sim/round.ts';
import { moveHead, speedAndTurn, type Head } from '../shared/sim/motion.ts';
import { Predictor, type KnownPlayer } from '../src/engine/prediction.ts';
import { must } from './helpers.ts';

const noFx: FxTimes = { fast: 0, slow: 0, thin: 0, thick: 0, ghost: 0, reverse: 0 };
const SLACK_MS = 20; // as in prediction.ts
interface At {
  x: number;
  y: number;
}
const dist = (a: At, b: At) => Math.hypot(a.x - b.x, a.y - b.y);

// One snapshot holding only our own head (player 0).
function addServerState(
  predictor: Predictor,
  head: Head,
  fx: FxTimes,
  openWalls: number,
  playing: boolean,
  now: number,
  serverMs: number,
) {
  const me = { id: 0, ...head, alive: true, fx };
  predictor.addSnapshot([me], 0, openWalls, playing, now, serverMs);
}

function soloRound() {
  const round = new Round({
    w: ARENA.w,
    h: ARENA.h,
    players: [{ bot: null }, { bot: null }],
    rng: makeRng(3),
    powerups: false,
    hooks: {},
  });
  Object.assign(round.players[0], { x: 400, y: 360, angle: 0 });
  Object.assign(round.players[1], { x: 100, y: 100, angle: 0 }); // out of the way
  return round;
}

test('moveHead moves a head exactly as the round does, turns and effects included', () => {
  for (const fx of [{}, { fast: 9 }, { slow: 9 }, { reverse: 9 }]) {
    const round = soloRound();
    const p = round.players[0];
    Object.assign(p.fx, fx);
    const head = { x: p.x, y: p.y, angle: p.angle };
    for (let i = 0; i < 200; i++) {
      p.input = i < 60 ? 1 : i < 120 ? -1 : 0;
      moveHead(head, p.input, p.fx, DT, ARENA, false);
      round.step();
    }
    assert.ok(dist(head, p) < 1e-6 && Math.abs(head.angle - p.angle) < 1e-9, JSON.stringify(fx));
  }
});

test('open walls bring the head back on the other side', () => {
  const head = { x: ARENA.w - 0.1, y: 5, angle: 0 };
  moveHead(head, 0, noFx, 0.1, ARENA, true);
  assert.ok(head.x < 20);
  assert.equal(speedAndTurn(noFx).speed, BASE.speed);
});

test('nothing is predicted before the round trip is known or during the countdown', () => {
  const p = new Predictor();
  addServerState(p, { x: 1, y: 1, angle: 0 }, noFx, 0, true, 1000, 1000);
  assert.equal(p.predict(1010), null, 'round trip not measured');
  p.addRttSample(100);
  p.reset();
  addServerState(p, { x: 1, y: 1, angle: 0 }, noFx, 0, false, 1000, 1000);
  assert.equal(p.predict(1010), null, 'countdown');
  assert.equal(new Predictor().predict(5), null);
});

test('going straight, the head is drawn one round trip (plus the age of the news) ahead', () => {
  const p = new Predictor();
  p.addRttSample(100);
  addServerState(p, { x: 500, y: 300, angle: 0 }, noFx, 0, true, 0, 0);
  addServerState(p, { x: 600, y: 300, angle: 0 }, noFx, 0, true, 1000, 1000);
  const guess = must(p.predict(1010));
  const lead = (100 + SLACK_MS + 10) / 1000;
  assert.ok(Math.abs(guess.x - (600 + BASE.speed * lead)) < 0.01);
  assert.equal(guess.y, 300);
  assert.deepEqual(guess.path[0], [600, 300]);
  assert.ok(guess.path.length > 5);
});

test('the lead eases in at the start of a round and is capped on a terrible connection', () => {
  const p = new Predictor();
  p.addRttSample(100);
  addServerState(p, { x: 500, y: 300, angle: 0 }, noFx, 0, true, 1000, 1000);
  assert.equal(must(p.predict(1000)).x, 500, 'no jump at "go"');

  const slow = new Predictor();
  slow.addRttSample(1500);
  addServerState(slow, { x: 500, y: 300, angle: 0 }, noFx, 0, true, 0, 0);
  addServerState(slow, { x: 500, y: 300, angle: 0 }, noFx, 0, true, 5000, 5000);
  slow['slides'].clear();
  assert.ok(Math.abs(must(slow.predict(5000)).x - (500 + BASE.speed * 0.25)) < 0.01);
  // The server went quiet: the guess stops growing instead of running off.
  assert.ok(must(slow.predict(9000)).x - 500 < BASE.speed * 0.45);
});

test('bad round trip samples are ignored and good ones are smoothed', () => {
  const p = new Predictor();
  for (const bad of [-5, NaN, 5000]) p.addRttSample(bad);
  assert.equal(p.rtt, 0);
  p.addRttSample(100);
  p.addRttSample(200);
  assert.ok(Math.abs(p.rtt - 120) < 1e-9);
});

const other = (
  id: number,
  x: number,
  y: number,
  angle: number,
  extra: Partial<KnownPlayer> = {},
): KnownPlayer => ({
  id,
  x,
  y,
  angle,
  alive: true,
  fx: noFx,
  ...extra,
});

const holding = (held: number, queue: Press[] = [], seq = 0) => ({
  steering: { held, seq, queue },
});

test("another player's head follows what the server says they hold, and will press next", () => {
  const p = new Predictor();
  p.addRttSample(100);
  p.addSnapshot([other(1, 400, 300, 0)], 0, 0, true, 0, 0);
  // At step 120 they hold right; the server already has a release for step 126.
  const steering = holding(1, [{ step: 126, dir: 0 }]);
  p.addSnapshot([other(1, 505, 300, 0, steering)], 0, 0, true, 1000, 1000);
  p['slides'].clear();
  const guess = must(p.predictAll(1010).find((h) => h.id === 1));
  const expected = { x: 505, y: 300, angle: 0 };
  const total = (100 + SLACK_MS + 10) / 1000;
  for (let i = 0; i * DT < total; i++)
    moveHead(expected, i < 6 ? 1 : 0, noFx, Math.min(DT, total - i * DT), ARENA, false);
  assert.ok(dist(guess, expected) < 1e-6 && Math.abs(guess.angle - expected.angle) < 1e-9);
});

test('a correction slides in: no jump when the news comes, gone soon after', () => {
  const p = new Predictor();
  p.addRttSample(100);
  p.addSnapshot([other(1, 400, 300, 0)], 0, 0, true, 0, 0);
  p.addSnapshot([other(1, 500, 300, 0)], 0, 0, true, 1000, 1000);
  const [before] = p.predictAll(1050);
  // They turned out to be somewhere else than their last state led us to think.
  p.addSnapshot([other(1, 505, 312, 0)], 0, 0, true, 1050, 1050);
  const [after] = p.predictAll(1050);
  assert.ok(dist(before, after) < 1e-9, 'nothing jumps');
  assert.deepEqual(after.path[0], [505, 312], 'the line still starts at the real trail');
  const [x, y] = must(after.path.at(-1));
  assert.ok(dist({ x, y }, after) < 1e-9);
  assert.ok(Math.abs(p.predictAll(1450)[0].y - 312) < 0.1, 'and it ends up in the right place');
  // Coming back through an open wall is no slide across the arena.
  p.addSnapshot([other(1, 5, 312, 0)], 0, 0, true, 1500, 1500);
  assert.ok(p.predictAll(1500)[0].x < 60);
});

test('a key press names the step it lands on, never an earlier one than the last', () => {
  const p = new Predictor();
  assert.deepEqual(p.addInput(1, 0), { k: 1 }, 'no clock yet: it counts on arrival');
  p.addRttSample(100);
  p.addSnapshot([other(0, 400, 300, 0)], 0, 0, true, 1050, 1000);
  const press = p.addInput(-1, 1060); // server time 1010 now, 1130 when it is due
  assert.deepEqual(press, { k: 2, n: Math.ceil((1010 + 100 + SLACK_MS) / (DT * 1000)) });
  p.rtt = 20;
  assert.equal(p.addInput(0, 1061).n, press.n);
});

test('every head is moved on by the same time, so they show the same moment', () => {
  const p = new Predictor();
  p.addRttSample(80);
  p.addSnapshot([other(0, 100, 100, 0), other(1, 300, 300, Math.PI / 2)], 0, 0, true, 0, 0);
  p.addSnapshot([other(0, 110, 100, 0), other(1, 300, 310, Math.PI / 2)], 0, 0, true, 100, 100);
  const [mine, theirs] = p.predictAll(110);
  assert.ok(
    Math.abs(mine.x - 110 - (theirs.y - 310)) < 1e-9,
    'the same distance along their headings',
  );
  assert.equal(must(p.predict(110)).id, 0);
});

test('a player knocked out is no longer predicted, and a watcher sees everyone moved on', () => {
  const p = new Predictor();
  p.addRttSample(80);
  p.addSnapshot([other(0, 100, 100, 0), other(1, 300, 300, 0)], -1, 0, true, 0, 0);
  assert.deepEqual(
    p.predictAll(10).map((h) => h.id),
    [0, 1],
  );
  assert.equal(p.predict(10), null, 'a watcher has no head of their own');
  p.addSnapshot(
    [other(0, 110, 100, 0), other(1, 300, 300, 0, { alive: false })],
    -1,
    0,
    true,
    100,
    100,
  );
  assert.deepEqual(
    p.predictAll(110).map((h) => h.id),
    [0],
  );
});

test('with reversed keys, a held key turns the other way, as on the server', () => {
  const p = new Predictor();
  p.addRttSample(100);
  const fx = { ...noFx, reverse: 3 };
  p.addSnapshot([other(1, 500, 300, 0, { fx })], 0, 0, true, 0, 0);
  p.addSnapshot([other(1, 505, 300, 0, { fx, ...holding(-1) })], 0, 0, true, 50, 50);
  assert.ok(p.predictAll(60)[0].angle > 0);
});
