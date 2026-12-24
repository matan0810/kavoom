// Quick game's list of public rooms, and the key a visitor is counted under.

import test from 'node:test';
import assert from 'node:assert/strict';
import { addressKey } from '../worker/src/address.ts';
import { isRoomCode, newRoomCode } from '../worker/src/codes.ts';
import { PublicRooms, REPORT_EVERY_MS } from '../worker/src/publicRooms.ts';

const setup = () => {
  let n = 0;
  return new PublicRooms(() => `NEW${'ABCDEF'[n++]}`);
};

test('two strangers who press together meet in the same new room', () => {
  const rooms = setup();
  assert.equal(rooms.pick(0), 'NEWA');
  assert.equal(rooms.pick(0), 'NEWA');
});

test('the fullest lobby that has a seat is picked, and a full one never', () => {
  const rooms = setup();
  rooms.report('AAAA', true, 2, 0);
  rooms.report('BBBB', true, 5, 0);
  rooms.report('CCCC', true, 3, 0);
  assert.equal(rooms.pick(0), 'BBBB');
  assert.equal(rooms.pick(0), 'CCCC', 'the last seat in BBBB was just given away');
});

test('a room that started, closed or went silent is not picked', () => {
  const rooms = setup();
  rooms.report('AAAA', true, 2, 0);
  rooms.report('AAAA', false, 2, 10);
  assert.equal(rooms.pick(10), 'NEWA');
  rooms.report('NEWA', false, 0, 20);
  rooms.report('BBBB', true, 1, 20);
  assert.equal(rooms.pick(20 + 4 * REPORT_EVERY_MS), 'NEWB');
});

test('room codes are four capital letters', () => {
  for (let i = 0; i < 200; i++) assert.ok(isRoomCode(newRoomCode()));
  for (const bad of ['', 'ABC', 'ABCDE', 'abcd', 'AB1D', 'ABCD\n', '../A']) {
    assert.equal(isRoomCode(bad), false, JSON.stringify(bad));
  }
});

test('an IPv6 home or phone counts as one visitor, whatever address of its block it uses', () => {
  assert.equal(addressKey('203.0.113.7'), '203.0.113.7');
  assert.equal(addressKey('2001:db8:1:2:aaaa::1'), addressKey('2001:0DB8:1:2:bbbb:cccc:dddd:1'));
  assert.notEqual(addressKey('2001:db8:1:2::1'), addressKey('2001:db8:1:3::1'));
  assert.equal(addressKey('2001:db8::1'), '2001:db8:0:0');
  assert.equal(addressKey('::1'), '0:0:0:0');
  assert.equal(addressKey(null), '?');
});
