import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLeaderboard, cleanNickname } from '../js/leaderboard/index.js';
import { createMemoryDriver } from '../js/leaderboard/memory.js';

test('cleanNickname trims, collapses, caps at 16, refuses empty', () => {
  assert.equal(cleanNickname('   '), null);
  assert.equal(cleanNickname(''), null);
  assert.equal(cleanNickname(null), null);
  assert.equal(cleanNickname('  Gel   the  Clam '), 'Gel the Clam');
  assert.equal(cleanNickname('x'.repeat(40)), 'x'.repeat(16));
  assert.equal(cleanNickname('<img onerror=x>'), '<img onerror=x>');
  assert.equal([...cleanNickname('ab\u{1F600}'.repeat(10))].length <= 16, true);
});

test('daily board sorts by points desc then time asc', async () => {
  const lb = createLeaderboard(createMemoryDriver());
  assert.equal(lb.available, true);
  await lb.submitDaily({ date: '2026-12-02', nickname: 'Ryan', points: 300, timeMs: 50000 });
  await lb.submitDaily({ date: '2026-12-02', nickname: 'Gel', points: 300, timeMs: 40000 });
  await lb.submitDaily({ date: '2026-12-02', nickname: 'Niall', points: 455, timeMs: 90000 });
  await lb.submitDaily({ date: '2026-12-01', nickname: 'Old', points: 700, timeMs: 1 });
  const rows = await lb.getDaily('2026-12-02');
  assert.deepEqual(rows.map(r => r.nickname), ['Niall', 'Gel', 'Ryan']);
});

test('daily submit validates input', async () => {
  const lb = createLeaderboard(createMemoryDriver());
  await assert.rejects(lb.submitDaily({ date: '2026-12-02', nickname: '  ', points: 10, timeMs: 1 }));
  await assert.rejects(lb.submitDaily({ date: '2026-12-02', nickname: 'a', points: 701, timeMs: 1 }));
  await assert.rejects(lb.submitDaily({ date: 'yesterday', nickname: 'a', points: 1, timeMs: 1 }));
});

test('global record only updates when beaten', async () => {
  const lb = createLeaderboard(createMemoryDriver());
  assert.equal(await lb.getGlobalBest(), null);
  assert.deepEqual(await lb.submitUnlimitedBest({ nickname: 'Alex', points: 200 }), { isRecord: true });
  assert.deepEqual(await lb.submitUnlimitedBest({ nickname: 'Triston', points: 200 }), { isRecord: false });
  assert.deepEqual(await lb.submitUnlimitedBest({ nickname: 'Meelad', points: 150 }), { isRecord: false });
  assert.deepEqual(await lb.submitUnlimitedBest({ nickname: 'Gel', points: 650 }), { isRecord: true });
  assert.deepEqual(await lb.getGlobalBest(), { nickname: 'Gel', points: 650 });
});

test('no-backend adapter is unavailable but never throws', async () => {
  const lb = createLeaderboard(null);
  assert.equal(lb.available, false);
  assert.deepEqual(await lb.getDaily('2026-12-02'), []);
  assert.equal(await lb.getGlobalBest(), null);
  assert.deepEqual(await lb.submitUnlimitedBest({ nickname: 'x', points: 5 }), { isRecord: false });
  await lb.submitDaily({ date: '2026-12-02', nickname: 'x', points: 5, timeMs: 1 });
});
