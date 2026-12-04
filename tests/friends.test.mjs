import test from 'node:test';
import assert from 'node:assert/strict';
import { makePid, cleanPid, addFriend, removeFriend, friendsBoard } from '../js/friends.js';
import { createLeaderboard } from '../js/leaderboard/index.js';
import { createMemoryDriver } from '../js/leaderboard/memory.js';

test('friend codes are 6 easy-to-read characters', () => {
  const pid = makePid(() => 0.5);
  assert.match(pid, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.equal(cleanPid(' k7qx-2m '), 'K7QX2M');
  assert.equal(cleanPid('O0I1LL'), null, 'look-alike characters are not in codes');
  assert.equal(cleanPid('ABC'), null);
});

test('adding friends dedupes, ignores yourself, and removing works', () => {
  let f = addFriend([], 'K7QX2M', 'Gel', 'MYCODE');
  f = addFriend(f, 'k7qx2m', 'Gel again', 'MYCODE');
  assert.deepEqual(f, [{ pid: 'K7QX2M', name: 'Gel again' }]);
  assert.deepEqual(addFriend(f, 'MYCODE', 'me', 'MYCODE'), f);
  assert.deepEqual(addFriend(f, 'bad', 'x', 'MYCODE'), f);
  assert.deepEqual(removeFriend(f, 'K7QX2M'), []);
});

test('the friends board keeps friends and you', () => {
  const rows = [{ nickname: 'A', points: 300, pid: 'AAAAAA' }, { nickname: 'B', points: 200, pid: 'BBBBBB' }, { nickname: 'Me', points: 100, pid: 'MYCODE' }, { nickname: 'C', points: 50 }];
  assert.deepEqual(friendsBoard(rows, [{ pid: 'BBBBBB', name: 'B' }], 'MYCODE').map(r => r.nickname), ['B', 'Me']);
});

test('daily scores carry the friend code when it is valid', async () => {
  const lb = createLeaderboard(createMemoryDriver());
  await lb.submitDaily({ date: '2026-12-04', nickname: 'Gel', points: 300, timeMs: 1000, pid: 'K7QX2M' });
  await lb.submitDaily({ date: '2026-12-04', nickname: 'X', points: 200, timeMs: 1000, pid: '<bad>' });
  const rows = await lb.getDaily('2026-12-04');
  assert.equal(rows[0].pid, 'K7QX2M');
  assert.equal(rows[1].pid, undefined);
});
