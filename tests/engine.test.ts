// The match state machine (src/engine/game.ts) without a browser: a stub canvas
// and silent sound stand in for the real ones.

import test from 'node:test';
import assert from 'node:assert/strict';
import type { KeyPair } from '../shared/config.ts';
import type { ClientMessage, RoundMessage, SnapshotMessage } from '../shared/protocol.ts';
import type { Game as GameClass, LocalPlayer, LocalSetup } from '../src/engine/game.ts';
import { must, setGlobals } from './helpers.ts';

const ctx = () => new Proxy({}, { get: () => () => {}, set: () => true }); // accepts any drawing call
setGlobals({
  window: { devicePixelRatio: 1 },
  document: { createElement: () => ({ width: 0, height: 0, getContext: ctx }) },
});

const { Game, FAST_FORWARD } = await import('../src/engine/game.ts');

const nothing = () => {};
const quiet = {
  tick: nothing,
  go: nothing,
  death: nothing,
  pickup: nothing,
  clear: nothing,
  round: nothing,
  win: nothing,
};
function makeInput() {
  const input = {
    dir: 0,
    pad: 0,
    keys: () => input.dir,
    touchDir: () => 0,
    padDir: () => input.pad,
  };
  return input;
}
const NO_KEYS: KeyPair = ['', ''];
const bots = (n: number): LocalPlayer[] =>
  Array.from({ length: n }, (_, i) => ({
    name: `B${i}`,
    color: '#fff',
    human: false,
    keys: NO_KEYS,
  }));
const setup = (players: LocalPlayer[], extra: Partial<LocalSetup> = {}): LocalSetup => ({
  players,
  botLevel: 'medium',
  powerups: false,
  target: 5,
  lead: 2,
  ...extra,
});

// Advance the game by `seconds` of frames. Returns the number of frames used.
function run(game: GameClass, seconds: number, dt = 0.05) {
  let frames = 0;
  for (let t = 0; t < seconds; t += dt, frames++) game.frame(dt);
  return frames;
}

test('a new local match counts down, then plays', () => {
  const game = new Game({ input: makeInput(), sfx: quiet });
  assert.equal(game.ui.state, 'idle');
  game.startLocal(
    setup([{ name: 'Ann', color: '#f00', human: true, keys: ['KeyA', 'KeyD'] }, ...bots(2)]),
  );
  assert.equal(game.ui.state, 'countdown');
  assert.equal(game.ui.mode, 'local');
  assert.deepEqual(
    game.ui.players.map((p) => p.name),
    ['Ann', 'B0', 'B1'],
  );
  assert.deepEqual(game.ui.padOwners, [0], 'only the human gets touch buttons');
  assert.equal(game.ui.roundNo, 1);
  run(game, 1);
  assert.ok(game.ui.count >= 1 && game.ui.count <= 3, 'a countdown number is showing');
  run(game, 2);
  assert.equal(game.ui.state, 'playing');
  assert.equal(game.ui.count, 0);
});

const ann: LocalPlayer = { name: 'Ann', color: '#f00', human: true, keys: ['KeyA', 'KeyD'] };
// Drive a player into the wall on the next step.
const crash = (game: GameClass, id: number) => (must(game['round']).players[id].x = -50);

test('once every human is out, bots finish the round faster', () => {
  const game = new Game({ input: makeInput(), sfx: quiet });
  game.startLocal(setup([ann, ...bots(3)]));
  run(game, 3);
  let before = must(game['round']).time;
  game.frame(0.1);
  assert.ok(
    Math.abs(must(game['round']).time - before - 0.1) < 0.02,
    'normal speed while Ann plays',
  );
  assert.equal(game.ui.fast, false);
  crash(game, 0);
  game.frame(0.02);
  assert.equal(game.ui.fast, true);
  before = must(game['round']).time;
  game.frame(0.1);
  assert.ok(Math.abs(must(game['round']).time - before - 0.1 * FAST_FORWARD) < 0.02);
  for (let i = 0; i < 5000 && game.ui.state === 'playing'; i++) game.frame(0.05);
  assert.equal(game.ui.fast, false, 'over with the round');
  run(game, 6);
  assert.equal(game.ui.fast, false, 'and the next round is at normal speed');
});

test('no fast forward while a second human still plays, or in a match of bots only', () => {
  const two = new Game({ input: makeInput(), sfx: quiet });
  two.startLocal(setup([ann, { ...ann, name: 'Ben' }, ...bots(2)]));
  run(two, 3);
  crash(two, 0);
  two.frame(0.02);
  assert.equal(must(two['round']).players[0].alive, false);
  assert.equal(two.ui.fast, false);
  assert.equal(two.ui.outPlace, 0, 'two people on the device: nobody is "you"');
  const none = new Game({ input: makeInput(), sfx: quiet });
  none.startLocal(setup(bots(3)));
  run(none, 3);
  crash(none, 0);
  none.frame(0.02);
  assert.equal(none.ui.fast, false);
});

test('your place is where you went out, and stays when others follow', () => {
  const game = new Game({ input: makeInput(), sfx: quiet });
  game.startLocal(setup([ann, ...bots(4)]));
  assert.equal(game.ui.me, 0);
  run(game, 3);
  assert.equal(game.ui.outPlace, 0);
  crash(game, 1);
  game.frame(0.02);
  crash(game, 0);
  game.frame(0.02);
  assert.equal(game.ui.outPlace, must(game['round']).aliveCount + 1);
  const place = game.ui.outPlace;
  crash(game, 2);
  game.frame(0.02);
  assert.equal(game.ui.outPlace, place);
  game.startRound();
  assert.equal(game.ui.outPlace, 0, 'a new round starts clean');
});

test('fewer than two players do not start a match', () => {
  const game = new Game({ input: makeInput(), sfx: quiet });
  game.startLocal(setup(bots(1)));
  assert.equal(game.ui.state, 'idle');
});

test('pausing freezes the round and resuming continues it', () => {
  const game = new Game({ input: makeInput(), sfx: quiet });
  game.startLocal(setup(bots(3)));
  run(game, 3);
  const x = must(game['round']).players[0].x;
  game.pause();
  assert.equal(game.ui.paused, true);
  run(game, 2);
  assert.equal(must(game['round']).players[0].x, x, 'nothing moved while paused');
  game.resume();
  assert.equal(game.ui.paused, false);
  run(game, 0.5);
  assert.notEqual(must(game['round']).players[0].x, x);
});

test('a human steers with keys and with the touch buttons', () => {
  const input = makeInput();
  const game = new Game({ input, sfx: quiet });
  game.startLocal(
    setup([{ name: 'Ann', color: '#f00', human: true, keys: ['KeyA', 'KeyD'] }, ...bots(1)]),
  );
  run(game, 3);
  input.dir = 1;
  game.frame(0.05);
  assert.equal(must(game['round']).players[0].input, 1);
  input.dir = 0;
  input.pad = -1;
  game.frame(0.05);
  assert.equal(must(game['round']).players[0].input, -1);
});

test('a bot-only match runs round after round to a winner, and a rematch starts clean', () => {
  const game = new Game({ input: makeInput(), sfx: quiet });
  game.startLocal(setup(bots(2)));
  const seen = new Set();
  for (let i = 0; i < 40000 && game.ui.state !== 'matchEnd'; i++) {
    game.frame(0.1);
    seen.add(game.ui.state);
  }
  assert.equal(game.ui.state, 'matchEnd');
  assert.ok(seen.has('roundEnd'), 'there were round breaks on the way');
  const { champion, rounds } = must(game.ui.result);
  assert.ok(champion === 0 || champion === 1);
  assert.ok(rounds >= 5, 'a short match is at least 5 rounds');
  const scores = game.ui.players.map((p) => p.score);
  assert.ok(
    scores[champion] >= 5 && scores[champion] - scores[1 - champion] >= 2,
    'target reached with a lead of 2',
  );

  game.rematch();
  assert.equal(game.ui.state, 'countdown');
  assert.deepEqual(
    game.ui.players.map((p) => p.score),
    [0, 0],
  );
  assert.equal(game.ui.result, null);
  game.stop();
  assert.equal(game.ui.state, 'idle');
});

test('a round end shows the winner in the banner, then the next round starts', () => {
  const game = new Game({ input: makeInput(), sfx: quiet });
  game.startLocal(setup(bots(3)));
  for (let i = 0; i < 20000 && game.ui.state !== 'roundEnd'; i++) game.frame(0.1);
  assert.equal(game.ui.state, 'roundEnd');
  assert.ok(game.ui.banner && 'winner' in game.ui.banner);
  assert.equal(game.ui.roundNo, 1);
  run(game, 3);
  assert.equal(game.ui.state, 'countdown');
  assert.equal(game.ui.roundNo, 2);
  assert.equal(game.ui.banner, null);
});

test('the pause button is a local-only thing', () => {
  const game = new Game({ input: makeInput(), sfx: quiet });
  assert.equal(game.canPause(), false, 'not while idle');
  game.startLocal(setup(bots(2)));
  assert.equal(game.canPause(), true);
  game.onlineRound(roundMsg(), 7);
  assert.equal(game.canPause(), false, 'not online: the server keeps running');
});

// ---------- online ----------

function roundMsg(extra: Partial<RoundMessage> = {}): RoundMessage {
  return {
    t: 'round',
    order: [7, 9],
    names: ['Me', 'Them'],
    colors: [0, 5],
    scores: [0, 0],
    target: 5,
    roundNo: 1,
    segs: [],
    ...extra,
  };
}
const player = (x: number, y: number, alive = 1): SnapshotMessage['p'][number] => [
  x,
  y,
  0,
  alive,
  3,
  0,
];
const snap = (extra: Partial<SnapshotMessage> = {}): SnapshotMessage => ({
  t: 's',
  ph: 'p',
  cd: 0,
  p: [player(100, 100), player(300, 200)],
  it: [],
  wr: 0,
  g: [],
  e: [],
  pts: [0, 0],
  n: 0,
  ...extra,
});

test("an online round finds this device's player and follows the server's snapshots", () => {
  const sent: ClientMessage[] = [];
  const input = makeInput();
  const game = new Game({ input, sfx: quiet });
  game.send = (m) => sent.push(m);
  game.onlineRound(roundMsg(), 9);
  assert.equal(game.ui.mode, 'online');
  assert.equal(game['myIndex'], 1);
  assert.deepEqual(game.ui.padOwners, [1]);
  assert.deepEqual(
    game.ui.players.map((p) => p.name),
    ['Me', 'Them'],
  );

  game.onlineSnapshot(snap({ ph: 'c', cd: 2 }));
  assert.equal(game.ui.state, 'countdown');
  assert.equal(game.ui.count, 3);
  game.onlineSnapshot(snap({ ph: 'p' }));
  assert.equal(game.ui.state, 'playing');
  assert.equal(must(game['view']).players.length, 2);

  // Input is sent when it changes (and now and then as a sign of life, tested below).
  input.dir = -1;
  game.frame(0.016);
  game.frame(0.016);
  input.dir = 0;
  game.frame(0.016);
  assert.deepEqual(
    sent.filter((m) => m.t === 'input'),
    [
      { t: 'input', d: -1, r: 1, k: 1 },
      { t: 'input', d: 0, r: 1, k: 2 },
    ],
  );
  assert.equal(sent.filter((m) => m.t === 'ping').length, 1, 'one ping to measure the round trip');
});

test('an online knockout strikes the player out of the scoreboard', () => {
  const game = new Game({ input: makeInput(), sfx: quiet });
  game.onlineRound(roundMsg(), 7);
  game.onlineSnapshot(snap());
  game.onlineSnapshot(
    snap({ p: [player(100, 100), player(300, 200, 0)], e: [['d', 1, 300, 200]], pts: [1, 0] }),
  );
  assert.equal(game.ui.players[1].out, true);
  assert.equal(game.ui.players[0].score, 1, 'a live point counts at once');
});

test('online, your place shows when you go out and the round keeps its speed', () => {
  const game = new Game({ input: makeInput(), sfx: quiet });
  const three = { order: [7, 9, 11], names: ['A', 'B', 'C'], colors: [0, 1, 2], scores: [0, 0, 0] };
  const at = (alive: number[]) => ({
    p: alive.map((a, i) => player(100 * (i + 1), 100, a)),
    pts: [0, 0, 0],
  });
  game.onlineRound(roundMsg(three), 9);
  game.onlineSnapshot(snap(at([1, 1, 1])));
  assert.equal(game.ui.me, 1);
  assert.equal(game.ui.outPlace, 0);
  game.onlineSnapshot(snap({ ...at([1, 0, 1]), e: [['d', 1, 200, 100]] }));
  assert.equal(game.ui.outPlace, 3);
  assert.equal(game.ui.fast, false);
  game.onlineRound(roundMsg(three), 9);
  assert.equal(game.ui.outPlace, 0);
});

test('online round and match ends', () => {
  const game = new Game({ input: makeInput(), sfx: quiet });
  game.onlineRound(roundMsg(), 7);
  game.onlineSnapshot(snap());
  game.onlineRoundEnd({ t: 'roundEnd', winner: 0, scores: [1, 0], champion: -1, rounds: 1 });
  assert.equal(game.ui.state, 'roundEnd');
  assert.equal(must(game.ui.banner).winner, 0);
  game.onlineSnapshot(snap()); // late snapshots do not undo the banner
  assert.equal(game.ui.state, 'roundEnd');

  game.onlineRound(roundMsg({ roundNo: 6, scores: [4, 1] }), 7);
  game.onlineRoundEnd({ t: 'roundEnd', winner: 0, scores: [5, 1], champion: 0, rounds: 6 });
  assert.equal(game.ui.state, 'matchEnd');
  assert.deepEqual(game.ui.result, { champion: 0, rounds: 6 });
  game.stop();
  assert.equal(game.ui.state, 'idle');
});

test('an online player who joins mid-round without a seat gets no touch buttons', () => {
  const game = new Game({ input: makeInput(), sfx: quiet });
  game.onlineRound(roundMsg(), 42); // not in the order
  assert.equal(game['myIndex'], -1);
  assert.deepEqual(game.ui.padOwners, []);
});

test('listeners hear about changes and can unsubscribe', () => {
  const game = new Game({ input: makeInput(), sfx: quiet });
  let heard = 0;
  const off = game.subscribe(() => heard++);
  game.startLocal(setup(bots(2)));
  assert.ok(heard > 0);
  off();
  const before = heard;
  game.stop();
  assert.equal(heard, before);
});

test('a knockout buzzes only for a human on this device', () => {
  let buzz = 0;
  const haptics = { knockout: () => buzz++ };
  const game = new Game({ input: makeInput(), sfx: quiet, haptics });
  game.onlineRound(roundMsg(), 7); // we are player 0
  game.onlineSnapshot(snap());
  game.onlineSnapshot(snap({ e: [['d', 1, 300, 200]] }));
  assert.equal(buzz, 0, 'a rival going out is not our buzz');
  game.onlineSnapshot(snap({ e: [['d', 0, 100, 100]] }));
  assert.equal(buzz, 1);

  const local = new Game({ input: makeInput(), sfx: quiet, haptics });
  local.startLocal(setup(bots(2)));
  for (let i = 0; i < 20000 && local.ui.state !== 'roundEnd'; i++) local.frame(0.1);
  assert.equal(buzz, 1, 'bots never buzz');
});

test('a finished match is reported once, with whether this device won', () => {
  const ends: { won: boolean }[] = [];
  const game = new Game({ input: makeInput(), sfx: quiet });
  game.onMatchEnd = (r) => ends.push(r);
  game.onlineRound(roundMsg(), 9); // we are player 1
  game.onlineRoundEnd({ t: 'roundEnd', winner: 0, scores: [1, 0], champion: -1, rounds: 1 });
  assert.deepEqual(ends, [], 'a round is not a match');
  game.onlineRoundEnd({ t: 'roundEnd', winner: 0, scores: [5, 1], champion: 0, rounds: 6 });
  assert.deepEqual(ends, [{ won: false }]);

  // Locally there is a "me" only when exactly one human plays.
  const solo = new Game({ input: makeInput(), sfx: quiet });
  solo.startLocal(setup([{ name: 'Ann', color: '#f00', human: true, keys: NO_KEYS }, ...bots(1)]));
  assert.equal(solo['myPlayer'](), 0);
  const two = new Game({ input: makeInput(), sfx: quiet });
  const human = (name: string) => ({ name, color: '#f00', human: true, keys: NO_KEYS });
  two.startLocal(setup([human('A'), human('B')]));
  assert.equal(two['myPlayer'](), -1);
  const none = new Game({ input: makeInput(), sfx: quiet });
  none.startLocal(setup(bots(2)));
  assert.equal(none['myPlayer'](), -1);
});

test('online, our own head is drawn ahead of the server once the round trip is known', () => {
  let clock = 1000;
  const sent: ClientMessage[] = [];
  const game = new Game({ input: makeInput(), sfx: quiet, now: () => clock });
  game.send = (m) => sent.push(m);
  game.onlineRound(roundMsg(), 7); // we are player 0
  game.onlineSnapshot(snap());
  game.frame(0.016);
  assert.equal(game.predictedHead(), null, 'no measurement yet: drawn where the server says');

  const ping = must(sent.find((m) => m.t === 'ping'));
  clock += 80;
  game.onlinePong({ t: 'pong', c: ping.c });
  clock += 500;
  game.onlineSnapshot(snap({ n: 70, g: [[0, 99, 100, 100, 100, 3]] })); // 70 steps = 583 ms later
  game['predictor']['slides'].clear(); // this server's line stood still: not the point here
  const head = must(game.predictedHead());
  assert.ok(head.x > 100 + 5 && head.x < 100 + 20, 'about a round trip ahead along its heading');
  assert.equal(head.id, 0);
  assert.equal(head.trail, true);

  // In a gap (no trail from the server for a while) the stretch to the head stays empty.
  game.onlineSnapshot(snap({ n: 70 }));
  game.onlineSnapshot(snap({ n: 70 }));
  assert.equal(must(game.predictedHead()).trail, false);

  // Knocked out, or only watching: nothing to predict.
  game.onlineSnapshot(snap({ p: [player(100, 100, 0), player(300, 200)] }));
  assert.equal(game.predictedHead(), null);
});

test('a local match is played to the target and lead it was given', () => {
  const game = new Game({ input: makeInput(), sfx: quiet });
  game.startLocal(setup(bots(2), { target: 3, lead: 1 }));
  assert.equal(game.ui.target, 3);
  assert.equal(game.ui.lead, 1);
  for (let i = 0; i < 40000 && game.ui.state !== 'matchEnd'; i++) game.frame(0.1);
  const scores = game.ui.players.map((p) => p.score);
  const top = Math.max(...scores);
  assert.ok(top >= 3 && top - Math.min(...scores) >= 1);
});

test('an online round takes its lead from the server, and 2 from an older one', () => {
  const game = new Game({ input: makeInput(), sfx: quiet });
  game.onlineRound(roundMsg({ lead: 1 }), 7);
  assert.equal(game.ui.lead, 1);
  game.onlineRound(roundMsg(), 7);
  assert.equal(game.ui.lead, 2);
});

test('online, a held key is repeated as a sign of life and a change names its step', () => {
  let clock = 1000;
  const sent: ClientMessage[] = [];
  const input = makeInput();
  const game = new Game({ input, sfx: quiet, now: () => clock });
  game.send = (m) => sent.push(m);
  game.onlineRound(roundMsg(), 7);
  game.onlinePong({ t: 'pong', c: clock - 80 });
  game.onlineSnapshot(snap({ n: 60 }));
  const inputs = () => sent.filter((m) => m.t === 'input');
  input.dir = 1;
  game.frame(0.016);
  assert.deepEqual(inputs(), [{ t: 'input', d: 1, r: 1, k: 1, n: 72 }]);
  for (let i = 0; i < 30; i++) {
    clock += 10;
    game.frame(0.01);
  }
  assert.deepEqual(inputs().at(-1), { t: 'input', d: 1, r: 1, k: 1 });
  assert.equal(inputs().length, 2, 'five a second, not one every frame');
});

test('online, the weak connection sign comes on in a silence and goes off after a while', () => {
  let clock = 1000;
  const game = new Game({ input: makeInput(), sfx: quiet, now: () => clock });
  const sent: ClientMessage[] = [];
  game.send = (m) => sent.push(m);
  game.onlineRound(roundMsg(), 7);
  const go = (ms: number, news: boolean) => {
    for (let i = 0; i < ms / 20; i++) {
      clock += 20;
      if (news) game.onlineSnapshot(snap());
      game.frame(0.02);
    }
  };
  go(500, true);
  assert.equal(game.ui.weak, false);
  go(400, false);
  assert.equal(game.ui.weak, true);
  go(1000, true);
  assert.equal(game.ui.weak, true, 'no flicker');
  go(2500, true);
  assert.equal(game.ui.weak, false);
  assert.ok(Math.max(...sent.filter((m) => m.t === 'ping').map((m) => m.gap ?? 0)) >= 400);
  game.onlineRoundEnd({ t: 'roundEnd', winner: 0, scores: [1, 0], champion: -1, rounds: 1 });
  go(1500, false);
  assert.equal(game.ui.weak, false, 'no snapshots are due between rounds');
});
