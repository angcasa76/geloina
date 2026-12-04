import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyProgress, recordDive, migrateProgress } from '../js/progress.js';
import { ACHIEVEMENTS, achievementById, isRewardUnlocked } from '../js/achievements.js';

const dive = (tiers, extra = {}) => ({ mode: 'unlimited', results: tiers.map(tierId => ({ tierId })), ...extra });
const seven = t => Array(7).fill(t);

test('achievement ids are unique and every reward names a known kind', () => {
  assert.equal(new Set(ACHIEVEMENTS.map(a => a.id)).size, ACHIEVEMENTS.length);
  for (const a of ACHIEVEMENTS) if (a.reward) assert.ok(['clam', 'extra'].includes(a.reward.kind), a.id);
});

test('a first dive with a One in a Gelo earns both badges once', () => {
  const { progress, events } = recordDive(emptyProgress(), dive(['gelo', 'alex', 'miss', 'miss', 'miss', 'miss', 'miss']));
  assert.ok(events.achievements.includes('first-dive'));
  assert.ok(events.achievements.includes('first-gelo'));
  assert.ok(!events.achievements.includes('no-miss'));
  const again = recordDive(progress, dive(['gelo']));
  assert.ok(!again.events.achievements.includes('first-gelo'), 'not awarded twice');
});

test('a dive with no misses is a clean sweep; seven One in a Gelos is a library run', () => {
  const { events } = recordDive(emptyProgress(), dive(seven('gelo')));
  for (const id of ['no-miss', 'library-run', 'long-haul']) assert.ok(events.achievements.includes(id), id);
});

test('hitting every tier across dives earns the full tour', () => {
  let p = recordDive(emptyProgress(), dive(['alex', 'triston', 'meelad'])).progress;
  const { events } = recordDive(p, dive(['niall', 'ryan', 'gelo']));
  assert.ok(events.achievements.includes('full-tour'));
});

test('streak badges come from back-to-back Dailies', () => {
  let p = emptyProgress(), got = [];
  for (const date of ['2026-12-01', '2026-12-02', '2026-12-03']) {
    const r = recordDive(p, dive(['alex'], { mode: 'daily', date }));
    p = r.progress; got.push(...r.events.achievements);
  }
  assert.ok(got.includes('streak-3'));
});

test('colours are always free; only a few non-colour extras come from badges', () => {
  const p0 = emptyProgress();
  for (const a of ACHIEVEMENTS) if (a.reward) {
    assert.equal(a.reward.kind, 'extra', a.id);
    assert.ok(!/^(rims|glow|paint):/.test(a.reward.value), `${a.id} locks a colour`);
    assert.ok(!isRewardUnlocked(p0, a.reward.kind, a.reward.value));
    assert.ok(isRewardUnlocked({ ...p0, achievements: { [a.id]: 'x' } }, a.reward.kind, a.reward.value));
  }
  for (const shell of ['#d4a017', '#c23030', '#33333d']) assert.ok(isRewardUnlocked(p0, 'clam', shell));
  assert.ok(isRewardUnlocked(p0, 'extra', 'rims:#d4a017'));
  assert.equal(achievementById('first-gelo').name.length > 0, true);
});

test('older saved progress gains the new counters without losing anything', () => {
  const old = { v: 1, streak: 4, bestStreak: 6, lastDaily: '2026-12-03', meters: 12000, dives: 9 };
  const p = migrateProgress(old);
  assert.equal(p.streak, 4); assert.equal(p.meters, 12000);
  assert.equal(p.gelos, 0);
  assert.deepEqual(Object.keys(p.achievements).sort(), ['first-dive', 'streak-3'], 'badges already earned are given quietly');
  const back = migrateProgress(old, [{ mode: 'daily', results: [{ tierId: 'gelo' }] }]);
  assert.equal(back.gelos, 1);
  assert.ok(back.achievements['first-gelo']);
});

test('a hard dive with no misses earns Nerves of Steel; a normal one does not', () => {
  const clean = Array(7).fill({ tierId: 'alex' });
  assert.ok(!recordDive(emptyProgress(), { mode: 'unlimited', results: clean }).events.achievements.includes('hard-clean'));
  const { progress, events } = recordDive(emptyProgress(), { mode: 'unlimited', hard: true, results: clean });
  assert.ok(events.achievements.includes('hard-clean'));
  assert.equal(progress.hardCleanDives, 1);
});
