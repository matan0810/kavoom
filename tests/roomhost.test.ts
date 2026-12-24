// One room's connections and limits (worker/src/roomHost.ts), with plain objects standing in
// for WebSockets and a clock the test moves by hand.

import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMITS } from '../shared/limits.ts';
import { RoomHost, type Connection } from '../worker/src/roomHost.ts';
import { Inbox, must } from './helpers.ts';

// A browser as the host sees it, and what the host did to it.
class Client extends Inbox {
  closed: number | null = null;
  link: Connection | null = null;

  say(msg: unknown) {
    must(this.link).message(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }
  hangUp() {
    must(this.link).closed();
  }
}

function setup() {
  const clock = { ms: 1000 };
  const log: string[] = [];
  const reports: [code: string, open: boolean, members: number][] = [];
  const host = new RoomHost({
    now: () => clock.ms,
    log: (line) => log.push(line),
    report: (...args) => reports.push(args),
  });
  // A new connection, or null when the room refuses it.
  const tryConnect = () => {
    const c = new Client();
    c.link = host.connect({ send: c.send, close: (code) => (c.closed = code) });
    return c.link && c;
  };
  const connect = () => must(tryConnect());
  // Move time on in 50 ms steps, ticking, with `each` run at every step.
  const pass = (ms: number, each = () => {}) => {
    for (const end = clock.ms + ms; clock.ms < end;) {
      clock.ms += 50;
      each();
      host.tick();
    }
  };
  const openRoom = (name = 'A', isPublic = false) => {
    assert.ok(host.reserve('ABCD', isPublic));
    const c = connect();
    c.say({ t: isPublic ? 'quick' : 'create', name });
    return c;
  };
  return { host, clock, log, reports, connect, tryConnect, pass, openRoom };
}

test('a reserved code opens a room for its creator, and others join it', () => {
  const { host, connect, openRoom } = setup();
  const a = openRoom();
  assert.equal(a.last('joined').code, 'ABCD');
  const b = connect();
  b.say({ t: 'join', name: 'B' });
  assert.equal(a.last('room').members.length, 2);
  assert.equal(host.reserve('ABCD', false), false, 'the code is taken');
  assert.equal(host.reserve('ABCD', true), false, 'and strangers are not sent to it');
});

test('without a reservation nobody can open a room, only be told there is none', () => {
  for (const t of ['create', 'quick', 'join', 'rejoin']) {
    const { host, connect } = setup();
    const c = connect();
    c.say({ t, token: 'x' });
    assert.deepEqual(c.log, [{ t: 'error', code: 'noroom' }], t);
    assert.equal(c.closed, 1000);
    assert.ok(host.idle, 'nothing is left running');
  }
});

test('a reservation runs out, and does not turn a private room public', () => {
  const { host, clock, connect } = setup();
  host.reserve('ABCD', false);
  const wrong = connect();
  wrong.say({ t: 'quick' });
  assert.equal(wrong.last('error').code, 'noroom');
  clock.ms += LIMITS.reservationMs + 1;
  const late = connect();
  late.say({ t: 'create' });
  assert.equal(late.last('error').code, 'noroom');
  assert.ok(host.reserve('ABCD', true), 'the code is free again');
});

test('"create" in someone else\'s room, and "quick" in a private one, are refused', () => {
  const { connect, openRoom } = setup();
  openRoom();
  for (const t of ['create', 'quick']) {
    const c = connect();
    c.say({ t });
    assert.equal(c.last('error').code, 'noroom', t);
  }
});

test('garbage is ignored and the room still works', () => {
  const { host, connect } = setup();
  host.reserve('ABCD', false);
  const c = connect();
  for (const junk of ['not json', '42', 'null', '[]', '{"t":5}', '{"t":"set","key":"__proto__"}'])
    c.say(junk);
  assert.equal(c.closed, null);
  c.say({ t: 'create', name: { evil: true }, color: 'red' });
  assert.equal(c.last('joined').code, 'ABCD');
  c.say(JSON.stringify({ t: 'set', key: '__proto__', val: 'x' }));
  assert.equal(c.closed, null);
});

test('a message that is too long, not text, or one of too many closes its connection', () => {
  const { connect, openRoom } = setup();
  openRoom();
  const long = connect();
  long.say('x'.repeat(LIMITS.messageBytes + 1));
  assert.equal(long.closed, 1009);
  const binary = connect();
  must(binary.link).message(new ArrayBuffer(4));
  assert.equal(binary.closed, 1009);
  const flood = connect();
  for (let i = 0; i <= LIMITS.messagesPerSecond; i++) flood.say({ t: 'alive' });
  assert.equal(flood.closed, 1008);
});

test('a room takes only so many connections', () => {
  const { connect, tryConnect, openRoom } = setup();
  openRoom();
  for (let i = 1; i < LIMITS.connectionsPerRoom; i++) assert.ok(connect());
  assert.equal(tryConnect(), null);
});

test('a locked room answers "locked" and a full one "full"', () => {
  const { host, connect, openRoom } = setup();
  const a = openRoom();
  a.say({ t: 'set', key: 'locked', val: 'on' });
  const late = connect();
  late.say({ t: 'join' });
  assert.equal(late.last('error').code, 'locked');
  a.say({ t: 'set', key: 'locked', val: 'off' });
  for (let i = 0; i < 5; i++) a.say({ t: 'addBot' });
  assert.equal(must(host.room).members.length, 6);
  const extra = connect();
  extra.say({ t: 'join' });
  assert.equal(extra.last('error').code, 'full');
});

test('a player who rejoins keeps the seat when the old connection finally closes', () => {
  const { host, connect, openRoom } = setup();
  const a = openRoom();
  const b = connect();
  b.say({ t: 'join', name: 'B' });
  const { token, you } = b.last('joined');
  a.say({ t: 'start' });
  const b2 = connect();
  b2.say({ t: 'rejoin', token });
  assert.equal(b2.last('joined').you, you);
  const seat = () => must(must(host.room).members.find((m) => m.id === you));
  b2.say({ t: 'input', d: -1 });
  b.say({ t: 'input', d: 1 }); // the old connection no longer steers
  assert.equal(seat().input, -1);
  b.hangUp();
  assert.equal(seat().connected, true);
});

test('leaving closes the connection, and the last one out closes the room', () => {
  const { host, pass, openRoom } = setup();
  const a = openRoom();
  a.say({ t: 'leave' });
  assert.equal(a.closed, 1000);
  pass(50);
  assert.equal(host.room, null);
  assert.ok(host.idle, 'so its clock can stop');
});

test('a dropped player has a minute to come back before an empty room closes', () => {
  const { host, pass, openRoom } = setup();
  const a = openRoom();
  a.hangUp();
  pass(59000);
  assert.ok(host.room);
  pass(3000);
  assert.ok(host.idle);
});

test('a sign of life keeps a quiet lobby open, but not for ever', () => {
  const { pass, clock, openRoom } = setup();
  const a = openRoom();
  let next = 0;
  const alive = () => clock.ms >= next && ((next = clock.ms + 60000), a.say({ t: 'alive' }));
  pass(LIMITS.idleLobbyMs - 1000, alive);
  assert.equal(a.closed, null);
  pass(2000, alive);
  assert.equal(a.closed, 1001);
});

test('a connection never heard from is cut: soon if it says nothing at all, later in a room', () => {
  const { host, pass, connect, openRoom } = setup();
  const mute = connect();
  pass(LIMITS.firstMessageMs + 100);
  assert.equal(mute.closed, 1001);
  assert.ok(host.idle);
  const a = openRoom();
  pass(LIMITS.silentMs - 100);
  assert.equal(a.closed, null);
  pass(200);
  assert.equal(a.closed, 1001);
  assert.equal(must(host.room).members[0].connected, false, 'and the seat waits for its player');
});

test('a public room reports its seats when they change and every half minute', () => {
  const { reports, pass, connect, openRoom, clock } = setup();
  const a = openRoom('A', true);
  pass(50);
  assert.deepEqual(reports, [['ABCD', true, 1]]);
  let next = 0;
  const alive = () => clock.ms >= next && ((next = clock.ms + 5000), a.say({ t: 'alive' }));
  pass(31000, alive);
  assert.equal(reports.length, 2);
  const b = connect();
  b.say({ t: 'quick' });
  pass(50);
  assert.deepEqual(reports.at(-1), ['ABCD', true, 2]);
  a.say({ t: 'start' });
  pass(50);
  assert.deepEqual(reports.at(-1), ['ABCD', false, 2], 'playing: strangers go elsewhere');
  a.say({ t: 'leave' });
  b.say({ t: 'leave' });
  pass(50);
  assert.deepEqual(reports.at(-1), ['ABCD', false, 0]);
});

test('a room that fails tells its players and closes', () => {
  const { host, log, openRoom } = setup();
  const a = openRoom('Secret Name');
  must(host.room).tick = () => {
    throw new Error('broken room');
  };
  host.tick();
  assert.equal(a.last('error').code, 'lost');
  assert.ok(host.idle);
  assert.deepEqual(log, ['a room failed, closing it: broken room']);
});

test('while people play, one health line a minute with numbers only', () => {
  const { log, pass, openRoom } = setup();
  const a = openRoom('Secret Name');
  a.say({ t: 'addBot' });
  a.say({ t: 'start' });
  a.say({ t: 'ping', c: 1, rtt: 84, gap: 210 });
  pass(60050, () => a.say({ t: 'alive' }));
  assert.match(log[0], /^health: 1 players, ticks over 50 ms late: \d+, worst \d+ ms$/);
  assert.equal(
    log[1],
    'connections: round trip median 84 ms, worst 84 ms; pauses over 150 ms in 1 of 1 reports, ' +
      'worst 210 ms; late key presses 0 of 0',
  );
  assert.equal(log.length, 2);
  assert.ok(!log.some((l) => l.includes('Secret') || l.includes('ABCD')));
});
