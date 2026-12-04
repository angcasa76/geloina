import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyProgress, recordDive, currentStreak, shiftDate, rebuildStreak } from '../js/progress.js';

const daily = (date, tiers = ['alex']) => ({ mode: 'daily', date, results: tiers.map(tierId => ({ tierId })) });

test('shiftDate moves across months and years', () => {
  assert.equal(shiftDate('2026-12-01', -1), '2026-11-30');
  assert.equal(shiftDate('2026-12-31', 1), '2027-01-01');
});

test('finishing Dailies on back-to-back days grows the streak', () => {
  let p = emptyProgress();
  p = recordDive(p, daily('2026-12-01')).progress;
  p = recordDive(p, daily('2026-12-02')).progress;
  p = recordDive(p, daily('2026-12-03')).progress;
  assert.equal(p.streak, 3);
  assert.equal(p.bestStreak, 3);
  assert.equal(currentStreak(p, '2026-12-03'), 3);
  assert.equal(currentStreak(p, '2026-12-04'), 3, 'still alive the next day until it is missed');
  assert.equal(currentStreak(p, '2026-12-05'), 0, 'a missed day breaks it');
});

test('a gap resets the streak but keeps the best', () => {
  let p = emptyProgress();
  for (const d of ['2026-12-01', '2026-12-02', '2026-12-05']) p = recordDive(p, daily(d)).progress;
  assert.equal(p.streak, 1);
  assert.equal(p.bestStreak, 2);
});

test('the same Daily twice and Unlimited dives do not change the streak', () => {
  let p = recordDive(emptyProgress(), daily('2026-12-01')).progress;
  p = recordDive(p, daily('2026-12-01')).progress;
  p = recordDive(p, { mode: 'unlimited', results: [{ tierId: 'gelo' }] }).progress;
  assert.equal(p.streak, 1);
});

test('dives add up lifetime distance', () => {
  let p = recordDive(emptyProgress(), daily('2026-12-01', ['alex', 'gelo', 'miss'])).progress;
  p = recordDive(p, { mode: 'unlimited', results: [{ tierId: 'ryan' }] }).progress;
  assert.equal(p.meters, 100 + 1000 + 850);
  assert.equal(p.dives, 2);
});

test('the streak can be rebuilt from Dailies saved before streaks existed', () => {
  const p = rebuildStreak(emptyProgress(), ['2026-11-28', '2026-11-30', '2026-12-01', '2026-12-02']);
  assert.equal(p.streak, 3);
  assert.equal(p.bestStreak, 3);
  assert.equal(p.lastDaily, '2026-12-02');
});
